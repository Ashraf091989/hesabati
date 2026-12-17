import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useData } from '../lib/data';
import { CUR_LABEL, TX_LABEL, type Currency, type Tx, type TxType } from '../lib/types';
import { fmt2, today } from '../lib/calc';
import { Header, toast } from '../components/ui';

type Target = 'party' | 'project' | 'asset';
const num = (s: string) => Number(String(s).replace(/,/g, '')) || 0;

export default function AddTx() {
  const { id } = useParams();
  const nav = useNavigate();
  const { d, add, patch, del, isOwner, me, rates } = useData();
  const existing = id ? d.transactions.find((t) => t.id === id) : undefined;
  const [sp] = useSearchParams();
  const qInst = !existing && sp.get('inst') ? d.installments.find((i) => i.id === sp.get('inst')) : undefined;
  const types: TxType[] = isOwner ? ['expense', 'income', 'transfer', 'payment', 'collection', 'party_charge'] : ['expense'];
  const accounts = d.accounts.filter((a) => !a.archived && (isOwner || a.visible_to_members)).sort((a, b) => a.sort - b.sort);

  const [type, setType] = useState<TxType>(existing?.type || (sp.get('type') as TxType) || 'expense');
  const [date, setDate] = useState(existing?.date || today());
  const [amount, setAmount] = useState(existing ? String(existing.amount) : qInst ? String(qInst.amount) : '');
  const [fromAcc, setFromAcc] = useState(existing?.from_account_id || localStorage.getItem('hesabati.lastAcc') || accounts[0]?.id || '');
  const [toAcc, setToAcc] = useState(existing?.to_account_id || accounts[0]?.id || '');
  const [rate, setRate] = useState(existing ? String(existing.rate) : '');
  const [amount2, setAmount2] = useState(existing?.amount2 != null ? String(Math.abs(existing.amount2)) : '');
  const [a2touched, setA2touched] = useState(!!existing);
  const cat0 = existing?.category_id ? d.categories.find((c) => c.id === existing.category_id) : undefined;
  const [mainCat, setMainCat] = useState(cat0 ? (cat0.parent_id || cat0.id) : '');
  const [subCat, setSubCat] = useState(cat0?.parent_id ? cat0.id : '');
  const [target, setTarget] = useState<Target>(existing?.asset_id || qInst ? 'asset' : existing?.project_id && !existing.party_id ? 'project' : 'party');
  const [partyId, setPartyId] = useState(existing?.party_id || '');
  const [projectId, setProjectId] = useState(existing?.project_id || '');
  const [assetId, setAssetId] = useState(existing?.asset_id || qInst?.asset_id || '');
  const [instId, setInstId] = useState(existing?.installment_id || qInst?.id || '');
  const [dir, setDir] = useState<'me' | 'them'>(existing && existing.type === 'party_charge' && (existing.amount2 ?? 0) < 0 ? 'them' : 'me');
  const [desc, setDesc] = useState(existing?.description || qInst?.title || '');
  const [notes, setNotes] = useState(existing?.notes || '');
  const [busy, setBusy] = useState(false);

  const usesFrom = type === 'expense' || type === 'transfer' || type === 'payment';
  const usesTo = type === 'income' || type === 'transfer' || type === 'collection';
  const accCur = (aid: string) => d.accounts.find((a) => a.id === aid)?.currency || 'EGP';
  const party = d.parties.find((p) => p.id === partyId);
  const project = d.projects.find((p) => p.id === projectId);
  const asset = d.assets.find((p) => p.id === assetId);

  const cur1: Currency = type === 'party_charge' ? (party?.currency || 'EGP') : accCur(usesFrom ? fromAcc : toAcc) as Currency;
  const cur2: Currency | null = type === 'transfer' ? accCur(toAcc) as Currency
    : type === 'payment' || type === 'collection' ? (target === 'party' ? party?.currency : target === 'project' ? project?.currency : asset?.currency) || null
    : type === 'expense' && projectId ? project?.currency || null
    : type === 'income' && projectId ? project?.currency || null : null;
  const foreign: Currency | null = cur1 !== 'EGP' ? cur1 : cur2 && cur2 !== 'EGP' ? cur2 : null;
  useEffect(() => { if (!existing && foreign) setRate(String(Math.round(rates[foreign] * 100) / 100)); if (!foreign && !existing) setRate('1'); }, [foreign]); // eslint-disable-line

  const autoA2 = useMemo(() => {
    if (!cur2 || cur2 === cur1) return num(amount);
    const r = num(rate) || 1;
    const egp = cur1 === 'EGP' ? num(amount) : num(amount) * (cur1 === foreign ? r : rates[cur1]);
    return cur2 === 'EGP' ? egp : egp / (cur2 === foreign ? r : rates[cur2]);
  }, [amount, rate, cur1, cur2, foreign, rates]);
  useEffect(() => { if (!a2touched) setAmount2(autoA2 ? String(Math.round(autoA2 * 100) / 100) : ''); }, [autoA2, a2touched]);

  const mains = d.categories.filter((c) => !c.parent_id && c.kind === (type === 'income' ? 'income' : 'expense')).sort((a, b) => a.sort - b.sort);
  const subs = d.categories.filter((c) => c.parent_id === mainCat).sort((a, b) => a.sort - b.sort);
  const insts = d.installments.filter((i) => i.asset_id === assetId && (!i.paid || i.id === existing?.installment_id)).sort((a, b) => a.due_date.localeCompare(b.due_date));

  async function save() {
    const amt = num(amount);
    if (!amt) return toast('اكتب المبلغ');
    if (usesFrom && !fromAcc) return toast('اختار الحساب اللي دفعت منه');
    if (usesTo && !toAcc) return toast('اختار الحساب اللي دخلت عليه الفلوس');
    if (type === 'transfer' && fromAcc === toAcc) return toast('اختار حسابين مختلفين');
    if ((type === 'payment' || type === 'collection') && !(target === 'party' ? partyId : target === 'project' ? projectId : assetId)) return toast('اختار الشخص أو المشروع أو الأصل');
    if (type === 'party_charge' && !partyId) return toast('اختار الشخص');
    const needA2 = type === 'transfer' || type === 'payment' || type === 'collection' || type === 'party_charge' || !!projectId;
    let a2: number | null = needA2 ? (cur2 && cur2 !== cur1 ? num(amount2) : amt) : null;
    if (type === 'party_charge') a2 = dir === 'me' ? amt : -amt;
    const row: Partial<Tx> = {
      date, type, amount: amt, currency: cur1, rate: foreign ? num(rate) || 1 : 1, amount2: a2,
      from_account_id: usesFrom ? fromAcc : null, to_account_id: usesTo ? toAcc : null,
      category_id: type === 'expense' || type === 'income' ? (subCat || mainCat || null) : null,
      party_id: (type === 'payment' || type === 'collection') && target === 'party' ? partyId || null : type === 'party_charge' ? partyId : type === 'income' ? partyId || null : null,
      project_id: (type === 'payment' || type === 'collection') && target === 'project' ? projectId : (type === 'expense' || type === 'income') ? projectId || null : (target === 'asset' ? asset?.project_id || null : null),
      asset_id: type === 'payment' && target === 'asset' ? assetId : type === 'expense' ? assetId || null : null,
      installment_id: type === 'payment' && target === 'asset' ? instId || null : null,
      description: desc.trim() || defaultDesc(), notes: notes.trim() || null,
    };
    if (row.asset_id) row.project_id = null; // الأصل له حسابه الخاص
    setBusy(true);
    try {
      if (existing) {
        await patch('transactions', existing.id, row);
        if (existing.installment_id && existing.installment_id !== row.installment_id) await patch('installments', existing.installment_id, { paid: false, paid_tx_id: null });
        if (row.installment_id) await patch('installments', row.installment_id, { paid: true, paid_tx_id: existing.id });
      } else {
        const newId = crypto.randomUUID();
        await add('transactions', { id: newId, ...row });
        if (row.installment_id) await patch('installments', row.installment_id, { paid: true, paid_tx_id: newId });
      }
      if (usesFrom) localStorage.setItem('hesabati.lastAcc', fromAcc);
      toast('اتحفظت');
      nav(-1);
    } catch (e) { toast('حصلت مشكلة: ' + (e as Error).message); }
    setBusy(false);
  }
  function defaultDesc() {
    const c = d.categories.find((x) => x.id === (subCat || mainCat));
    if (c) return c.name;
    if (type === 'payment' || type === 'collection') return `${TX_LABEL[type]} ${target === 'party' ? party?.name : target === 'project' ? project?.name : asset?.name}`;
    return TX_LABEL[type];
  }
  async function remove() {
    if (!existing || !confirm('متأكد إنك عايز تمسح الحركة دي؟')) return;
    if (existing.installment_id) await patch('installments', existing.installment_id, { paid: false, paid_tx_id: null });
    await del('transactions', existing.id);
    toast('اتمسحت'); nav(-1);
  }

  const accSelect = (label: string, v: string, set: (s: string) => void) => (
    <label className="fld">{label}
      <select value={v} onChange={(e) => set(e.target.value)}>
        <option value="">اختار...</option>
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({CUR_LABEL[a.currency]})</option>)}
      </select>
    </label>
  );
  const creator = existing?.created_by ? d.profiles.find((p) => p.id === existing.created_by)?.display_name : null;

  return (
    <div className="app">
      <Header title={existing ? 'تعديل حركة' : 'تسجيل حركة'} back />
      {types.length > 1 && (
        <div className="chips" style={{ flexWrap: 'wrap', marginBottom: 12 }} role="group" aria-label="نوع الحركة">
          {types.map((t) => <button key={t} className={`chip ${t === type ? 'on' : ''}`} onClick={() => { setType(t); setMainCat(''); setSubCat(''); }}>{TX_LABEL[t]}</button>)}
        </div>
      )}
      {accounts.length === 0 && type !== 'party_charge' && (
        <div className="card warn small">مفيش حسابات لسه. {isOwner ? <Link to="/settings/accounts">ضيف حساب الأول</Link> : 'اطلب من صاحب الحساب يفتحلك حساب تسجل منه.'}</div>
      )}

      <div className="card">
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
          <label className="fld" style={{ flex: 2 }}>المبلغ
            <input className="num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" style={{ fontSize: 24, fontWeight: 700, textAlign: 'right' }} autoFocus={!existing} />
          </label>
          <div className="fld" style={{ flex: 1 }}>العملة<div style={{ minHeight: 46, display: 'flex', alignItems: 'center', fontSize: 16, color: 'var(--ink)' }}>{CUR_LABEL[cur1]}</div></div>
        </div>
        {foreign && (
          <>
            <label className="fld">سعر الصرف لهذه العملية: كام جنيه لكل 1 {CUR_LABEL[foreign]}
              <input className="num" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} style={{ textAlign: 'right' }} />
            </label>
            {cur1 !== 'EGP' && <span className="small mute">يعادل <span className="num">{fmt2(num(amount) * (num(rate) || 0))}</span> ج.م</span>}
          </>
        )}
      </div>

      <div className="card">
        {type === 'party_charge' && (
          <>
            <label className="fld">الشخص
              <select value={partyId} onChange={(e) => setPartyId(e.target.value)}><option value="">اختار...</option>{d.parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
            <label className="fld">نوع القيد
              <select value={dir} onChange={(e) => setDir(e.target.value as 'me' | 'them')}><option value="me">يزود اللي ليا عنده (مثلاً اتفقنا إنه هيدفعلي)</option><option value="them">يزود اللي عليا له (مثلاً عمولة مستحقة له)</option></select>
            </label>
            <span className="small mute">القيد ده بيتسجل على حساب الشخص من غير ما فلوس تخرج أو تدخل حساباتك.</span>
          </>
        )}
        {usesFrom && accSelect(type === 'transfer' ? 'من حساب' : 'دفعت منين', fromAcc, setFromAcc)}
        {usesTo && accSelect(type === 'transfer' ? 'إلى حساب' : 'دخلت على أنهي حساب', toAcc, setToAcc)}

        {(type === 'payment' || type === 'collection') && (
          <>
            <label className="fld">{type === 'payment' ? 'سددت لمين أو لإيه' : 'حصلت من مين'}
              <select value={target} onChange={(e) => setTarget(e.target.value as Target)}>
                <option value="party">شخص (سلفة، مديونية، عمولة)</option>
                <option value="project">مشروع</option>
                {type === 'payment' && <option value="asset">أصل أو قسط</option>}
              </select>
            </label>
            {target === 'party' && <label className="fld">الشخص<select value={partyId} onChange={(e) => setPartyId(e.target.value)}><option value="">اختار...</option>{d.parties.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
            {target === 'project' && <label className="fld">المشروع<select value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">اختار...</option>{d.projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
            {target === 'asset' && (
              <>
                <label className="fld">الأصل<select value={assetId} onChange={(e) => { setAssetId(e.target.value); setInstId(''); }}><option value="">اختار...</option>{d.assets.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                {insts.length > 0 && <label className="fld">القسط (اختياري)<select value={instId} onChange={(e) => { setInstId(e.target.value); const i = insts.find((x) => x.id === e.target.value); if (i && !amount) setAmount(String(i.amount)); }}><option value="">مش قسط محدد</option>{insts.map((i) => <option key={i.id} value={i.id}>{i.title || 'قسط'} - {i.due_date.split('-').reverse().join('/')} - {fmt2(i.amount)}</option>)}</select></label>}
              </>
            )}
            {target === 'party' && <span className="small mute">{type === 'payment' ? 'السداد لشخص بيزود اللي ليك عنده (أو بيقلل اللي عليك له).' : 'التحصيل من شخص بيقلل اللي ليك عنده (أو بيزود اللي عليك له).'}</span>}
          </>
        )}

        {cur2 && cur2 !== cur1 && (type !== 'expense' && type !== 'income' || projectId) && (
          <label className="fld">المبلغ بـ{CUR_LABEL[cur2]} ({type === 'transfer' ? 'اللي هيوصل الحساب التاني' : 'على حساب الطرف التاني'})
            <input className="num" inputMode="decimal" value={amount2} onChange={(e) => { setAmount2(e.target.value); setA2touched(true); }} style={{ textAlign: 'right' }} />
          </label>
        )}

        {(type === 'expense' || type === 'income') && (
          <>
            <div style={{ display: 'flex', gap: 10 }}>
              <label className="fld">{type === 'income' ? 'مصدر الدخل' : 'البند الرئيسي'}
                <select value={mainCat} onChange={(e) => { setMainCat(e.target.value); setSubCat(''); }}><option value="">بدون بند</option>{mains.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              </label>
              {subs.length > 0 && <label className="fld">بند فرعي (اختياري)
                <select value={subCat} onChange={(e) => setSubCat(e.target.value)}><option value="">على الرئيسي مباشرة</option>{subs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              </label>}
            </div>
            {isOwner && <Link to="/categories" className="small">+ إضافة أو تعديل البنود</Link>}
            {isOwner && d.projects.length > 0 && (
              <label className="fld">على حساب مشروع (اختياري)
                <select value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">لا</option>{d.projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              </label>
            )}
            {isOwner && type === 'income' && d.parties.length > 0 && (
              <label className="fld">من شخص (اختياري، بيقلل اللي ليا عنده)
                <select value={partyId} onChange={(e) => setPartyId(e.target.value)}><option value="">لا</option>{d.parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              </label>
            )}
          </>
        )}
      </div>

      <div className="card">
        <label className="fld">التاريخ<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="fld">الوصف<input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="مثلاً: مشتريات سوبرماركت" /></label>
        <label className="fld">ملاحظات<input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="اختياري" /></label>
        {creator && <span className="small mute">سجلها: {creator}</span>}
      </div>
      <button className="btn" style={{ width: '100%' }} disabled={busy || (!isOwner && !me?.can_add_expense)} onClick={save}>{existing ? 'حفظ التعديل' : 'حفظ الحركة'}</button>
      {existing && (isOwner || existing.created_by === me?.id) && <button className="btn danger" style={{ width: '100%', marginTop: 10 }} onClick={remove}>مسح الحركة</button>}
      <div style={{ height: 20 }} />
    </div>
  );
}
