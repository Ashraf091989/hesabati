import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { TABLES, type TableName, type Tables } from './types';

export interface Store {
  mode: 'local' | 'cloud';
  loadAll(): Promise<Tables>;
  insert(t: TableName, rows: object[]): Promise<void>;
  update(t: TableName, id: string, patch: object, key?: string): Promise<void>;
  remove(t: TableName, id: string): Promise<void>;
  removeAll(t: TableName): Promise<void>;
}

const CFG_KEY = 'hesabati.cloud';
// قاعدة البيانات الأساسية للتطبيق (المفتاح ده عام ومخصص للمتصفح، والحماية من سياسات RLS)
const DEFAULT_CLOUD = { url: 'https://itptjenzpzfaonbcsgco.supabase.co', key: 'sb_publishable_SbTbyN5Xw5KYhiCtIhrsSw_zwVgE9a7' };
export function getCloudConfig(): { url: string; key: string } | null {
  try {
    const v = localStorage.getItem(CFG_KEY);
    if (v === 'off') return null;
    return v ? JSON.parse(v) : DEFAULT_CLOUD;
  } catch { return DEFAULT_CLOUD; }
}
export function setCloudConfig(c: { url: string; key: string } | null) {
  localStorage.setItem(CFG_KEY, c ? JSON.stringify(c) : 'off');
}

let sb: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  if (sb) return sb;
  const c = getCloudConfig();
  if (!c) return null;
  sb = createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true } });
  return sb;
}

// تخزين محلي على الجهاز (للتجربة قبل ربط قاعدة البيانات)
const LOCAL_KEY = 'hesabati.local.v1';
function readLocal(): Tables {
  const empty = Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as Tables;
  try { return { ...empty, ...JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') }; } catch { return empty; }
}
function writeLocal(d: Tables) { localStorage.setItem(LOCAL_KEY, JSON.stringify(d)); }

export const localStore: Store = {
  mode: 'local',
  async loadAll() {
    const d = readLocal();
    if (!d.profiles.length) {
      d.profiles = [{ id: 'local-owner', display_name: 'أنا', role: 'owner', can_add_expense: true, can_view_own: true,
        can_view_all_expenses: true, can_view_reports: true, can_view_assets: true }];
      writeLocal(d);
    }
    return d;
  },
  async insert(t, rows) { const d = readLocal(); (d[t] as object[]).push(...rows); writeLocal(d); },
  async update(t, id, patch, key = 'id') {
    const d = readLocal();
    (d[t] as Record<string, unknown>[]).forEach((r, i, a) => { if (r[key] === id) a[i] = { ...r, ...patch }; });
    writeLocal(d);
  },
  async remove(t, id) {
    const d = readLocal();
    (d as unknown as Record<string, Record<string, unknown>[]>)[t] = (d[t] as unknown as Record<string, unknown>[]).filter((r) => r.id !== id && r.key !== id);
    writeLocal(d);
  },
  async removeAll(t) { const d = readLocal(); (d as unknown as Record<string, unknown[]>)[t] = []; writeLocal(d); },
};
export function clearLocal() { localStorage.removeItem(LOCAL_KEY); }
export function exportLocalRaw(): Tables { return readLocal(); }

async function fetchAll(c: SupabaseClient, t: TableName) {
  const out: object[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await c.from(t).select('*').range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}
const NUMERIC: Record<string, string[]> = {
  accounts: ['opening_balance'], parties: ['opening_balance'], projects: ['opening_balance', 'my_share_pct'],
  assets: ['initial_cost', 'market_value'], installments: ['amount'], transactions: ['amount', 'rate', 'amount2'],
};
export function cloudStore(c: SupabaseClient): Store {
  return {
    mode: 'cloud',
    async loadAll() {
      const res = await Promise.all(TABLES.map((t) => fetchAll(c, t)));
      const d = Object.fromEntries(TABLES.map((t, i) => [t, res[i].map((r) => {
        const row = r as Record<string, unknown>;
        for (const k of NUMERIC[t] || []) if (row[k] !== null && row[k] !== undefined) row[k] = Number(row[k]);
        return row;
      })]));
      return d as unknown as Tables;
    },
    async insert(t, rows) {
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await c.from(t).insert(rows.slice(i, i + 500));
        if (error) throw error;
      }
    },
    async update(t, id, patch, key = 'id') {
      const { error } = t === 'settings'
        ? await c.from(t).upsert({ key: id, ...patch })
        : await c.from(t).update(patch).eq(key, id);
      if (error) throw error;
    },
    async remove(t, id) {
      const { error } = await c.from(t).delete().eq(t === 'settings' ? 'key' : 'id', id);
      if (error) throw error;
    },
    async removeAll(t) {
      const { error } = t === 'settings' ? await c.from(t).delete().not('key', 'is', null) : await c.from(t).delete().not('id', 'is', null);
      if (error) throw error;
    },
  };
}
