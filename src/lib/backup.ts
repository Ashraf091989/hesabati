import type { Store } from './store';
import type { Tables } from './types';

const ORDER = ['accounts', 'categories', 'parties', 'projects', 'assets', 'installments', 'transactions', 'settings'] as const;
/** بيمسح كل البيانات (ما عدا المستخدمين) ويحط مكانها البيانات دي */
export async function replaceAll(store: Store, data: Partial<Tables>, keepCreator?: string) {
  for (const t of [...ORDER].reverse()) await store.removeAll(t);
  const cats = [...(data.categories || [])].sort((a, b) => (a.parent_id ? 1 : 0) - (b.parent_id ? 1 : 0));
  for (const t of ORDER) {
    let rows = (t === 'categories' ? cats : (data[t] || [])) as Record<string, unknown>[];
    if (t === 'transactions' && keepCreator !== undefined) rows = rows.map((r) => ({ ...r, created_by: keepCreator || null }));
    if (t === 'installments') rows = rows.map((r) => ({ ...r }));
    if (rows.length) await store.insert(t, rows);
  }
}
