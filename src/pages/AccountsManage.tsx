import { useState } from 'react';
import { useData } from '../lib/data';
import { accountBalance } from '../lib/calc';
import { CURRENCIES, CUR_LABEL, type Account, type Currency } from '../lib/types';
import { Header, Money, Sheet, toast } from '../components/ui';

const KIND: Record<string, string> = { bank: 'بنك', cash: 'كاش', credit: 'بطاقة ائتمان', wallet: 'محفظة' };
const num = (s: string) => Number(String(s).replace(/,/g, '')) || 0;
export default function AccountsManage() {
  const { d, add, patch, del, store } = useData();
  const [e, setE] = useState<Partial<Account> | null>(null);
  const [f, setF] = useState<Record<string, string | boolean>>({});
  const open = (a: Partial<Account>) => { setE(a); setF({ name: a.name || '', kind: a.kind || 'bank', currency: a.currency || 'EGP', ob: a.opening_balance != null ? String(a.opening_balance) : '', od: a.opening_date || '', vis: !!a.visible_to_members, arch: !!a.archived }); };
  async function save() {
    if (!String(f.name).trim()) return toast('اكتب اسم الحساب');
    const row = { name: String(f.name).trim(), kind: f.kind, currency: f.currency as Currency, opening_balance: num(String(f.ob)), opening_date: f.od || null, visible_to_members: !!f.vis, archived: !!f.arch };
    if (e?.id) await patch('accounts', e.id, row); else await add('accounts', { ...row, sort: d.accounts.length });
    setE(null);
  }
  async function remove() {
    if (!e?.id) return;
    const used = d.transactions.some((t) => t.from_account_id === e.id || t.to_account_id === e.id);
    if (used) return toast('الحساب عليه حركات. أرشفه بدل ما تمسحه.');
    if (confirm('تمسح الحساب؟')) { await del('accounts', e.id); setE(null); }
  }
  return (
    <div className="app">
      <Header title="إدارة الحسابات" back right={<button className="btn sm" onClick={() => open({})}>+ حساب</button>} />
      <div className="card">
        {[...d.accounts].sort((a, b) => a.sort - b.sort).map((a) => (
          <button key={a.id} className="list-item" onClick={() => open(a)}>
            <span style={{ display: 'flex', flexDirection: 'column' }}><span>{a.name}{a.archived ? ' (مؤرشف)' : ''}</span><span className="small mute">{KIND[a.kind]} · {CUR_LABEL[a.currency]}{a.visible_to_members ? ' · ظاهر للمستخدم الإضافي' : ''}</span></span>
            <Money v={accountBalance(a, d.transactions)} cur={a.currency} />
          </button>
        ))}
        {!d.accounts.length && <span className="mute small">ضيف حساباتك: كل بنك بعملته، والكاش، وكروت الائتمان.</span>}
      </div>
      {e && (
        <Sheet open onClose={() => setE(null)} title={e.id ? 'تعديل حساب' : 'حساب جديد'}>
          <div className="card">
            <label className="fld">الاسم<input value={String(f.name)} onChange={(x) => setF({ ...f, name: x.target.value })} placeholder="مثلاً: البنك الأهلي جنيه" /></label>
            <div style={{ display: 'flex', gap: 10 }}>
              <label className="fld">النوع<select value={String(f.kind)} onChange={(x) => setF({ ...f, kind: x.target.value })}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label className="fld">العملة<select value={String(f.currency)} onChange={(x) => setF({ ...f, currency: x.target.value })}>{CURRENCIES.map((c) => <option key={c} value={c}>{CUR_LABEL[c]}</option>)}</select></label>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <label className="fld">الرصيد الافتتاحي{f.kind === 'credit' ? ' (المديونية بالسالب)' : ''}<input className="num" inputMode="decimal" value={String(f.ob)} onChange={(x) => setF({ ...f, ob: x.target.value })} style={{ textAlign: 'right' }} /></label>
              <label className="fld">بتاريخ<input type="date" value={String(f.od)} onChange={(x) => setF({ ...f, od: x.target.value })} /></label>
            </div>
            {store.mode === 'cloud' && <label className="row"><span>المستخدم الإضافي يقدر يسجل منه</span><input type="checkbox" checked={!!f.vis} onChange={(x) => setF({ ...f, vis: x.target.checked })} style={{ width: 20, height: 20 }} /></label>}
            {e.id && <label className="row"><span>أرشفة الحساب</span><input type="checkbox" checked={!!f.arch} onChange={(x) => setF({ ...f, arch: x.target.checked })} style={{ width: 20, height: 20 }} /></label>}
          </div>
          <button className="btn" style={{ width: '100%' }} onClick={save}>حفظ</button>
          {e.id && <button className="btn danger" style={{ width: '100%', marginTop: 10 }} onClick={remove}>مسح الحساب</button>}
        </Sheet>
      )}
    </div>
  );
}
