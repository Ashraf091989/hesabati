import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../lib/data';
import { exportLocalRaw, getCloudConfig, setCloudConfig, supabase } from '../lib/store';
import { accountBalance, assetCost, partyBalance, projectBalance, today } from '../lib/calc';
import { downloadJson, workbookFromTables } from '../lib/export';
import { replaceAll } from '../lib/backup';
import { parseWorkbook } from '../lib/importer';
import { bioAvailable, bioEnabled, disableBio, disableLock, enableBio, lockEnabled, setPin } from '../lib/lock';
import type { Profile, Tables } from '../lib/types';
import { Header, toast } from '../components/ui';

export default function Settings() {
  const { d, store, isOwner, me, reload, patch, session } = useData();
  const cfg = getCloudConfig();
  const [url, setUrl] = useState(cfg?.url || '');
  const [key, setKey] = useState(cfg?.key || '');
  const [pin, setPinV] = useState('');
  const [lockOn, setLockOn] = useState(lockEnabled());
  const [bio, setBio] = useState(bioEnabled());
  const [canBio, setCanBio] = useState(false);
  const [busy, setBusy] = useState('');
  const fileJson = useRef<HTMLInputElement>(null);
  const fileXls = useRef<HTMLInputElement>(null);
  useEffect(() => { bioAvailable().then(setCanBio); }, []);

  async function connect() {
    if (!/^https:\/\/.+\.supabase\.co\/?$/.test(url.trim()) || key.trim().length < 20) return toast('اتأكد من رابط المشروع والمفتاح');
    setCloudConfig({ url: url.trim().replace(/\/$/, ''), key: key.trim() });
    location.reload();
  }
  async function migrateLocal() {
    const local = exportLocalRaw();
    if (!local.transactions.length && !local.accounts.length) return toast('مفيش بيانات تجربة على الجهاز ده');
    if (!confirm('هتنقل بيانات التجربة اللي على الجهاز ده لقاعدة البيانات، ومكان أي بيانات موجودة هناك. تكمل؟')) return;
    setBusy('migrate');
    try { await replaceAll(store, local, session?.user.id || ''); await reload(); toast('اتنقلت البيانات'); } catch (e) { toast((e as Error).message); }
    setBusy('');
  }
  async function exportBackup() {
    const data = Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'profiles'));
    downloadJson({ app: 'hesabati', version: 1, date: new Date().toISOString(), data }, `نسخة-احتياطية-حساباتي-${today()}.json`);
  }
  async function restore(f: File) {
    try {
      const j = JSON.parse(await f.text());
      if (j.app !== 'hesabati') return toast('الملف ده مش نسخة احتياطية من التطبيق');
      if (!confirm('الاسترجاع هيمسح كل البيانات الحالية ويحط مكانها النسخة دي. متأكد؟')) return;
      setBusy('restore');
      await replaceAll(store, j.data as Tables, store.mode === 'cloud' ? session?.user.id || '' : undefined);
      await reload(); toast('اترجعت النسخة');
    } catch (e) { toast('مشكلة في الملف: ' + (e as Error).message); }
    setBusy('');
  }
  async function importXls(f: File) {
    setBusy('import');
    try {
      const r = parseWorkbook(await f.arrayBuffer(), d.categories);
      const msg = r.log.filter((l) => !l.startsWith('تم تجاهل')).join('\n');
      if (!confirm(`هيتضاف من الملف:\n${msg}\n\nالبيانات دي هتتضاف جنب الموجود. تكمل؟`)) { setBusy(''); return; }
      const uidMe = store.mode === 'cloud' ? session?.user.id : 'local-owner';
      await store.insert('accounts', r.accounts);
      await store.insert('parties', r.parties);
      await store.insert('projects', r.projects);
      await store.insert('assets', r.assets);
      await store.insert('transactions', r.transactions.map((t) => ({ ...t, created_by: uidMe })));
      await reload();
      toast('اتنقلت البيانات من الإكسيل');
    } catch (e) { toast('مشكلة: ' + (e as Error).message); }
    setBusy('');
  }
  async function resetToBalances() {
    if (!confirm('هتمسح كل الحركات، والأرصدة الحالية لكل حساب وشخص ومشروع وأصل هتبقى هي الرصيد الافتتاحي بتاريخ النهارده. اعمل نسخة احتياطية الأول. تكمل؟')) return;
    if (prompt('اكتب كلمة "مسح" للتأكيد') !== 'مسح') return;
    setBusy('reset');
    try {
      const t = d.transactions, dt = today();
      for (const a of d.accounts) await store.update('accounts', a.id, { opening_balance: Math.round(accountBalance(a, t) * 100) / 100, opening_date: dt });
      for (const p of d.parties) await store.update('parties', p.id, { opening_balance: Math.round(partyBalance(p, t) * 100) / 100 });
      for (const p of d.projects) await store.update('projects', p.id, { opening_balance: Math.round(projectBalance(p, t) * 100) / 100 });
      for (const a of d.assets) await store.update('assets', a.id, { initial_cost: Math.round(assetCost(a, t) * 100) / 100 });
      for (const i of d.installments.filter((x) => x.paid_tx_id)) await store.update('installments', i.id, { paid_tx_id: null });
      await store.removeAll('transactions');
      await reload(); toast('اتمسحت الحركات وبقت الأرصدة افتتاحية');
    } catch (e) { toast((e as Error).message); }
    setBusy('');
  }
  async function savePin() {
    if (!/^\d{4,8}$/.test(pin)) return toast('الرقم السري من 4 لـ 8 أرقام');
    await setPin(pin); setLockOn(true); setPinV(''); toast('اتفعل القفل');
  }
  async function toggleBio() {
    if (bio) { disableBio(); setBio(false); return; }
    try { await enableBio(); setBio(true); toast('اتفعلت البصمة'); } catch { toast('البصمة مش متاحة أو اتلغت'); }
  }

  return (
    <div className="app">
      <Header title="الإعدادات" back />
      {isOwner && <div className="card">
        <h2>البيانات الأساسية</h2>
        <Link to="/settings/accounts" className="list-item"><span>الحسابات (بنوك، كاش، فيزا)</span><span className="mute">›</span></Link>
        <Link to="/categories" className="list-item"><span>بنود المصاريف ومصادر الدخل</span><span className="mute">›</span></Link>
        <Link to="/assets?tab=parties" className="list-item"><span>الأشخاص والسلف</span><span className="mute">›</span></Link>
        <Link to="/txs" className="list-item"><span>كل الحركات</span><span className="mute">›</span></Link>
      </div>}

      <div className="card">
        <h2>المزامنة بين الأجهزة</h2>
        {store.mode === 'local' ? (
          <>
            <span className="small mute">التطبيق دلوقتي بيحفظ على الجهاز ده بس. لما تعمل مشروع على Supabase، حط هنا رابط المشروع والمفتاح العام (Project URL و anon public key من Project Settings ثم API).</span>
            <label className="fld">Project URL<input dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" /></label>
            <label className="fld">anon public key<input dir="ltr" value={key} onChange={(e) => setKey(e.target.value)} /></label>
            <button className="btn" onClick={connect}>ربط</button>
          </>
        ) : (
          <>
            <span className="small">متصل بقاعدة البيانات. داخل باسم: <b>{me?.display_name}</b> ({me?.role === 'owner' ? 'المالك' : 'مستخدم إضافي'})</span>
            {isOwner && <button className="btn sec" disabled={!!busy} onClick={migrateLocal}>{busy === 'migrate' ? 'جاري النقل...' : 'نقل بيانات التجربة من الجهاز ده'}</button>}
            <button className="btn sec" onClick={async () => { await supabase()?.auth.signOut(); location.reload(); }}>تسجيل خروج</button>
          </>
        )}
      </div>

      {isOwner && store.mode === 'cloud' && <Users profiles={d.profiles} myId={me?.id} patch={patch} />}

      <div className="card">
        <h2>القفل</h2>
        {lockOn ? (
          <>
            <span className="small">القفل بالرقم السري شغال على الجهاز ده.</span>
            {canBio && <label className="row"><span>الفتح بالبصمة أو الوجه</span><input type="checkbox" checked={bio} onChange={toggleBio} style={{ width: 20, height: 20 }} /></label>}
            <button className="btn sec" onClick={() => { disableLock(); setLockOn(false); setBio(false); }}>إلغاء القفل</button>
          </>
        ) : (
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <label className="fld">رقم سري جديد<input type="password" inputMode="numeric" value={pin} onChange={(e) => setPinV(e.target.value)} /></label>
            <button className="btn" onClick={savePin}>تفعيل</button>
          </div>
        )}
      </div>

      {isOwner && <div className="card">
        <h2>نسخ احتياطي واستيراد</h2>
        <button className="btn sec" onClick={exportBackup}>تنزيل نسخة احتياطية كاملة (للاسترجاع)</button>
        <button className="btn sec" onClick={() => workbookFromTables(Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'profiles')) as Record<string, object[]>, `حساباتي-${today()}.xlsx`)}>تصدير كل البيانات Excel</button>
        <button className="btn sec" disabled={!!busy} onClick={() => fileJson.current?.click()}>{busy === 'restore' ? 'جاري الاسترجاع...' : 'استرجاع نسخة احتياطية'}</button>
        <input ref={fileJson} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
        <button className="btn sec" disabled={!!busy} onClick={() => fileXls.current?.click()}>{busy === 'import' ? 'جاري الاستيراد...' : 'استيراد من ملف حسابات 2026 (إكسيل)'}</button>
        <input ref={fileXls} type="file" accept=".xlsx" hidden onChange={(e) => e.target.files?.[0] && importXls(e.target.files[0])} />
        <span className="small mute">الاستيراد بيتعمل جوه المتصفح بتاعك، والملف مش بيتبعت لأي مكان غير قاعدة بياناتك.</span>
        <button className="btn danger" disabled={!!busy} onClick={resetToBalances}>{busy === 'reset' ? 'جاري...' : 'مسح كل الحركات والبدء بالأرصدة الحالية'}</button>
      </div>}
    </div>
  );
}

