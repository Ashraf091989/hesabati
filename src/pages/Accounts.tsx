import { Link } from 'react-router-dom';
import { useData } from '../lib/data';
import { accountBalance, partyBalance, projectBalance } from '../lib/calc';
import { Header, Money, Empty } from '../components/ui';

export default function Accounts() {
  const { d, isOwner, me } = useData();
  const canAssets = isOwner || me?.can_view_assets;
  const accs = d.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort);
  const parties = d.parties.filter((p) => !p.archived);
  return (
    <div className="app">
      <Header title="الحسابات وكشوف الحساب" right={isOwner && <Link to="/settings/accounts" className="btn sm sec">إدارة الحسابات</Link>} />
      <div className="card">
        <h2>حساباتي (بنوك وكاش وفيزا)</h2>
        {accs.map((a) => <Link key={a.id} to={`/statement/account/${a.id}`} className="list-item"><span>{a.name}</span><Money v={accountBalance(a, d.transactions)} cur={a.currency} /></Link>)}
        {!accs.length && <Empty>مفيش حسابات.</Empty>}
      </div>
      {canAssets && (
        <>
          <div className="card">
            <div className="row"><h2>الأشخاص (سلف ومديونيات وعمولات)</h2><Link to="/assets?tab=parties" className="small">إضافة</Link></div>
            <span className="small mute">الموجب = ليك عنده، السالب = عليك له</span>
            {parties.map((p) => <Link key={p.id} to={`/statement/party/${p.id}`} className="list-item"><span>{p.name}</span><Money v={partyBalance(p, d.transactions)} cur={p.currency} sign /></Link>)}
            {!parties.length && <Empty>مفيش أشخاص.</Empty>}
          </div>
          <div className="card">
            <h2>المشاريع</h2>
            {d.projects.filter((p) => !p.archived).map((p) => <Link key={p.id} to={`/statement/project/${p.id}`} className="list-item"><span>{p.name}</span><Money v={projectBalance(p, d.transactions)} cur={p.currency} /></Link>)}
            {!d.projects.length && <Empty>مفيش مشاريع.</Empty>}
          </div>
          <div className="card">
            <h2>الأصول</h2>
            {d.assets.filter((p) => !p.archived).map((p) => <Link key={p.id} to={`/statement/asset/${p.id}`} className="list-item"><span>{p.name}</span><span className="small mute">كشف</span></Link>)}
            {!d.assets.length && <Empty>مفيش أصول.</Empty>}
          </div>
        </>
      )}
    </div>
  );
}
