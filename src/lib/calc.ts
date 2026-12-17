import type { Account, Asset, Currency, Party, Project, Tables, Tx } from './types';

export type Rates = Record<Currency, number>; // جنيه لكل وحدة
export const DEFAULT_RATES: Rates = { EGP: 1, SAR: 14.3, USD: 53.6 };

export const fmt = (n: number, d = 0) =>
  (Math.abs(n) < 0.005 ? 0 : n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmt2 = (n: number) => fmt(n, Math.abs(n) % 1 > 0.004 ? 2 : 0);

export function convert(amount: number, from: Currency, to: Currency, r: Rates) {
  if (from === to) return amount;
  return (amount * (r[from] || 1)) / (r[to] || 1);
}
/** قيمة العملية بالجنيه بسعر الصرف المسجل فيها */
export function txEgp(t: Tx) { return t.currency === 'EGP' ? t.amount : t.amount * (t.rate || 1); }
/** قيمة العملية بعملة التقرير: بسعر العملية للجنيه، وبسعر اليوم لأي عملة تانية */
export function txIn(t: Tx, cur: Currency, r: Rates) {
  if (t.currency === cur) return t.amount;
  const egp = txEgp(t);
  return cur === 'EGP' ? egp : egp / (r[cur] || 1);
}
const a2 = (t: Tx) => (t.amount2 ?? t.amount);

export interface Move { tx: Tx; delta: number }
export function accountMoves(acc: Account, txs: Tx[]): Move[] {
  const out: Move[] = [];
  for (const t of txs) {
    if (t.from_account_id === acc.id) out.push({ tx: t, delta: -t.amount });
    if (t.to_account_id === acc.id) out.push({ tx: t, delta: t.type === 'transfer' ? a2(t) : t.amount });
  }
  return out;
}
export function partyMoves(p: Party, txs: Tx[]): Move[] {
  return txs.filter((t) => t.party_id === p.id).map((t) => ({
    tx: t, delta: t.type === 'collection' ? -a2(t) : t.type === 'income' ? -a2(t) : a2(t),
  }));
}
export function projectMoves(p: Project, txs: Tx[]): Move[] {
  return txs.filter((t) => t.project_id === p.id).map((t) => ({
    tx: t, delta: t.type === 'income' || t.type === 'collection' ? -a2(t) : a2(t),
  }));
}
export function assetMoves(a: Asset, txs: Tx[]): Move[] {
  return txs.filter((t) => t.asset_id === a.id && (t.type === 'payment' || t.type === 'expense'))
    .map((t) => ({ tx: t, delta: a2(t) }));
}
const sumD = (m: Move[]) => m.reduce((s, x) => s + x.delta, 0);
export const accountBalance = (a: Account, txs: Tx[]) => (a.opening_balance || 0) + sumD(accountMoves(a, txs));
export const partyBalance = (p: Party, txs: Tx[]) => (p.opening_balance || 0) + sumD(partyMoves(p, txs));
export const projectBalance = (p: Project, txs: Tx[]) => (p.opening_balance || 0) + sumD(projectMoves(p, txs));
export const assetCost = (a: Asset, txs: Tx[]) => (a.initial_cost || 0) + sumD(assetMoves(a, txs));

export interface StatementRow { date: string; description: string; delta: number; balance: number; tx?: Tx }
export function statement(opening: number, moves: Move[], from?: string, to?: string, openingLabel = 'رصيد افتتاحي'): StatementRow[] {
  const sorted = [...moves].sort((x, y) => (x.tx.date + (x.tx.created_at || '')).localeCompare(y.tx.date + (y.tx.created_at || '')));
  let bal = opening;
  const before = sorted.filter((m) => from && m.tx.date < from);
  bal += sumD(before);
  const rows: StatementRow[] = [{ date: from || '', description: from ? 'رصيد أول المدة' : openingLabel, delta: 0, balance: bal }];
  for (const m of sorted) {
    if (from && m.tx.date < from) continue;
    if (to && m.tx.date > to) continue;
    bal += m.delta;
    rows.push({ date: m.tx.date, description: m.tx.description || '', delta: m.delta, balance: bal, tx: m.tx });
  }
  return rows;
}

export function netWorth(d: Tables, r: Rates, useMarket = false) {
  const cash = d.accounts.filter((a) => !a.archived).reduce((s, a) => s + convert(accountBalance(a, d.transactions), a.currency, 'EGP', r), 0);
  let dues = 0, owe = 0;
  for (const p of d.parties) {
    const b = convert(partyBalance(p, d.transactions), p.currency, 'EGP', r);
    if (b > 0) dues += b; else owe += -b;
  }
  const projects = d.projects.reduce((s, p) => s + convert(projectBalance(p, d.transactions), p.currency, 'EGP', r), 0);
  const assets = d.assets.filter((a) => !a.archived).reduce((s, a) => {
    const v = useMarket && a.market_value ? a.market_value : assetCost(a, d.transactions);
    return s + convert(v, a.currency, 'EGP', r);
  }, 0);
  return { cash, dues, owe, projects, assets, total: cash + dues - owe + projects + assets };
}

export const today = () => new Date().toISOString().slice(0, 10);
export const daysUntil = (d: string) => Math.round((new Date(d + 'T00:00:00').getTime() - new Date(today() + 'T00:00:00').getTime()) / 86400000);
export const fmtDate = (d: string) => (d ? d.split('-').reverse().join('/') : '');
export const monthKey = (d: string) => d.slice(0, 7);
export const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const monthLabel = (k: string) => `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
export const uid = () => crypto.randomUUID();
