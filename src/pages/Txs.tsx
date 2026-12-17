import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../lib/data';
import { fmtDate } from '../lib/calc';
import { TX_LABEL, type TxType } from '../lib/types';
import { Header, Money, Empty } from '../components/ui';

export default function Txs() {
  const { d } = useData();
  const [q, setQ] = useState('');
  const [type, setType] = useState<'' | TxType>('');
  const [month, setMonth] = useState('');
  const [n, setN] = useState(100);
  const name = (id: string | null, t: 'accounts' | 'categories' | 'parties' | 'projects' | 'assets') => (id ? (d[t] as { id: string; name: string }[]).find((x) => x.id === id)?.name || '' : '');
  const list = d.transactions
    .filter((t) => (!type || t.type === type) && (!month || t.date.startsWith(month)))
    .filter((t) => !q || [t.description, t.notes, name(t.category_id, 'categories'), name(t.party_id, 'parties'), name(t.project_id, 'projects'), String(t.amount)].join(' ').includes(q))
    .sort((a, b) => (b.date + (b.created_at || '')).localeCompare(a.date + (a.created_at || '')));
  return (
    <div className="app">
      <Header title="كل الحركات" back />
      <div className="card">
        <label className="fld">بحث<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="وصف، بند، شخص، مبلغ" /></label>
        <div className="grid2">
          <label className="fld">النوع<select value={type} onChange={(e) => setType(e.target.value as TxType)}><option value="">الكل</option>{Object.entries(TX_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="fld">الشهر<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></label>
        </div>
      </div>
      <div className="card">
        {list.slice(0, n).map((t) => (
          <Link key={t.id} to={`/tx/${t.id}`} className="list-item">
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span>{t.description || TX_LABEL[t.type]}</span>
              <span className="small mute">{fmtDate(t.date)} · {TX_LABEL[t.type]}{t.category_id ? ' · ' + name(t.category_id, 'categories') : ''}{t.from_account_id ? ' · من ' + name(t.from_account_id, 'accounts') : ''}{t.to_account_id ? ' · إلى ' + name(t.to_account_id, 'accounts') : ''}{t.party_id ? ' · ' + name(t.party_id, 'parties') : ''}</span>
            </span>
            <Money v={t.type === 'income' || t.type === 'collection' ? t.amount : -t.amount} cur={t.currency} sign />
          </Link>
        ))}
        {!list.length && <Empty>مفيش حركات.</Empty>}
        {list.length > n && <button className="btn sec" onClick={() => setN(n + 200)}>عرض المزيد ({list.length - n})</button>}
      </div>
    </div>
  );
}
