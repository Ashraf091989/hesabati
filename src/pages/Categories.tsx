import { useMemo, useState } from 'react';
import { useData } from '../lib/data';
import { monthKey, today, txIn, fmt } from '../lib/calc';
import type { Category } from '../lib/types';
import { Header, Icon, Seg, Sheet, toast } from '../components/ui';

export default function Categories() {
  const { d, add, patch, del, isOwner, rates } = useData();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ cat?: Category; parent?: string | null } | null>(null);
  const [name, setName] = useState('');
  const month = monthKey(today());
  const totals = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of d.transactions) if (t.category_id && monthKey(t.date) === month) m.set(t.category_id, (m.get(t.category_id) || 0) + txIn(t, 'EGP', rates));
    return m;
  }, [d.transactions, month, rates]);
  const mains = d.categories.filter((c) => !c.parent_id && c.kind === kind).sort((a, b) => a.sort - b.sort);
  const subsOf = (id: string) => d.categories.filter((c) => c.parent_id === id).sort((a, b) => a.sort - b.sort);
  const totalOf = (id: string) => (totals.get(id) || 0) + subsOf(id).reduce((s, c) => s + (totals.get(c.id) || 0), 0);

  function startAdd(parent: string | null) { setName(''); setEdit({ parent }); }
  function startEdit(cat: Category) { setName(cat.name); setEdit({ cat }); }
  async function save() {
    if (!name.trim()) return toast('اكتب اسم البند');
    if (edit?.cat) await patch('categories', edit.cat.id, { name: name.trim() });
    else {
      const sibs = d.categories.filter((c) => c.parent_id === (edit?.parent ?? null) && c.kind === kind);
      await add('categories', { name: name.trim(), parent_id: edit?.parent ?? null, kind, sort: sibs.length });
      if (edit?.parent) setOpen(edit.parent);
    }
    setEdit(null);
  }
  async function remove(cat: Category) {
    const used = d.transactions.filter((t) => t.category_id === cat.id || subsOf(cat.id).some((s) => s.id === t.category_id)).length;
    if (!confirm(used ? `البند ده عليه ${used} حركة، هتفضل موجودة بس من غير بند. تمسحه؟` : 'تمسح البند ده؟')) return;
    for (const t of d.transactions.filter((t) => t.category_id === cat.id || subsOf(cat.id).some((s) => s.id === t.category_id))) await patch('transactions', t.id, { category_id: null });
    for (const s of subsOf(cat.id)) await del('categories', s.id);
    await del('categories', cat.id);
    setEdit(null);
  }

  return (
    <div className="app">
      <Header title="البنود" back right={isOwner && <button className="btn sm" onClick={() => startAdd(null)}><Icon n="plus" s={18} />بند رئيسي</button>} />
      <Seg value={kind} options={[['expense', 'بنود المصاريف'], ['income', 'مصادر الدخل']]} onChange={(v) => setKind(v as 'expense' | 'income')} />
      <p className="small mute" style={{ marginTop: 0 }}>تقدر تسجل على البند الرئيسي مباشرة أو على بند فرعي تحته. الأرقام دي مصاريف الشهر الحالي بالجنيه.</p>
      {mains.map((c) => {
        const subs = subsOf(c.id); const isOpen = open === c.id;
        return (
          <div className="card" key={c.id} style={{ padding: 0, gap: 0 }}>
            <button className="list-item" style={{ padding: '12px 14px', minHeight: 54 }} onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen}>
              <span style={{ display: 'flex', flexDirection: 'column' }}><b style={{ fontWeight: 600 }}>{c.name}</b><span className="small mute">{subs.length ? `${subs.length} بنود فرعية` : 'بدون بنود فرعية'}</span></span>
              <span className="num">{fmt(totalOf(c.id))}</span>
            </button>
            {isOpen && (
              <div style={{ padding: '4px 14px 12px', borderTop: '1px solid #EEF0EC' }}>
                <div className="tree-sub">
                  {subs.map((s) => (
                    <div className="row" key={s.id} style={{ minHeight: 40 }}>
                      <span>{s.name}</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span className="num mute">{fmt(totals.get(s.id) || 0)}</span>
                        {isOwner && <button className="icon" aria-label={`تعديل ${s.name}`} onClick={() => startEdit(s)}><Icon n="edit" s={18} /></button>}</span>
                    </div>
                  ))}
                </div>
                {isOwner && <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button className="btn ghost sm" onClick={() => startAdd(c.id)}>+ بند فرعي</button>
                  <button className="btn sec sm" onClick={() => startEdit(c)}>تعديل {c.name}</button>
                </div>}
              </div>
            )}
          </div>
        );
      })}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.cat ? 'تعديل البند' : edit?.parent ? `بند فرعي تحت ${d.categories.find((x) => x.id === edit.parent)?.name}` : 'بند رئيسي جديد'}>
        <div className="card">
          <label className="fld">اسم البند<input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
        </div>
        <button className="btn" style={{ width: '100%' }} onClick={save}>حفظ</button>
        {edit?.cat && <button className="btn danger" style={{ width: '100%', marginTop: 10 }} onClick={() => remove(edit.cat!)}>مسح البند</button>}
      </Sheet>
    </div>
  );
}