function Users({ profiles, myId, patch }: { profiles: Profile[]; myId?: string; patch(t: 'profiles', id: string, p: object): Promise<void> }) {
  const others = profiles.filter((p) => p.id !== myId);
  const PERMS: [keyof Profile, string][] = [['can_add_expense', 'تسجيل مصاريف'], ['can_view_own', 'تشوف المصاريف اللي سجلتها'], ['can_view_all_expenses', 'تشوف كل المصاريف'], ['can_view_reports', 'تشوف التقارير وكل الحركات'], ['can_view_assets', 'تشوف الأصول والمشاريع والأشخاص']];
  return (
    <div className="card">
      <h2>المستخدم الإضافي والصلاحيات</h2>
      <span className="small mute">مراتك تفتح رابط التطبيق، وتختار "معنديش حساب" وتسجل بإيميلها. بعدها هتظهر هنا وتحدد صلاحياتها. ومتنساش تعلم على الحساب اللي هتسجل منه في إدارة الحسابات.</span>
      {others.length === 0 && <span className="small">لسه مفيش مستخدم إضافي.</span>}
      {others.map((u) => (
        <div key={u.id} style={{ borderTop: '1px solid #EEF0EC', paddingTop: 8 }}>
          <b>{u.display_name || 'مستخدم'}</b>
          {PERMS.map(([k, l]) => (
            <label className="row" key={k} style={{ minHeight: 40 }}><span>{l}</span>
              <input type="checkbox" checked={!!u[k]} onChange={(e) => patch('profiles', u.id, { [k]: e.target.checked })} style={{ width: 20, height: 20 }} /></label>
          ))}
        </div>
      ))}
    </div>
  );
}
