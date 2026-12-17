export type Currency = 'EGP' | 'SAR' | 'USD';
export const CURRENCIES: Currency[] = ['EGP', 'SAR', 'USD'];
export const CUR_LABEL: Record<string, string> = { EGP: 'جنيه', SAR: 'ريال', USD: 'دولار' };
export const CUR_SHORT: Record<string, string> = { EGP: 'ج.م', SAR: 'ر.س', USD: '$' };

export interface Profile {
  id: string; display_name: string | null; role: 'owner' | 'member';
  can_add_expense: boolean; can_view_own: boolean; can_view_all_expenses: boolean;
  can_view_reports: boolean; can_view_assets: boolean;
}
export interface Account {
  id: string; name: string; kind: 'bank' | 'cash' | 'credit' | 'wallet'; currency: Currency;
  opening_balance: number; opening_date: string | null; visible_to_members: boolean; archived: boolean; sort: number;
}
export interface Category { id: string; name: string; parent_id: string | null; kind: 'expense' | 'income'; sort: number }
export interface Party { id: string; name: string; currency: Currency; opening_balance: number; notes: string | null; archived: boolean }
export interface Project {
  id: string; name: string; currency: Currency; my_share_pct: number; partner_id: string | null;
  opening_balance: number; notes: string | null; archived: boolean;
}
export interface Asset {
  id: string; name: string; currency: Currency; initial_cost: number; market_value: number | null;
  market_value_date: string | null; acquired_date: string | null; project_id: string | null; notes: string | null; archived: boolean;
}
export interface Installment {
  id: string; asset_id: string | null; title: string | null; due_date: string; amount: number;
  currency: Currency; paid: boolean; paid_tx_id: string | null;
}
export type TxType = 'expense' | 'income' | 'transfer' | 'payment' | 'collection' | 'party_charge';
export const TX_LABEL: Record<TxType, string> = {
  expense: 'مصروف', income: 'دخل', transfer: 'تحويل', payment: 'سداد', collection: 'تحصيل', party_charge: 'قيد على شخص',
};
export interface Tx {
  id: string; date: string; type: TxType; amount: number; currency: Currency; rate: number; amount2: number | null;
  from_account_id: string | null; to_account_id: string | null; category_id: string | null; party_id: string | null;
  project_id: string | null; asset_id: string | null; installment_id: string | null;
  description: string | null; notes: string | null; created_by: string | null; created_at?: string;
}
export interface Tables {
  profiles: Profile[]; accounts: Account[]; categories: Category[]; parties: Party[]; projects: Project[];
  assets: Asset[]; installments: Installment[]; transactions: Tx[]; settings: { key: string; value: unknown }[];
}
export type TableName = keyof Tables;
export const TABLES: TableName[] = ['profiles', 'accounts', 'categories', 'parties', 'projects', 'assets', 'installments', 'transactions', 'settings'];
