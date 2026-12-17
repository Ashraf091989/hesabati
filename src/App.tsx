import { useCallback, useEffect, useState } from 'react';
import { HashRouter, Route, Routes, Navigate } from 'react-router-dom';
import { DataProvider, useData } from './lib/data';
import { lockEnabled } from './lib/lock';
import { Nav, Toaster } from './components/ui';
import Home from './pages/Home';
import AddTx from './pages/AddTx';
import Categories from './pages/Categories';
import Accounts from './pages/Accounts';
import Statement from './pages/Statement';
import Assets from './pages/Assets';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import AccountsManage from './pages/AccountsManage';
import Txs from './pages/Txs';
import Login from './pages/Login';
import Lock from './pages/Lock';

function Shell() {
  const { store, session, loading, error, isOwner, me } = useData();
  if (store.mode === 'cloud' && !session && !loading) return <Login />;
  if (loading) return <div className="app"><div className="empty">جاري التحميل...</div></div>;
  if (error) return <div className="app"><div className="card warn">حصلت مشكلة في تحميل البيانات: {error}<button className="btn sec" onClick={() => location.reload()}>إعادة المحاولة</button></div></div>;
  const assets = isOwner || me?.can_view_assets;
  const reports = isOwner || me?.can_view_reports;
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/add" element={<AddTx />} />
        <Route path="/tx/:id" element={<AddTx />} />
        <Route path="/categories" element={<Categories />} />
        <Route path="/accounts" element={<Accounts />} />
        <Route path="/statement/:kind/:id" element={<Statement />} />
        <Route path="/txs" element={<Txs />} />
        <Route path="/settings" element={<Settings />} />
        {isOwner && <Route path="/settings/accounts" element={<AccountsManage />} />}
        {assets && <Route path="/assets" element={<Assets />} />}
        {reports && <Route path="/reports" element={<Reports />} />}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
      <Nav />
    </>
  );
}

export default function App() {
  const [locked, setLocked] = useState(lockEnabled());
  const unlock = useCallback(() => setLocked(false), []);
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (lockEnabled() && hiddenAt && Date.now() - hiddenAt > 2 * 60 * 1000) setLocked(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  if (locked) return <Lock onUnlock={unlock} />;
  return (
    <DataProvider>
      <HashRouter><Shell /></HashRouter>
      <Toaster />
    </DataProvider>
  );
}
