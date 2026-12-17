import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../lib/data';
import { accountBalance, assetCost, convert, fmt, fmtDate, monthKey, monthLabel, netWorth, partyBalance, projectBalance, projectMoves, today, txIn } from '../lib/calc';
import { CUR_LABEL, type Currency } from '../lib/types';
import type { Report } from '../lib/export';
import { Header, Seg, Empty } from '../components/ui';
import ExportBar from '../components/ExportBar';

type Kind = 'exp' | 'flow' | 'worth' | 'inst' | 'proj';
const KINDS: [Kind, string][] = [['exp', 'المصاريف حسب البند والشهر'], ['flow', 'الدخل والمصروف كل شهر'], ['worth', 'صافي الثروة'], ['inst', 'الأقساط والسيولة المطلوبة'], ['proj', 'ملخص المشاريع']];

export default function Reports() {
  const { d, rates, ratesDate, setManualRates, refreshRates, isOwner, me } = useData();
  const [kind, setKind] = useState<Kind>('exp');
  const [cur, setCur] = useState<Currency>('EGP');
  const y = today().slice(0, 4);
  const [from, setFrom] = useState(`${y}-01-01`);
  const [to, setTo] = useState(today());
  const [who, setWho] = useState('all');
  const [market, setMarket] = useState(false);
  const [editRates, setEditRates] = useState(false);
  const [sar, setSar] = useState(String(rates.SAR.toFixed(2)));
  const [usd, setUsd] = useState(String(rates.USD.toFixed(2)));
  const canAssets = isOwner || me?.can_view_assets;
  const kinds = KINDS.filter(([k]) => canAssets || k === 'exp' || k === 'flow');

  const inRange = (dt: string) => dt >= from && dt <= to;
  const txs = d.transactions.filter((t) => inRange(t.date) && (who === 'all' || t.created_by === who));
  const months = useMemo(() => { const s = new Set(txs.map((t) => monthKey(t.date))); return [...s].sort(); }, [txs]);

  const report: Report = useMemo(() => {
    const sub = `من ${fmtDate(from)} إلى ${fmtDate(to)} · بالـ${CUR_LABEL[cur]}`;
    if (kind === 'exp') {
      const exp = txs.filter((t) => t.type === 'expense');
      const mains = d.categories.filter((c) => !c.parent_id && c.kind === 'expense').sort((a, b) => a.sort - b.sort);
      const rows: (string | number)[][] = [];
      const val = (ids: (string | null)[], m: string) => exp.filter((t) => ids.includes(t.category_id) && monthKey(t.date) === m).reduce((s, t) => s + txIn(t, cur, rates), 0);
      for (const c of mains) {
        const subs = d.categories.filter((x) => x.parent_id === c.id);
        const ids = [c.id, ...subs.map((x) => x.id)];
        const vals = months.map((m) => val(ids, m)); const tot = vals.reduce((a, b) => a + b, 0);
        if (!tot) continue;
        rows.push([c.name, ...vals.map((v) => Math.round(v)), Math.round(tot)]);
        for (const sc of [{ id: c.id, name: '(على الرئيسي مباشرة)' }, ...subs]) {
          const sv = months.map((m) => val([sc.id], m)); const st = sv.reduce((a, b) => a + b, 0);
          if (st && subs.length) rows.push(['   ' + sc.name, ...sv.map((v) => Math.round(v)), Math.round(st)]);
        }
      }
      const none = months.map((m) => exp.filter((t) => (!t.category_id || !d.categories.some((c) => c.id === t.category_id)) && monthKey(t.date) === m).reduce((s, t) => s + txIn(t, cur, rates), 0));
      if (none.some((v) => v)) rows.push(['بدون بند', ...none.map((v) => Math.round(v)), Math.round(none.reduce((a, b) => a + b, 0))]);
      const totals = months.map((m) => exp.filter((t) => monthKey(t.date) === m).reduce((s, t) => s + txIn(t, cur, rates), 0));
      return { title: 'تقرير المصاريف حسب البند', subtitle: sub, sections: [{ headers: ['البند', ...months.map(monthLabel), 'الإجمالي'], rows, foot: ['الإجمالي', ...totals.map((v) => Math.round(v)), Math.round(totals.reduce((a, b) => a + b, 0))] }] };
    }
    if (kind === 'flow') {
      const rows = months.map((m) => {
        const inc = txs.filter((t) => t.type === 'income' && monthKey(t.date) === m).reduce((s, t) => s + txIn(t, cur, rates), 0);
        const exp = txs.filter((t) => t.type === 'expense' && monthKey(t.date) === m).reduce((s, t) => s + txIn(t, cur, rates), 0);
        return [monthLabel(m), Math.round(inc), Math.round(exp), Math.round(inc - exp)];
      });
      const sum = (i: number) => rows.reduce((s, r) => s + (r[i] as number), 0);
      return { title: 'الدخل والمصروف الشهري', subtitle: sub, sections: [{ headers: ['الشهر', 'الدخل', 'المصروف', 'الفرق'], rows, foot: ['الإجمالي', sum(1), sum(2), sum(3)] }] };
    }
    if (kind === 'worth') {
      const c = (v: number, from: Currency) => Math.round(convert(v, from, cur, rates));
      const nw = netWorth(d, rates, market);
      return {
        title: 'صافي الثروة', subtitle: `${market ? 'بالقيمة السوقية' : 'بالتكلفة'} · بالـ${CUR_LABEL[cur]} · سعر الريال ${rates.SAR.toFixed(2)} والدولار ${rates.USD.toFixed(2)} جنيه`,
        sections: [
          { heading: 'الحسابات', headers: ['الحساب', 'الرصيد بعملته', 'العملة', `بالـ${CUR_LABEL[cur]}`], rows: d.accounts.filter((a) => !a.archived).map((a) => { const b = accountBalance(a, d.transactions); return [a.name, Math.round(b), CUR_LABEL[a.currency], c(b, a.currency)]; }) },
          { heading: 'الأصول', headers: ['الأصل', 'التكلفة', 'القيمة السوقية', `بالـ${CUR_LABEL[cur]}`], rows: d.assets.filter((a) => !a.archived).map((a) => { const cost = assetCost(a, d.transactions); return [a.name, Math.round(cost), a.market_value ? Math.round(a.market_value) : '', c(market && a.market_value ? a.market_value : cost, a.currency)]; }) },
          { heading: 'المشاريع', headers: ['المشروع', 'صافي المستثمر', `بالـ${CUR_LABEL[cur]}`], rows: d.projects.filter((p) => !p.archived).map((p) => { const b = projectBalance(p, d.transactions); return [p.name, Math.round(b), c(b, p.currency)]; }) },
          { heading: 'الأشخاص (موجب ليا، سالب عليا)', headers: ['الاسم', 'الرصيد بعملته', `بالـ${CUR_LABEL[cur]}`], rows: d.parties.filter((p) => Math.abs(partyBalance(p, d.transactions)) > 0.01).map((p) => { const b = partyBalance(p, d.transactions); return [p.name, Math.round(b), c(b, p.currency)]; }) },
          { heading: 'الملخص', headers: ['البند', `بالـ${CUR_LABEL[cur]}`], rows: [['النقدية والبنوك', c(nw.cash, 'EGP')], ['الأصول', c(nw.assets, 'EGP')], ['المشاريع', c(nw.projects, 'EGP')], ['ليا عند الناس', c(nw.dues, 'EGP')], ['عليا للناس', -c(nw.owe, 'EGP')]], foot: ['صافي الثروة', c(nw.total, 'EGP')] },
        ],
      };
    }
    if (kind === 'inst') {
      const list = d.installments.filter((i) => !i.paid).sort((a, b) => a.due_date.localeCompare(b.due_date));
      const rows = list.map((i) => [fmtDate(i.due_date), i.title || d.assets.find((a) => a.id === i.asset_id)?.name || 'قسط', Math.round(i.amount), CUR_LABEL[i.currency], Math.round(convert(i.amount, i.currency, cur, rates))]);
      const tot = list.reduce((s, i) => s + convert(i.amount, i.currency, cur, rates), 0);
      return { title: 'الأقساط القادمة', subtitle: `بالـ${CUR_LABEL[cur]}`, sections: [{ headers: ['الميعاد', 'القسط', 'المبلغ', 'العملة', `بالـ${CUR_LABEL[cur]}`], rows, foot: ['', 'الإجمالي', '', '', Math.round(tot)] }] };
    }
    const rows = d.projects.map((p) => {
      const m = projectMoves(p, d.transactions);
      const paid = m.filter((x) => x.delta > 0).reduce((s, x) => s + x.delta, 0) + (p.opening_balance || 0);
      const back = -m.filter((x) => x.delta < 0).reduce((s, x) => s + x.delta, 0);
      return [p.name, `${p.my_share_pct}%`, Math.round(paid), Math.round(back), Math.round(paid - back), CUR_LABEL[p.currency]];
    });
    return { title: 'ملخص المشاريع', subtitle: 'كل مشروع بعملته', sections: [{ headers: ['المشروع', 'نصيبي', 'اللي دفعته', 'اللي رجعلي', 'صافي المستثمر', 'العملة'], rows }] };
  }, [kind, txs, months, d, cur, rates, market, from, to]);

  const users = d.profiles;
  return (
    <div className="app">
      <Header title="التقارير" right={<Link to="/settings" className="btn sm sec">الإعدادات</Link>} />
      <div className="card">
        <label className="fld">نوع التقرير<select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {(kind === 'exp' || kind === 'flow') && (
          <>
            <div className="grid2"><label className="fld">من<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label className="fld">إلى<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>
            {users.length > 1 && <label className="fld">سجلها<select value={who} onChange={(e) => setWho(e.target.value)}><option value="all">الكل</option>{users.map((u) => <option key={u.id} value={u.id}>{u.display_name || 'مستخدم'}</option>)}</select></label>}
          </>
        )}
        {kind === 'worth' && <Seg value={market ? 'm' : 'c'} options={[['c', 'بالتكلفة'], ['m', 'بالقيمة السوقية']]} onChange={(v) => setMarket(v === 'm')} />}
        <Seg value={cur} options={[['EGP', 'بالجنيه'], ['SAR', 'بالريال']]} onChange={(v) => setCur(v as Currency)} />
        <div className="small mute">سعر الصرف للتقارير{ratesDate ? ` (${fmtDate(ratesDate)})` : ''}: الريال <span className="num">{rates.SAR.toFixed(2)}</span> والدولار <span className="num">{rates.USD.toFixed(2)}</span> جنيه.
          {' '}<button className="btn sm sec" style={{ minHeight: 32 }} onClick={() => setEditRates(!editRates)}>تعديل</button></div>
        {editRates && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <label className="fld">الريال<input className="num" inputMode="decimal" value={sar} onChange={(e) => setSar(e.target.value)} /></label>
            <label className="fld">الدولار<input className="num" inputMode="decimal" value={usd} onChange={(e) => setUsd(e.target.value)} /></label>
            <button className="btn sm" onClick={() => { setManualRates({ EGP: 1, SAR: Number(sar) || rates.SAR, USD: Number(usd) || rates.USD }); setEditRates(false); }}>حفظ</button>
            <button className="btn sm sec" onClick={() => { refreshRates(); setEditRates(false); }}>تحديث تلقائي</button>
          </div>
        )}
      </div>
      <ExportBar report={() => report} />
      {report.sections.map((s, i) => (
        <div key={i}>
          {s.heading && <h2 style={{ fontSize: 15, margin: '6px 0 8px' }}>{s.heading}</h2>}
          {!s.rows.length ? <Empty>مفيش بيانات.</Empty> : (
            <div className="tbox">
              <table className="t">
                <thead><tr>{s.headers.map((h, j) => <th key={j} scope="col" className={j ? 'n' : ''}>{h}</th>)}</tr></thead>
                <tbody>{s.rows.map((r, j) => <tr key={j}>{r.map((v, k) => <td key={k} className={typeof v === 'number' ? 'n num' : ''} style={k === 0 ? { whiteSpace: 'pre' } : undefined}>{typeof v === 'number' ? fmt(v) : v}</td>)}</tr>)}</tbody>
                {s.foot && <tfoot><tr>{s.foot.map((v, k) => <td key={k} className={typeof v === 'number' ? 'n num' : ''}>{typeof v === 'number' ? fmt(v) : v}</td>)}</tr></tfoot>}
              </table>
            </div>
          )}
        </div>
      ))}
      <p className="small mute">كشف حساب أي حساب أو شخص أو مشروع تلاقيه في <Link to="/accounts">الحسابات</Link>. PDF بيفتح نافذة الطباعة: اختار منها "حفظ كـ PDF".</p>
    </div>
  );
}
