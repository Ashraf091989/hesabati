import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../lib/data';
import { assetCost, daysUntil, fmtDate, monthKey, monthLabel, partyBalance, projectBalance, projectMoves, today, convert } from '../lib/calc';
import { CURRENCIES, CUR_LABEL, type Asset, type Currency, type Party, type Project } from '../lib/types';
import { Empty, Header, Money, Seg, Sheet, toast } from '../components/ui';

type Tab = 'assets' | 'projects' | 'inst' | 'parties';
const num = (s: string) => Number(String(s).replace(/,/g, '')) || 0;
const CurSel = ({ v, set }: { v: Currency; set(c: Currency): void }) => (
  <label className="fld">العملة<select value={v} onChange={(e) => set(e.target.value as Currency)}>{CURRENCIES.map((c) => <option key={c} value={c}>{CUR_LABEL[c]}</option>)}</select></label>
);

export default function Assets() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'assets';
  const { d, isOwner, rates } = useData();
  const [assetEdit, setAssetEdit] = useState<Partial<Asset> | null>(null);
  const [projEdit, setProjEdit] = useState<Partial<Project> | null>(null);
  const [partyEdit, setPartyEdit] = useState<Partial<Party> | null>(null);
  const [instFor, setInstFor] = useState<Asset | null>(null);

  const assets = d.assets.filter((a) => !a.archived);
  const totalCost = assets.reduce((s, a) => s + convert(assetCost(a, d.transactions), a.currency, 'EGP', rates), 0);
  const unpaid = d.installments.filter((i) => !i.paid).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const byMonth = new Map<string, number>();
  unpaid.forEach((i) => byMonth.set(monthKey(i.due_date), (byMonth.get(monthKey(i.due_date)) || 0) + convert(i.amount, i.currency, 'EGP', rates)));

  return (
    <div className="app">
      <Header title="الأصول والمشاريع" />
      <Seg value={tab} options={[['assets', 'الأصول'], ['projects', 'المشاريع'], ['inst', 'الأقساط'], ['parties', 'الأشخاص']]} onChange={(t) => setSp({ tab: t })} />

      {tab === 'assets' && (
        <>
          <div className="row small mute" style={{ marginBottom: 10 }}><span>إجمالي التكلفة</span><Money v={totalCost} cur="EGP" cls="" /></div>
          {assets.map((a) => {
            const cost = assetCost(a, d.transactions);
            const ins = d.installments.filter((i) => i.asset_id === a.id);
            const left = ins.filter((i) => !i.paid);
            const leftAmt = left.reduce((s, i) => s + i.amount, 0);
            const pct = cost + leftAmt > 0 ? Math.round((cost / (cost + leftAmt)) * 100) : 100;
            return (
              <div className="card" key={a.id}>
                <div className="row"><b>{a.name}</b>{left.length > 0 && <span className="tag">عليه {left.length} أقساط</span>}</div>
                <div className="row small"><span className="mute">التكلفة لحد دلوقتي</span><Money v={cost} cur={a.currency} /></div>
                <div className="row small"><span className="mute">القيمة السوقية</span>{a.market_value ? <span><Money v={a.market_value} cur={a.currency} /> <span className="mute">{a.market_value_date ? fmtDate(a.market_value_date) : ''}</span></span> : <span className="mute">لم تحدد</span>}</div>
                {ins.length > 0 && <><div className="bar"><div style={{ width: `${pct}%` }} /></div><div className="row small mute"><span>مسدد {pct}%</span><span>باقي <Money v={leftAmt} cur={a.currency} /></span></div></>}
                {a.notes && <span className="small mute">{a.notes}</span>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Link to={`/statement/asset/${a.id}`} className="btn sec sm">كشف</Link>
                  {isOwner && <><button className="btn sec sm" onClick={() => setAssetEdit(a)}>تعديل</button><button className="btn sec sm" onClick={() => setInstFor(a)}>إضافة أقساط</button></>}
                </div>
              </div>
            );
          })}
          {!assets.length && <Empty>مفيش أصول متسجلة.</Empty>}
          {isOwner && <button className="btn ghost" style={{ width: '100%' }} onClick={() => setAssetEdit({ currency: 'EGP' })}>+ إضافة أصل</button>}
        </>
      )}

      {tab === 'projects' && (
        <>
          {d.projects.filter((p) => !p.archived).map((p) => {
            const m = projectMoves(p, d.transactions);
            const paid = m.filter((x) => x.delta > 0).reduce((s, x) => s + x.delta, 0);
            const back = -m.filter((x) => x.delta < 0).reduce((s, x) => s + x.delta, 0);
            const partner = d.parties.find((x) => x.id === p.partner_id);
            return (
              <div className="card" key={p.id}>
                <div className="row"><b>{p.name}</b><span className="small mute">نصيبي {p.my_share_pct}%</span></div>
                <div className="row small"><span className="mute">اللي دفعته</span><Money v={paid + (p.opening_balance || 0)} cur={p.currency} /></div>
                <div className="row small"><span className="mute">اللي رجعلي</span><Money v={back} cur={p.currency} cls="pos" /></div>
                <div className="row small"><span className="mute">صافي المستثمر</span><Money v={projectBalance(p, d.transactions)} cur={p.currency} /></div>
                {partner && <div className="row small"><span className="mute">رصيد الشريك ({partner.name})</span><Money v={partyBalance(partner, d.transactions)} cur={partner.currency} sign /></div>}
                {p.notes && <span className="small mute">{p.notes}</span>}
                <div style={{ display: 'flex', gap: 8 }}>
                  <Link to={`/statement/project/${p.id}`} className="btn sec sm">كشف حساب المشروع</Link>
                  {isOwner && <button className="btn sec sm" onClick={() => setProjEdit(p)}>تعديل</button>}
                </div>
              </div>
            );
          })}
          {!d.projects.length && <Empty>مفيش مشاريع.</Empty>}
          {isOwner && <button className="btn ghost" style={{ width: '100%' }} onClick={() => setProjEdit({ currency: 'EGP', my_share_pct: 100 })}>+ مشروع جديد</button>}
        </>
      )}

      {tab === 'inst' && (
        <>
          <div className="card warn small">هيظهرلك تنبيه في الرئيسية قبل كل قسط بـ 15 يوم.</div>
          {unpaid.map((i) => {
            const a = d.assets.find((x) => x.id === i.asset_id); const n = daysUntil(i.due_date);
            return (
              <div className="card" key={i.id}>
                <div className="row"><b>{i.title || a?.name || 'قسط'}</b><Money v={i.amount} cur={i.currency} /></div>
                <div className="row small" style={{ color: n <= 15 ? 'var(--amber)' : 'var(--mute)' }}><span>{fmtDate(i.due_date)}{a && i.title ? ` · ${a.name}` : ''}</span><span>{n < 0 ? `متأخر ${-n} يوم` : `بعد ${n} يوم`}</span></div>
                {isOwner && <div style={{ display: 'flex', gap: 8 }}><Link className="btn sm" to={`/add?type=payment&inst=${i.id}`}>سجل السداد</Link><InstDelete id={i.id} /></div>}
              </div>
            );
          })}
          {!unpaid.length && <Empty>مفيش أقساط جاية. ضيف أقساط من تبويب الأصول.</Empty>}
          {byMonth.size > 0 && (
            <div className="card"><h2>السيولة المطلوبة (بالجنيه)</h2>
              {[...byMonth.entries()].map(([k, v]) => <div className="row small" key={k}><span className="mute">{monthLabel(k)}</span><Money v={v} /></div>)}
            </div>
          )}
        </>
      )}

      {tab === 'parties' && (
        <>
          <div className="small mute" style={{ marginBottom: 8 }}>الموجب = ليك عنده، السالب = عليك له</div>
          {d.parties.filter((p) => !p.archived).map((p) => (
            <div className="card" key={p.id}>
              <div className="row"><b>{p.name}</b><Money v={partyBalance(p, d.transactions)} cur={p.currency} sign /></div>
              {p.notes && <span className="small mute">{p.notes}</span>}
              <div style={{ display: 'flex', gap: 8 }}><Link to={`/statement/party/${p.id}`} className="btn sec sm">كشف حساب</Link>{isOwner && <button className="btn sec sm" onClick={() => setPartyEdit(p)}>تعديل</button>}</div>
            </div>
          ))}
          {!d.parties.length && <Empty>مفيش أشخاص.</Empty>}
          {isOwner && <button className="btn ghost" style={{ width: '100%' }} onClick={() => setPartyEdit({ currency: 'EGP', opening_balance: 0 })}>+ شخص جديد</button>}
        </>
      )}

      {assetEdit && <AssetForm v={assetEdit} close={() => setAssetEdit(null)} />}
      {projEdit && <ProjectForm v={projEdit} close={() => setProjEdit(null)} />}
      {partyEdit && <PartyForm v={partyEdit} close={() => setPartyEdit(null)} />}
      {instFor && <InstForm asset={instFor} close={() => setInstFor(null)} />}
    </div>
  );
}

