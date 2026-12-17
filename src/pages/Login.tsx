import { useState } from 'react';
import { supabase, setCloudConfig } from '../lib/store';
import { toast } from '../components/ui';

export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const sb = supabase()!;
  async function go() {
    setBusy(true);
    const { error } = mode === 'in'
      ? await sb.auth.signInWithPassword({ email: email.trim(), password: pass })
      : await sb.auth.signUp({ email: email.trim(), password: pass, options: { emailRedirectTo: location.origin + location.pathname, data: { display_name: name.trim() || undefined } } });
    setBusy(false);
    if (error) return toast(error.message.includes('Invalid login') ? 'الإيميل أو كلمة السر غلط' : error.message);
    if (mode === 'up') toast('اتعمل الحساب. لو وصلك إيميل تأكيد، أكده وبعدين سجل دخول.');
  }
  return (
    <div className="app" style={{ maxWidth: 420, paddingTop: 60 }}>
      <h1 style={{ fontSize: 26, margin: '0 0 6px' }}>حساباتي</h1>
      <p className="mute" style={{ marginTop: 0 }}>{mode === 'in' ? 'سجل دخول' : 'حساب جديد (أول حساب بيبقى المالك، وأي حساب بعده مستخدم إضافي)'}</p>
      <div className="card">
        {mode === 'up' && <label className="fld">الاسم<input value={name} onChange={(e) => setName(e.target.value)} /></label>}
        <label className="fld">الإيميل<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" /></label>
        <label className="fld">كلمة السر<input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pass} onChange={(e) => setPass(e.target.value)} dir="ltr" /></label>
      </div>
      <button className="btn" style={{ width: '100%' }} disabled={busy} onClick={go}>{mode === 'in' ? 'دخول' : 'إنشاء الحساب'}</button>
      <button className="btn sec" style={{ width: '100%', marginTop: 10 }} onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'معنديش حساب' : 'عندي حساب'}</button>
      <button className="btn sec sm" style={{ width: '100%', marginTop: 24 }} onClick={() => { if (confirm('تفصل التطبيق عن قاعدة البيانات وترجع لوضع التجربة على الجهاز؟')) { setCloudConfig(null); location.reload(); } }}>فصل قاعدة البيانات</button>
    </div>
  );
}
