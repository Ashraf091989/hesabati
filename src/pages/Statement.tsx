import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useData } from '../lib/data';
import { accountMoves, assetMoves, fmtDate, partyMoves, projectMoves, statement, type Move } from '../lib/calc';
import { CUR_LABEL, TX_LABEL, type Currency } from '../lib/types';
import { Header, Money, Empty } from '../components/ui';
import ExportBar from '../components/ExportBar';

export default function Statement() {
  const { kind, id } = useParams();
  const { d } = useData();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const info = useMemo(() => {
    let name = '', cur: Currency = 'EGP', opening = 0, moves: Move[] = [], label = 'رصيد افتتاحي', note = '';
    if (kind === 'account') { const a = d.accounts.find((x) => x.id === id); if (a) { name = a.name; cur = a.currency; opening = a.opening_balance; moves = accountMoves(a, d.transactions); } }
    if (kind === 'party') { const a = d.parties.find((x) => x.id === id); if (a) { name = a.name; cur = a.currency; opening = a.opening_balance; moves = partyMoves(a, d.transactions); note = 'الموجب = ليك عنده، السالب = عليك له'; } }
    if (kind === 'project') { const a = d.projects.find((x) => x.id === id); if (a) { name = a.name; cur = a.currency; opening = a.opening_balance; moves = projectMoves(a, d.transactions); note = 'الرصيد = صافي اللي حطيته في المشروع (المدفوع ناقص اللي رجعلك)'; } }
    if (kind === 'asset') { const a = d.assets.find((x) => x.id === id); if (a) { name = a.name; cur = a.currency; opening = a.initial_cost; moves = assetMoves(a, d.transactions); label = 'التكلفة الأولية'; note = 'الرصيد = إجمالي تكلفة الأصل'; } }
    return { name, cur, opening, moves, label, note };
  }, [kind, id, d]);
  const rows = statement(info.opening, info.moves, from || undefined, to || undefined, info.label);
  const last = rows[rows.length - 1];
  const report = () => ({
    title: `كشف حساب ${info.name}`, subtitle: `${from ? 'من ' + fmtDate(from) : ''} ${to ? 'إلى ' + fmtDate(to) : ''} · بالـ${CUR_LABEL[info.cur]}`,
    sections: [{ headers: ['التاريخ', 'النوع', 'البيان', 'المبلغ', 'الرصيد'], rows: rows.map((r) => [fmtDate(r.date), r.tx ? TX_LABEL[r.tx.type] : '', r.description, r.tx ? r.delta : '', r.balance]), foot: ['', '', 'الرصيد الحالي', '', last?.balance ?? 0] }],
  });
  return (
    <div className="app">
      <Header title={`كشف حساب ${info.name}`} back />
      <div className="grid2" style={{ marginBottom: 12 }}>
        <label className="fld">من<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="fld">إلى<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <div className="row small mute" style={{ marginBottom: 8 }}><span>{info.note}</span><span>بالـ{CUR_LABEL[info.cur]}</span></div>
      {rows.length <= 1 && <Empty>مفيش حركات في الفترة دي.</Empty>}
      <div className="tbox">
        <table className="t">
          <thead><tr><th scope="col">التاريخ</th><th scope="col">البيان</th><th scope="col" className="n">المبلغ</th><th scope="col" className="n">الرصيد</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="num" style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.date)}</td>
                <td>{r.tx ? <Link to={`/tx/${r.tx.id}`} style={{ color: 'var(--ink)' }}>{r.description || TX_LABEL[r.tx.type]}</Link> : r.description}
                  {r.tx?.notes ? <div className="small mute">{r.tx.notes}</div> : null}</td>
                <td className="n">{r.tx ? <Money v={r.delta} sign /> : ''}</td>
                <td className="n"><Money v={r.balance} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td></td><td>الرصيد الحالي</td><td></td><td className="n num">{(last?.balance ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</td></tr></tfoot>
        </table>
      </div>
      <ExportBar report={report} />
    </div>
  );
}
