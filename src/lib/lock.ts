const K = 'hesabati.lock';
interface LockCfg { pinHash?: string; credId?: string }
export const lockCfg = (): LockCfg => { try { return JSON.parse(localStorage.getItem(K) || '{}'); } catch { return {}; } };
const save = (c: LockCfg) => localStorage.setItem(K, JSON.stringify(c));
export const lockEnabled = () => !!lockCfg().pinHash;
async function hash(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hesabati:' + s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function setPin(pin: string) { save({ ...lockCfg(), pinHash: await hash(pin) }); }
export async function checkPin(pin: string) { return (await hash(pin)) === lockCfg().pinHash; }
export function disableLock() { localStorage.removeItem(K); }
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const bioAvailable = async () => !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false);
export const bioEnabled = () => !!lockCfg().credId;
export async function enableBio() {
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'حساباتي' },
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'hesabati', displayName: 'حساباتي' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000,
  } }) as PublicKeyCredential | null;
  if (!cred) throw new Error('cancelled');
  save({ ...lockCfg(), credId: b64(cred.rawId) });
}
export function disableBio() { const c = lockCfg(); delete c.credId; save(c); }
export async function unlockBio() {
  const id = lockCfg().credId; if (!id) return false;
  try {
    const r = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64(id) }], userVerification: 'required', timeout: 60000 } });
    return !!r;
  } catch { return false; }
}
