import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useEffect, useState, type ReactNode } from 'react';
import { CUR_SHORT } from '../lib/types';
import { fmt2 } from '../lib/calc';
import { useData } from '../lib/data';

const P: Record<string, ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  card: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18" /></>,
  asset: <path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6" />,
  chart: <path d="M5 20V10M12 20V4M19 20v-7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  back: <path d="M9 6l6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></>,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
};
export function Icon({ n, s = 22 }: { n: string; s?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>;
}
export function Nav() {
  const { me, isOwner } = useData();
  const canAssets = isOwner || me?.can_view_assets;
  const canReports = isOwner || me?.can_view_reports;
  return (
    <>
      {(isOwner || me?.can_add_expense) && <Link to="/add" className="fab" aria-label="تسجيل حركة جديدة"><Icon n="plus" s={26} /></Link>}
      <nav className="nav noprint">
        <NavLink to="/" end><Icon n="home" />الرئيسية</NavLink>
        <NavLink to="/accounts"><Icon n="card" />الحسابات</NavLink>
        <span style={{ width: 60 }} />
        {canAssets ? <NavLink to="/assets"><Icon n="asset" />الأصول</NavLink> : <NavLink to="/txs"><Icon n="list" />الحركات</NavLink>}
        {canReports ? <NavLink to="/reports"><Icon n="chart" />التقارير</NavLink> : <NavLink to="/settings"><Icon n="gear" />الإعدادات</NavLink>}
      </nav>
    </>
  );
}
export function Header({ title, back, right }: { title: string; back?: boolean | string; right?: ReactNode }) {
  const nav = useNavigate();
  return (
    <div className="hdr">
      {back ? <button className="icon" aria-label="رجوع" onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}><Icon n="back" /></button> : null}
      <h1 style={{ flex: 1 }}>{title}</h1>
      {right}
    </div>
  );
}
export function Money({ v, cur, cls = '', sign = false }: { v: number; cur?: string; cls?: string; sign?: boolean }) {
  const c = v < -0.004 ? 'neg' : sign && v > 0.004 ? 'pos' : '';
  return <span className={`num ${c} ${cls}`}>{sign && v > 0.004 ? '+' : ''}{fmt2(v)}{cur ? ' ' + (CUR_SHORT[cur] || cur) : ''}</span>;
}
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose(): void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="hdr"><h1 style={{ flex: 1, fontSize: 18 }}>{title}</h1><button className="icon" aria-label="إغلاق" onClick={onClose}><Icon n="close" /></button></div>
        {children}
      </div>
    </div>
  );
}
let toastFn: ((m: string) => void) | null = null;
export const toast = (m: string) => toastFn?.(m);
export function Toaster() {
  const [m, setM] = useState<string | null>(null);
  useEffect(() => { toastFn = (x) => { setM(x); setTimeout(() => setM(null), 2600); }; return () => { toastFn = null; }; }, []);
  return m ? <div className="toast" role="status">{m}</div> : null;
}
export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [NoInfer<T>, string][]; onChange(v: T): void }) {
  return <div className="seg" role="group">{options.map(([k, l]) => <button key={k} className={k === value ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}</div>;
}
export function Empty({ children }: { children: ReactNode }) { return <div className="empty">{children}</div>; }
