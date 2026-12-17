import { useEffect, useState } from 'react';
import { bioEnabled, checkPin, unlockBio } from '../lib/lock';
import { Icon } from '../components/ui';

export default function Lock({ onUnlock }: { onUnlock(): void }) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { if (bioEnabled()) unlockBio().then((ok) => ok && onUnlock()); }, [onUnlock]);
  async function go() { if (await checkPin(pin)) onUnlock(); else { setErr('الرقم السري غلط'); setPin(''); } }
  return (
    <div className="app" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', gap: 16 }}>
      <Icon n="lock" s={40} />
      <h1 style={{ margin: 0, fontSize: 22 }}>حساباتي</h1>
      <label className="fld" style={{ width: 240, flex: 'none' }}>الرقم السري
        <input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} autoFocus style={{ textAlign: 'center', fontSize: 24, letterSpacing: 6 }} />
      </label>
      {err && <span className="neg small">{err}</span>}
      <button className="btn" style={{ width: 240 }} onClick={go}>فتح</button>
      {bioEnabled() && <button className="btn sec" style={{ width: 240 }} onClick={() => unlockBio().then((ok) => ok && onUnlock())}>فتح بالبصمة</button>}
    </div>
  );
}
