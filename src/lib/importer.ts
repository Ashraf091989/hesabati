import * as XLSX from 'xlsx';
import type { Account, Asset, Category, Currency, Party, Project, Tx } from './types';

type Cell = string | number | Date | null | undefined;
export interface ImportResult {
  accounts: Account[]; parties: Party[]; projects: Project[]; assets: Asset[]; transactions: Tx[];
  log: string[];
}
const uid = () => crypto.randomUUID();
const isNum = (v: Cell): v is number => typeof v === 'number' && isFinite(v);
const iso = (v: Cell): string | null => {
  if (v instanceof Date && !isNaN(v.getTime())) {
    const d = new Date(v.getTime() - v.getTimezoneOffset() * 60000 + 12 * 3600000);
    return d.toISOString().slice(0, 10);
  }
  return null;
};
const s = (v: Cell) => (v === null || v === undefined ? '' : String(v).trim());

const RULES: [RegExp, string][] = [
  [/مصاريف بنكية|مصاريف تجديد البطاقة|رسوم/, 'رسوم بنكية'],
  [/شحن|اتصالات|We|STC|موبايل|نت/i, 'نت وموبايل'],
  [/زكاة|تطهير/, 'زكاة'],
  [/تبرع|صدق|غزة/, 'صدقات وتبرعات'],
  [/رخصة|مرور|مخالف/, 'رخص ومخالفات'],
  [/إقامة|الإقامة|اقامة/, 'رسوم حكومية وإقامات'],
  [/ايجار|إيجار/, 'إيجار'],
  [/لبس|ملابس/, 'ملابس'],
  [/مدرس|باص المدرسة|كورس/, 'مدارس'],
  [/كهرب|مياه|غاز/, 'كهربا ومياه وغاز'],
  [/مشتريات|سوبر/, 'سوبرماركت'],
];
const INCOME_RULES: [RegExp, string][] = [[/راتب/, 'راتب'], [/عمول|أتعاب|اتعاب|فاتورة/, 'أتعاب وعمولات'], [/عائد/, 'عائد استثمار']];

