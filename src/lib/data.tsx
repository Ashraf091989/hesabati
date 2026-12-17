import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { cloudStore, localStore, supabase, type Store } from './store';
import { TABLES, type Profile, type TableName, type Tables } from './types';
import { DEFAULT_RATES, uid, type Rates } from './calc';

interface Ctx {
  d: Tables; store: Store; me: Profile | null; isOwner: boolean; loading: boolean; error: string | null;
  session: Session | null; rates: Rates; ratesDate: string | null;
  reload(): Promise<void>; refreshRates(): Promise<void>; setManualRates(r: Rates): void;
  add<T extends object>(t: TableName, rows: T | T[]): Promise<void>;
  patch(t: TableName, id: string, p: object): Promise<void>;
  del(t: TableName, id: string): Promise<void>;
  setting<T>(key: string, fallback: T): T;
  saveSetting(key: string, value: unknown): Promise<void>;
}
const C = createContext<Ctx>(null as unknown as Ctx);
export const useData = () => useContext(C);
const empty = Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as Tables;

export const DEFAULT_CATEGORIES: [string, string[]][] = [
  ['أكل وشرب', ['سوبرماركت', 'مطاعم وتوصيل', 'خضار وفاكهة']],
  ['سكن', ['إيجار', 'صيانة البيت']],
  ['فواتير واتصالات', ['كهربا ومياه وغاز', 'نت وموبايل']],
  ['مواصلات وعربية', ['بنزين', 'صيانة', 'رخص ومخالفات']],
  ['تعليم', ['مدارس', 'كورسات', 'كتب وأدوات']],
  ['صحة', ['دكتور وتحاليل', 'أدوية', 'تأمين طبي']],
  ['ملابس', []],
  ['ترفيه وسفر', ['خروجات', 'سفر وتذاكر', 'اشتراكات']],
  ['أصول مستهلكة', ['أجهزة', 'أثاث']],
  ['مصاريف شخصية وهدايا', []],
  ['مصاريف بنكية ورسوم', ['رسوم بنكية', 'رسوم حكومية وإقامات']],
  ['تبرعات وزكاة', ['زكاة', 'صدقات وتبرعات']],
  ['أخرى', []],
];
const DEFAULT_INCOME = ['راتب', 'أتعاب وعمولات', 'عائد استثمار', 'إيجارات', 'أخرى'];
export function defaultCategoryRows() {
  const rows: object[] = [];
  DEFAULT_CATEGORIES.forEach(([name, subs], i) => {
    const id = uid();
    rows.push({ id, name, parent_id: null, kind: 'expense', sort: i });
    subs.forEach((s, j) => rows.push({ id: uid(), name: s, parent_id: id, kind: 'expense', sort: j }));
  });
  DEFAULT_INCOME.forEach((n, i) => rows.push({ id: uid(), name: n, parent_id: null, kind: 'income', sort: i }));
  return rows;
}

const RATES_KEY = 'hesabati.rates';
async function fetchRates(): Promise<Rates | null> {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/EGP');
    const j = await res.json();
    if (j.result !== 'success') return null;
    return { EGP: 1, SAR: 1 / j.rates.SAR, USD: 1 / j.rates.USD };
  } catch { return null; }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [d, setD] = useState<Tables>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const cached = (() => { try { return JSON.parse(localStorage.getItem(RATES_KEY) || 'null'); } catch { return null; } })();
  const [rates, setRates] = useState<Rates>(cached?.rates || DEFAULT_RATES);
  const [ratesDate, setRatesDate] = useState<string | null>(cached?.date || null);

  const client = supabase();
  const store = useMemo(() => (client ? cloudStore(client) : localStore), [client]);

  useEffect(() => {
    if (!client) { setAuthReady(true); return; }
    client.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: sub } = client.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [client]);

  const reload = useCallback(async () => {
    if (store.mode === 'cloud' && !session) { setD(empty); setLoading(false); return; }
    setLoading(true);
    try {
      const all = await store.loadAll();
      const me = store.mode === 'local' ? all.profiles[0] : all.profiles.find((p) => p.id === session?.user.id);
      if (!all.categories.length && me?.role === 'owner') {
        const rows = defaultCategoryRows();
        await store.insert('categories', rows);
        all.categories = rows as Tables['categories'];
      }
      setD(all); setError(null);
    } catch (e) { setError((e as Error).message); }
    setLoading(false);
  }, [store, session]);

  useEffect(() => { if (authReady) reload(); }, [authReady, reload]);

  const refreshRates = useCallback(async () => {
    const r = await fetchRates();
    if (r) {
      const date = new Date().toISOString().slice(0, 10);
      setRates(r); setRatesDate(date);
      localStorage.setItem(RATES_KEY, JSON.stringify({ rates: r, date }));
    }
  }, []);
  useEffect(() => {
    if (!ratesDate || ratesDate !== new Date().toISOString().slice(0, 10)) refreshRates();
  }, [ratesDate, refreshRates]);

  const setManualRates = useCallback((r: Rates) => {
    const date = new Date().toISOString().slice(0, 10);
    setRates(r); setRatesDate(date);
    localStorage.setItem(RATES_KEY, JSON.stringify({ rates: r, date, manual: true }));
  }, []);
  const me = store.mode === 'local' ? d.profiles[0] || null : d.profiles.find((p) => p.id === session?.user.id) || null;

  const add = useCallback(async <T extends object>(t: TableName, rows: T | T[]) => {
    const list = (Array.isArray(rows) ? rows : [rows]).map((r) => ({ id: uid(), ...r }));
    if (t === 'transactions' && store.mode === 'cloud') list.forEach((r) => { (r as Record<string, unknown>).created_by ??= session?.user.id; });
    if (t === 'transactions' && store.mode === 'local') list.forEach((r) => {
      const x = r as Record<string, unknown>; x.created_by ??= 'local-owner'; x.created_at ??= new Date().toISOString();
    });
    await store.insert(t, list);
    setD((p) => ({ ...p, [t]: [...(p[t] as object[]), ...list] }));
  }, [store, session]);
  const patch = useCallback(async (t: TableName, id: string, pt: object) => {
    await store.update(t, id, pt);
    setD((p) => ({ ...p, [t]: (p[t] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...pt } : r)) }));
  }, [store]);
  const del = useCallback(async (t: TableName, id: string) => {
    await store.remove(t, id);
    setD((p) => ({ ...p, [t]: (p[t] as { id?: string; key?: string }[]).filter((r) => r.id !== id && r.key !== id) }));
  }, [store]);
  const setting = useCallback(<T,>(key: string, fallback: T) => {
    const s = d.settings.find((x) => x.key === key);
    return (s ? (s.value as T) : fallback);
  }, [d.settings]);
  const saveSetting = useCallback(async (key: string, value: unknown) => {
    const exists = d.settings.some((x) => x.key === key);
    if (store.mode === 'cloud') await store.update('settings', key, { value }, 'key');
    else if (exists) await store.update('settings', key, { value }, 'key');
    else await store.insert('settings', [{ key, value }]);
    setD((p) => ({ ...p, settings: [...p.settings.filter((x) => x.key !== key), { key, value }] }));
  }, [d.settings, store]);

  const value: Ctx = {
    d, store, me, isOwner: me?.role === 'owner', loading: loading || !authReady, error, session,
    rates, ratesDate, reload, refreshRates, setManualRates, add, patch, del, setting, saveSetting,
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
