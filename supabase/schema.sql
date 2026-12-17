-- حساباتي: هيكل قاعدة البيانات والصلاحيات
-- شغّل الملف ده مرة واحدة من Supabase > SQL Editor

create extension if not exists pgcrypto;

-- المستخدمين والصلاحيات
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  role text not null default 'member' check (role in ('owner','member')),
  can_add_expense boolean not null default false,
  can_view_own boolean not null default true,
  can_view_all_expenses boolean not null default false,
  can_view_reports boolean not null default false,
  can_view_assets boolean not null default false,
  created_at timestamptz not null default now()
);

-- أول مستخدم يسجل بيبقى المالك، وأي حد بعده مستخدم إضافي
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)),
          case when exists (select 1 from profiles where role = 'owner') then 'member' else 'owner' end);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create or replace function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'owner');
$$;
create or replace function my_perm(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select case p
      when 'add' then can_add_expense
      when 'own' then can_view_own
      when 'all' then can_view_all_expenses
      when 'reports' then can_view_reports
      when 'assets' then can_view_assets end
    from profiles where id = auth.uid()), false);
$$;

create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'bank' check (kind in ('bank','cash','credit','wallet')),
  currency text not null default 'EGP',
  opening_balance numeric not null default 0,
  opening_date date,
  visible_to_members boolean not null default false,
  archived boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  parent_id uuid references categories on delete cascade,
  kind text not null default 'expense' check (kind in ('expense','income')),
  sort int not null default 0
);

create table if not exists parties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency text not null default 'EGP',
  opening_balance numeric not null default 0, -- موجب = ليا عنده، سالب = عليا له
  notes text,
  archived boolean not null default false
);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency text not null default 'EGP',
  my_share_pct numeric not null default 100,
  partner_id uuid references parties on delete set null,
  opening_balance numeric not null default 0,
  notes text,
  archived boolean not null default false
);

create table if not exists assets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency text not null default 'EGP',
  initial_cost numeric not null default 0,
  market_value numeric,
  market_value_date date,
  acquired_date date,
  project_id uuid references projects on delete set null,
  notes text,
  archived boolean not null default false
);

create table if not exists installments (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid references assets on delete cascade,
  title text,
  due_date date not null,
  amount numeric not null,
  currency text not null default 'EGP',
  paid boolean not null default false,
  paid_tx_id uuid
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  type text not null check (type in ('expense','income','transfer','payment','collection','party_charge')),
  amount numeric not null,          -- بعملة الحساب
  currency text not null default 'EGP',
  rate numeric not null default 1,  -- جنيه لكل وحدة من العملة الأجنبية في العملية
  amount2 numeric,                  -- المبلغ بعملة الطرف التاني (حساب التحويل / الشخص / المشروع / الأصل)
  from_account_id uuid references accounts on delete restrict,
  to_account_id uuid references accounts on delete restrict,
  category_id uuid references categories on delete set null,
  party_id uuid references parties on delete restrict,
  project_id uuid references projects on delete restrict,
  asset_id uuid references assets on delete restrict,
  installment_id uuid references installments on delete set null,
  description text,
  notes text,
  created_by uuid default auth.uid() references auth.users,
  created_at timestamptz not null default now()
);
create index if not exists tx_date on transactions(date);

create table if not exists settings (
  key text primary key,
  value jsonb
);

-- تفعيل الحماية على كل الجداول
alter table profiles enable row level security;
alter table accounts enable row level security;
alter table categories enable row level security;
alter table parties enable row level security;
alter table projects enable row level security;
alter table assets enable row level security;
alter table installments enable row level security;
alter table transactions enable row level security;
alter table settings enable row level security;

-- profiles
drop policy if exists p_profiles_sel on profiles;
create policy p_profiles_sel on profiles for select using (id = auth.uid() or is_owner());
drop policy if exists p_profiles_upd on profiles;
create policy p_profiles_upd on profiles for update using (is_owner());

-- المالك ليه كل حاجة
do $$ declare t text; begin
  foreach t in array array['accounts','categories','parties','projects','assets','installments','transactions','settings'] loop
    execute format('drop policy if exists p_%1$s_owner on %1$s', t);
    execute format('create policy p_%1$s_owner on %1$s for all using (is_owner()) with check (is_owner())', t);
  end loop;
end $$;

-- المستخدم الإضافي
drop policy if exists p_accounts_member on accounts;
create policy p_accounts_member on accounts for select using (visible_to_members);
drop policy if exists p_categories_member on categories;
create policy p_categories_member on categories for select using (auth.uid() is not null);
drop policy if exists p_settings_member on settings;
create policy p_settings_member on settings for select using (auth.uid() is not null);
drop policy if exists p_tx_member_ins on transactions;
create policy p_tx_member_ins on transactions for insert
  with check (created_by = auth.uid() and type = 'expense' and my_perm('add'));
drop policy if exists p_tx_member_sel on transactions;
create policy p_tx_member_sel on transactions for select using (
  (created_by = auth.uid() and my_perm('own')) or (type = 'expense' and my_perm('all')) or my_perm('reports'));
drop policy if exists p_tx_member_upd on transactions;
create policy p_tx_member_upd on transactions for update using (created_by = auth.uid() and type = 'expense')
  with check (created_by = auth.uid() and type = 'expense');
drop policy if exists p_tx_member_del on transactions;
create policy p_tx_member_del on transactions for delete using (created_by = auth.uid() and type = 'expense');
do $$ declare t text; begin
  foreach t in array array['parties','projects','assets','installments'] loop
    execute format('drop policy if exists p_%1$s_member on %1$s', t);
    execute format('create policy p_%1$s_member on %1$s for select using (my_perm(''assets''))', t);
  end loop;
end $$;

-- صلاحيات الوصول من التطبيق (الحماية الفعلية من سياسات RLS اللي فوق)
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function is_owner(), my_perm(text) to authenticated;