export function parseWorkbook(buf: ArrayBuffer, cats: Category[]): ImportResult {
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const log: string[] = [];
  const res: ImportResult = { accounts: [], parties: [], projects: [], assets: [], transactions: [], log };
  const catByName = (n: string) => cats.find((c) => c.name === n)?.id || null;
  const guess = (desc: string, income: boolean) => {
    for (const [re, n] of income ? INCOME_RULES : RULES) if (re.test(desc)) return catByName(n);
    return null;
  };
  const rowsOf = (name: string): Cell[][] => {
    const ws = wb.Sheets[name];
    return ws ? (XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }) as Cell[][]) : [];
  };
  type Raw = { acc: Account; date: string; desc: string; notes: string; amount: number; rate: number; egp: number };
  const raws: Raw[] = [];

  // حسابات البنوك في شيت مصر: عنوان القسم، بعده صف العناوين (التاريخ، البيان...)
  const eg = rowsOf('مصر');
  const BANK = /بنك|البنك/;
  for (let i = 0; i < eg.length; i++) {
    const title = s(eg[i]?.[0]);
    const hdr = s(eg[i + 1]?.[0]) === 'التاريخ';
    if (!title || !BANK.test(title) || !(hdr || /الرصيد الافتتاحي/.test(s(eg[i + 1]?.[1])))) continue;
    const cur: Currency = /دولار/.test(title) ? 'USD' : 'EGP';
    const acc: Account = { id: uid(), name: title.replace('جنية', 'جنيه'), kind: 'bank', currency: cur, opening_balance: 0, opening_date: null, visible_to_members: false, archived: false, sort: res.accounts.length };
    res.accounts.push(acc);
    let prevBal: number | null = null, lastDate = '2026-01-01', n = 0;
    for (let j = i + (hdr ? 2 : 1); j < eg.length; j++) {
      const r = eg[j] || [];
      if (s(r[0]) && !iso(r[0]) && !isNum(r[0]) && s(r[1]) === '') break;
      if (BANK.test(s(r[0]))) break;
      if (!r.some((c) => c !== null && c !== '')) break;
      const D = r[3], E = r[4], F = r[5], G = r[6];
      if (!isNum(G) && !isNum(D)) { if (s(r[0]) && !iso(r[0])) break; continue; }
      const dt = iso(r[0]); if (dt) lastDate = dt;
      if (/الرصيد الافتتاحي/.test(s(r[1]))) { acc.opening_balance = isNum(D) ? D : 0; acc.opening_date = lastDate; prevBal = isNum(G) ? G : null; continue; }
      if (!isNum(D) || Math.abs(D) < 0.001) { if (isNum(G)) prevBal = G; continue; }
      const egp = isNum(F) ? F : D * (isNum(E) ? E : 1);
      if (isNum(G) && prevBal !== null && Math.abs(prevBal + egp - G) > Math.max(1, Math.abs(G) * 0.0001)) { log.push(`تم تجاهل صف في ${acc.name}: ${s(r[1])}`); continue; }
      raws.push({ acc, date: lastDate, desc: s(r[1]), notes: s(r[2]), amount: D, rate: cur === 'EGP' ? 1 : (isNum(E) ? E : 1), egp });
      prevBal = isNum(G) ? G : prevBal; n++;
    }
    log.push(`${acc.name}: ${n} حركة`);
  }

  // شيت السعودية: حساب بالريال، الحركات اللي بتغير الرصيد بس
  const sa = rowsOf('السعودية');
  if (sa.length) {
    const acc: Account = { id: uid(), name: 'السعودية (ريال)', kind: 'cash', currency: 'SAR', opening_balance: 0, opening_date: '2026-01-01', visible_to_members: false, archived: false, sort: res.accounts.length };
    res.accounts.push(acc);
    let prev: number | null = null, lastDate = '2026-01-01', n = 0;
    for (let j = 1; j < sa.length; j++) {
      const r = sa[j] || [];
      const D = r[3], E = r[4], G = r[6];
      const dt = iso(r[0]); if (dt) lastDate = dt;
      if (!isNum(G)) continue;
      if (prev === null) { acc.opening_balance = G; prev = G; continue; }
      if (isNum(D) && Math.abs(D) > 0.001 && Math.abs(prev + D - G) < 0.05) {
        raws.push({ acc, date: lastDate, desc: s(r[1]), notes: s(r[2]), amount: D, rate: isNum(E) ? E : 14.3, egp: D * (isNum(E) ? E : 14.3) });
        n++; prev = G;
      }
    }
    log.push(`${acc.name}: ${n} حركة`);
  }

  // مطابقة التحويلات بين الحسابات (نفس اليوم تقريباً ونفس القيمة بالجنيه)
  const used = new Set<Raw>();
  const dayDiff = (a: string, b: string) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 86400000;
  for (const out of raws) {
    if (out.amount >= 0 || used.has(out)) continue;
    const inn = raws.find((x) => !used.has(x) && x !== out && x.acc !== out.acc && x.amount > 0 && dayDiff(x.date, out.date) <= 3 && Math.abs(x.egp + out.egp) <= Math.max(5, Math.abs(out.egp) * 0.01));
    if (!inn) continue;
    used.add(out); used.add(inn);
    const foreign = out.acc.currency !== 'EGP' ? out : inn.acc.currency !== 'EGP' ? inn : null;
    res.transactions.push(tx({ date: out.date, type: 'transfer', amount: -out.amount, currency: out.acc.currency, rate: foreign ? foreign.rate : 1, amount2: inn.amount, from_account_id: out.acc.id, to_account_id: inn.acc.id, description: out.desc || inn.desc, notes: out.notes || null }));
  }

  // السلف في شيت مصر
  const si = eg.findIndex((r) => s(r?.[0]) === 'السلف');
  if (si >= 0) {
    for (let j = si + 1; j < eg.length; j++) {
      const r = eg[j] || [];
      if (!r.some((c) => c !== null && c !== '')) break;
      const name = s(r[1]);
      if (!name || isNum(r[1]) || name === 'تطهير' || /^الزكاة/.test(name)) continue;
      const amount = r[3];
      if (!isNum(amount) || Math.abs(amount) < 0.01) continue;
      const note = isNum(r[2]) ? '' : s(r[2]);
      res.parties.push({ id: uid(), name, currency: 'EGP', opening_balance: Math.round(amount * 100) / 100, notes: note || null, archived: false });
    }
  }
  // حساب الشخص في شيت خارجي (أول جدول)
  const ex = rowsOf('خارجي');
  if (s(ex[0]?.[0]).startsWith('حساب')) {
    let bal: number | null = null;
    for (let j = 2; j < ex.length; j++) { const r = ex[j] || []; if (!r.some((c) => c !== null)) break; if (isNum(r[5])) bal = r[5]; }
    if (bal !== null) res.parties.push({ id: uid(), name: s(ex[0][0]).replace(/^حساب\s*/, ''), currency: 'SAR', opening_balance: -bal, notes: 'من شيت خارجي (عمولات)', archived: false });
  }

  // الأصول طويلة الأجل
  const ai = eg.findIndex((r) => s(r?.[0]) === 'الأصول طويلة الاجل');
  if (ai >= 0) {
    const map = new Map<string, Asset>();
    for (let j = ai + 1; j < eg.length; j++) {
      const r = eg[j] || [];
      if (!r.some((c) => c !== null && c !== '')) break;
      const b = s(r[1]), c = s(r[2]);
      if (!b || !isNum(r[3])) continue;
      const isPay = /^(قسط|القسط|سهم|تحويل|ارجاع|مقدم)/.test(b);
      const name = isPay && c && !isNum(r[2]) ? c : b;
      let a = map.get(name);
      if (!a) { a = { id: uid(), name, currency: 'EGP', initial_cost: 0, market_value: null, market_value_date: null, acquired_date: iso(r[0]), project_id: null, notes: !isPay && c && !isNum(r[2]) ? c : null, archived: false }; map.set(name, a); }
      a.initial_cost += r[3] as number;
    }
    res.assets = [...map.values()].map((a) => ({ ...a, initial_cost: Math.round(a.initial_cost * 100) / 100, archived: Math.abs(a.initial_cost) < 1 }));
  }
  const STOP = new Set(['تحويل', 'لسداد', 'سداد', 'باقي', 'دفعة', 'مقدمة', 'قسط', 'الى', 'إلى', 'من', 'في', 'فى', 'للجنية', 'للجنيه']);
  const words = (x: string) => x.replace(/[()]/g, ' ').split(/\s+/).filter((w) => w.length >= 2 && !STOP.has(w));
  function matchAsset(desc: string): Asset | null {
    if (!/قسط|دفعة|مقدم/.test(desc)) return null;
    const dw = new Set(words(desc));
    let best: Asset | null = null, score = 0;
    for (const a of res.assets) {
      if (a.archived) continue;
      const aw = words(a.name);
      const latin = aw.filter((w) => /[A-Za-z]\d/.test(w) && dw.has(w)).length;
      const common = aw.filter((w) => dw.has(w)).length;
      const sc = latin * 3 + common;
      if (sc > score) { score = sc; best = a; }
    }
    return score >= 3 ? best : null;
  }

  let inc = 0, exp = 0, pay = 0;
  for (const r of raws) {
    if (used.has(r)) continue;
    const income = r.amount > 0;
    const asset = !income ? matchAsset(r.desc) : null;
    if (asset) {
      asset.initial_cost -= Math.abs(r.egp);
      res.transactions.push(tx({ date: r.date, type: 'payment', amount: Math.abs(r.amount), currency: r.acc.currency, rate: r.rate, amount2: Math.abs(r.egp), from_account_id: r.acc.id, asset_id: asset.id, description: r.desc || null, notes: r.notes || null }));
      pay++; continue;
    }
    income ? inc++ : exp++;
    res.transactions.push(tx({ date: r.date, type: income ? 'income' : 'expense', amount: Math.abs(r.amount), currency: r.acc.currency, rate: r.rate, from_account_id: income ? null : r.acc.id, to_account_id: income ? r.acc.id : null, category_id: guess(r.desc, income), description: r.desc || null, notes: r.notes || null }));
  }
  log.push(`تحويلات بين الحسابات: ${used.size / 2}، دخل: ${inc}، مصروف: ${exp}، سداد على الأصول: ${pay}`);
  res.assets.forEach((a) => { a.initial_cost = Math.round(a.initial_cost * 100) / 100; });

  // شيتات المشاريع مع شريك: عناوينها (التاريخ، البيان، الحساب، انا، ...)، واسم الشيت هو اسم الشريك
  for (const sheet of wb.SheetNames) {
    const sr = rowsOf(sheet);
    if (s(sr[0]?.[1]) !== 'البيان' || s(sr[0]?.[3]) !== 'انا') continue;
    let mine = 0;
    for (let j = 1; j < sr.length; j++) { const r = sr[j] || []; if (!s(r[1])) break; if (isNum(r[3])) mine += r[3]; }
    let partner = res.parties.find((p) => p.name === sheet);
    if (!partner) { partner = { id: uid(), name: sheet, currency: 'EGP', opening_balance: 0, notes: 'شريك مشروع', archived: false }; res.parties.push(partner); }
    res.projects.push({ id: uid(), name: `مشروع مع ${sheet}`, currency: 'EGP', my_share_pct: 50, partner_id: partner.id, opening_balance: Math.round(mine * 100) / 100, notes: 'رأس المال والمصاريف من الشيت', archived: false });
  }
  log.push(`أشخاص: ${res.parties.length}، أصول: ${res.assets.length}، مشاريع: ${res.projects.length}`);
  return res;
}

function tx(p: Partial<Tx>): Tx {
  return { id: uid(), date: '2026-01-01', type: 'expense', amount: 0, currency: 'EGP', rate: 1, amount2: null, from_account_id: null, to_account_id: null, category_id: null, party_id: null, project_id: null, asset_id: null, installment_id: null, description: null, notes: null, created_by: null, created_at: new Date().toISOString(), ...p } as Tx;
}