function InstDelete({ id }: { id: string }) {
  const { del } = useData();
  return <button className="btn danger sm" onClick={() => confirm('تمسح القسط ده؟') && del('installments', id)}>مسح</button>;
}

function AssetForm({ v, close }: { v: Partial<Asset>; close(): void }) {
  const { add, patch } = useData();
  const [f, setF] = useState({ name: v.name || '', currency: (v.currency || 'EGP') as Currency, initial_cost: String(v.initial_cost ?? ''), acquired_date: v.acquired_date || '', market_value: v.market_value != null ? String(v.market_value) : '', market_value_date: v.market_value_date || '', notes: v.notes || '', archived: !!v.archived });
  const s = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  async function save() {
    if (!f.name.trim()) return toast('اكتب اسم الأصل');
    const row = { name: f.name.trim(), currency: f.currency, initial_cost: num(f.initial_cost), acquired_date: f.acquired_date || null, market_value: f.market_value ? num(f.market_value) : null, market_value_date: f.market_value_date || (f.market_value ? today() : null), notes: f.notes || null, archived: f.archived };
    if (v.id) await patch('assets', v.id, row); else await add('assets', row);
    close();
  }
  return (
    <Sheet open onClose={close} title={v.id ? 'تعديل أصل' : 'أصل جديد'}>
      <div className="card">
        <label className="fld">الاسم<input value={f.name} onChange={s('name')} /></label>
        <div style={{ display: 'flex', gap: 10 }}><CurSel v={f.currency} set={(c) => setF({ ...f, currency: c })} /><label className="fld">تاريخ الشراء<input type="date" value={f.acquired_date} onChange={s('acquired_date')} /></label></div>
        <label className="fld">التكلفة الأولية (اللي اتدفع قبل ما تبدأ تسجل على التطبيق)<input className="num" inputMode="decimal" value={f.initial_cost} onChange={s('initial_cost')} style={{ textAlign: 'right' }} /></label>
        <span className="small mute">أي سداد بعد كده تسجله كـ "سداد" على الأصل، وبيتضاف لتكلفته تلقائي.</span>
        <div style={{ display: 'flex', gap: 10 }}>
          <label className="fld">القيمة السوقية (اختياري)<input className="num" inputMode="decimal" value={f.market_value} onChange={s('market_value')} style={{ textAlign: 'right' }} /></label>
          <label className="fld">بتاريخ<input type="date" value={f.market_value_date} onChange={s('market_value_date')} /></label>
        </div>
        <label className="fld">ملاحظات<input value={f.notes} onChange={s('notes')} /></label>
        {v.id && <label className="row"><span>أرشفة (اتباع أو خلص)</span><input type="checkbox" checked={f.archived} onChange={(e) => setF({ ...f, archived: e.target.checked })} style={{ width: 20, height: 20 }} /></label>}
      </div>
      <button className="btn" style={{ width: '100%' }} onClick={save}>حفظ</button>
    </Sheet>
  );
}

