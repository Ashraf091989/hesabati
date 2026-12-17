import { Link } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { useData } from '../lib/data';
import { accountBalance, convert, daysUntil, fmt, fmtDate, monthKey, monthLabel, netWorth, today, txIn } from '../lib/calc';
import { CUR_SHORT, type Currency } from '../lib/types';
import { Icon, Money, Seg } from '../components/ui';

export default function Home() {
  const { d, rates, me, isOwner, store } = useData();
  const [cur, setCur] = useState<Currency>((localStorage.getItem('hesabati.cur') as Currency) || 'EGP');
  const pick = (c: Currency) => { setCur(c); localStorage.setItem('hesabati.cur', c); };
  const nw = useMemo(() => netWorth(d, rates), [d, rates]);
  const conv = (egp: number) => convert(egp, 'EGP', cur, rates);
  const month = monthKey(today());
  const cats = useMemo(() => {
    const top = (id: string | null) => { let c = d.categories.find((x) => x.id === id); while (c?.parent_id) c = d.categories.find((x) => x.id === c!.parent_id); return c; };
    const m = new Map<string, number>();
    let total = 0;
    for (const t of d.transactions) {
      if (t.type !== 'expense' || monthKey(t.date) !== month) continue;
      const v = txIn(t, cur, rates); total += v;
      const name = top(t.category_id)?.name || 'بدون بند';
      m.set(name, (m.get(name) || 0) + v);
    }
    return { total, list: [...m.entries()].sort((a, b) => b[1] - a[1]) };
  }, [d, cur, rates, month]);
  const soon = d.installments.filter((i) => !i.paid && daysUntil(i.due_date) <= 15).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const canAssets = isOwner || me?.can_view_assets;
  const max = cats.list[0]?.[1] || 1;
  const recent = [...d.transactions].sort((a, b) => (b.date + (b.created_at || '')).localeCompare(a.date + (a.created_at || ''))).slice(0, 6);

  return (
    <div className="app">
      <div className="hdr">
        <div style={{ flex: 1 }}><div className="small mute">{me?.display_name ? `أهلاً ${me.display_name}` : 'أهلاً'}</div><h1>حساباتي</h1></div>
        <div style={{ width: 130 }}><Seg value={cur} options={[['EGP', 'جنيه'], ['SAR', 'ريال']]} onChange={pick} /></div>
        <Link to="/settings" className="icon" aria-label="الإعدادات"><Icon n="gear" /></Link>
      </div>
      {store.mode === 'local' && <div className="card warn small">التطبيق شغال دلوقتي على الجهاز ده بس (وضع تجربة). اربطه بقاعدة البيانات من الإعدادات عشان يتزامن مع باقي أجهزتك.</div>}

      {canAssets && (
        <div className="card dark">
          <span className="small mute">صافي الثروة (بالتكلفة)</span>
          <div><Money v={conv(nw.total)} cls="" /> <span className="mute small">{CUR_SHORT[cur]}</span></div>
          <div className="grid3 small">
            <div><div className="mute">النقدية والبنوك</div><Money v={conv(nw.cash)} /></div>
            <div><div className="mute">الأصول والمشاريع</div><Money v={conv(nw.assets + nw.projects)} /></div>
            <div><div className="mute">ليا - عليا</div><Money v={conv(nw.dues - nw.owe)} /></div>
          </div>
        </div>
      )}

      {canAssets && soon.length > 0 && (
        <div className="card warn">
          <div className="row"><h2>أقساط خلال 15 يوم</h2><Link to="/assets?tab=inst" className="small">الكل</Link></div>
          {soon.map((i) => {
            const n = daysUntil(i.due_date);
            const a = d.assets.find((x) => x.id === i.asset_id);
            return (
              <div className="row" key={i.id}>
                <span>{i.title || a?.name || 'قسط'}</span>
                <span style={{ display: 'flex', gap: 10 }}><Money v={i.amount} cur={i.currency} />
                  <span style={{ color: 'var(--amber)' }}>{n < 0 ? `متأخر ${-n} يوم` : n === 0 ? 'النهارده' : `بعد ${n} يوم`}</span></span>
              </div>
            );
          })}
        </div>
      )}

      <div className="card">
        <div className="row"><h2>مصاريف {monthLabel(month)}</h2><Money v={cats.total} cur={cur} cls="" /></div>
        {cats.list.length === 0 && <span className="mute small">مفيش مصاريف متسجلة الشهر ده.</span>}
        {cats.list.map(([n, v]) => (
          <div key={n} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div className="row small"><span>{n}</span><span className="num">{fmt(v)}</span></div>
            <div className="bar"><div style={{ width: `${Math.round((v / max) * 100)}%` }} /></div>
          </div>
        ))}
        <div className="row small"><Link to="/categories">إدارة البنود</Link><Link to="/reports">تقرير المصاريف</Link></div>
      </div>

      <div className="card">
        <div className="row"><h2>الحسابات</h2><Link to="/accounts" className="small">كشف حساب</Link></div>
        {d.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort).map((a) => (
          <Link key={a.id} to={`/statement/account/${a.id}`} className="row" style={{ color: 'var(--ink)' }}>
            <span>{a.name}</span><Money v={accountBalance(a, d.transactions)} cur={a.currency} />
          </Link>
        ))}
        {d.accounts.length === 0 && <span className="mute small">ابدأ بإضافة حساباتك (بنوك، كاش، فيزا) من الإعدادات.</span>}
      </div>

      <div className="card">
        <div className="row"><h2>آخر الحركات</h2><Link to="/txs" className="small">كل الحركات</Link></div>
        {recent.map((t) => (
          <Link key={t.id} to={`/tx/${t.id}`} className="row" style={{ color: 'var(--ink)' }}>
            <span style={{ display: 'flex', flexDirection: 'column' }}><span>{t.description || '—'}</span><span className="small mute">{fmtDate(t.date)}</span></span>
            <Money v={t.type === 'income' || t.type === 'collection' ? t.amount : -t.amount} cur={t.currency} sign />
          </Link>
        ))}
        {recent.length === 0 && <span className="mute small">لسه مفيش حركات.</span>}
      </div>
    </div>
  );
}