function ProjectForm({ v, close }: { v: Partial<Project>; close(): void }) {
  const { d, add, patch } = useData();
  const [f, setF] = useState({ name: v.name || '', currency: (v.currency || 'EGP') as Currency, my_share_pct: String(v.my_share_pct ?? 100), partner_id: v.partner_id || '', opening_balance: String(v.opening_balance ?? ''), notes: v.notes || '', archived: !!v.archived });
  const s = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  async function save() {
    if (!f.name.trim()) return toast('اكتب اسم المشروع');
    const row = { name: f.name.trim(), currency: f.currency, my_share_pct: num(f.my_share_pct), partner_id: f.partner_id || null, opening_balance: num(f.opening_balance), notes: f.notes || null, archived: f.archived };
    if (v.id) await patch('projects', v.id, row); else await add('projects', row);
    close();
  }
  return (
    <Sheet open onClose={close} title={v.id ? 'تعديل مشروع' : 'مشروع جديد'}>
      <div className="card">
        <label className="fld">اسم المشروع<input value={f.name} onChange={s('name')} /></label>
        <div style={{ display: 'flex', gap: 10 }}><CurSel v={f.currency} set={(c) => setF({ ...f, currency: c })} /><label className="fld">نصيبي %<input className="num" inputMode="decimal" value={f.my_share_pct} onChange={s('my_share_pct')} style={{ textAlign: 'right' }} /></label></div>
        <label className="fld">الشريك (اختياري)<select value={f.partner_id} onChange={s('partner_id')}><option value="">بدون</option>{d.parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="fld">رأس المال اللي حطيته قبل التطبيق<input className="num" inputMode="decimal" value={f.opening_balance} onChange={s('opening_balance')} style={{ textAlign: 'right' }} /></label>
        <label className="fld">ملاحظات (مثلاً طريقة توزيع الأرباح)<input value={f.notes} onChange={s('notes')} /></label>
        {v.id && <label className="row"><span>أرشفة المشروع</span><input type="checkbox" checked={f.archived} onChange={(e) => setF({ ...f, archived: e.target.checked })} style={{ width: 20, height: 20 }} /></label>}
      </div>
      <button className="btn" style={{ width: '100%' }} onClick={save}>حفظ</button>
    </Sheet>
  );
}

function PartyForm({ v, close }: { v: Partial<Party>; close(): void }) {
  const { add, patch } = useData();
  const ob = v.opening_balance || 0;
  const [f, setF] = useState({ name: v.name || '', currency: (v.currency || 'EGP') as Currency, amt: ob ? String(Math.abs(ob)) : '', dir: ob < 0 ? 'them' : 'me', notes: v.notes || '', archived: !!v.archived });
  const s = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  async function save() {
    if (!f.name.trim()) return toast('اكتب الاسم');
    const row = { name: f.name.trim(), currency: f.currency, opening_balance: (f.dir === 'them' ? -1 : 1) * num(f.amt), notes: f.notes || null, archived: f.archived };
    if (v.id) await patch('parties', v.id, row); else await add('parties', row);
    close();
  }
  return (
    <Sheet open onClose={close} title={v.id ? 'تعديل شخص' : 'شخص جديد'}>
      <div className="card">
        <label className="fld">الاسم<input value={f.name} onChange={s('name')} /></label>
        <CurSel v={f.currency} set={(c) => setF({ ...f, currency: c })} />
        <div style={{ display: 'flex', gap: 10 }}>
          <label className="fld">الرصيد الافتتاحي<input className="num" inputMode="decimal" value={f.amt} onChange={s('amt')} style={{ textAlign: 'right' }} /></label>
          <label className="fld">نوعه<select value={f.dir} onChange={s('dir')}><option value="me">ليا عنده</option><option value="them">عليا له</option></select></label>
        </div>
        <label className="fld">ملاحظات<input value={f.notes} onChange={s('notes')} /></label>
        {v.id && <label className="row"><span>أرشفة (الحساب اتقفل)</span><input type="checkbox" checked={f.archived} onChange={(e) => setF({ ...f, archived: e.target.checked })} style={{ width: 20, height: 20 }} /></label>}
      </div>
      <button className="btn" style={{ width: '100%' }} onClick={save}>حفظ</button>
    </Sheet>
  );
}

function InstForm({ asset, close }: { asset: Asset; close(): void }) {
  const { add } = useData();
  const [f, setF] = useState({ title: `قسط ${asset.name}`, amount: '', first: today(), count: '1', every: '3' });
  const s = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  async function save() {
    const amt = num(f.amount), n = Math.max(1, Math.min(240, num(f.count))), ev = Math.max(1, num(f.every));
    if (!amt) return toast('اكتب مبلغ القسط');
    const rows = [];
    for (let i = 0; i < n; i++) {
      const dt = new Date(f.first + 'T00:00:00'); dt.setMonth(dt.getMonth() + i * ev);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      rows.push({ asset_id: asset.id, title: f.title, due_date: iso, amount: amt, currency: asset.currency, paid: false, paid_tx_id: null });
    }
    await add('installments', rows);
    toast(`اتضاف ${n} قسط`); close();
  }
  return (
    <Sheet open onClose={close} title={`أقساط ${asset.name}`}>
      <div className="card">
        <label className="fld">اسم القسط<input value={f.title} onChange={s('title')} /></label>
        <label className="fld">مبلغ القسط ({CUR_LABEL[asset.currency]})<input className="num" inputMode="decimal" value={f.amount} onChange={s('amount')} style={{ textAlign: 'right' }} /></label>
        <label className="fld">تاريخ أول قسط<input type="date" value={f.first} onChange={s('first')} /></label>
        <div style={{ display: 'flex', gap: 10 }}>
          <label className="fld">عدد الأقساط<input className="num" inputMode="numeric" value={f.count} onChange={s('count')} style={{ textAlign: 'right' }} /></label>
          <label className="fld">كل كام شهر<input className="num" inputMode="numeric" value={f.every} onChange={s('every')} style={{ textAlign: 'right' }} /></label>
        </div>
      </div>
      <button className="btn" style={{ width: '100%' }} onClick={save}>إضافة</button>
    </Sheet>
  );
}
