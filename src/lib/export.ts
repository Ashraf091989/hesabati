import * as XLSX from 'xlsx';

export interface Report { title: string; subtitle?: string; sections: { heading?: string; headers: string[]; rows: (string | number)[][]; foot?: (string | number)[] }[] }

const esc = (s: unknown) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
const cell = (v: string | number) => (typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : v);
function html(r: Report) {
  const secs = r.sections.map((s) => `
    ${s.heading ? `<h2>${esc(s.heading)}</h2>` : ''}
    <table><thead><tr>${s.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${s.rows.map((row) => `<tr>${row.map((v) => `<td class="${typeof v === 'number' ? 'n' : ''}">${esc(cell(v))}</td>`).join('')}</tr>`).join('')}</tbody>
    ${s.foot ? `<tfoot><tr>${s.foot.map((v) => `<td class="${typeof v === 'number' ? 'n' : ''}">${esc(cell(v))}</td>`).join('')}</tr></tfoot>` : ''}</table>`).join('');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(r.title)}</title>
  <style>body{font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;direction:rtl;color:#16201B;margin:24px}
  h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 6px}.sub{color:#5B655F;font-size:12px;margin-bottom:12px}
  table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:10px}th{background:#EEF0EC;text-align:right}
  th,td{border:1px solid #DDE2DC;padding:6px 8px}td.n{text-align:left;direction:ltr}tfoot td{font-weight:bold;background:#F4F5F2}</style></head>
  <body><h1>${esc(r.title)}</h1><div class="sub">${esc(r.subtitle || '')} · ${new Date().toLocaleDateString('ar-EG')}</div>${secs}</body></html>`;
}
function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, '-');

export function toExcel(r: Report) {
  const wb = XLSX.utils.book_new();
  r.sections.forEach((s, i) => {
    const aoa = [s.headers, ...s.rows, ...(s.foot ? [s.foot] : [])];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = s.headers.map((_, j) => ({ wch: Math.max(10, ...aoa.map((row) => String(row[j] ?? '').length + 2)) }));
    XLSX.utils.book_append_sheet(wb, ws, safe((s.heading || r.title)).slice(0, 28) + (r.sections.length > 1 ? ` ${i + 1}` : ''));
  });
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.writeFile(wb, safe(r.title) + '.xlsx');
}
export function toWord(r: Report) {
  const h = html(r).replace('<html ', '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" ');
  download(new Blob(['\ufeff' + h], { type: 'application/msword' }), safe(r.title) + '.doc');
}
/** بيفتح نافذة الطباعة، واختار منها "حفظ كـ PDF" */
export function toPdf(r: Report) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px';
  document.body.appendChild(f);
  const doc = f.contentWindow!.document;
  doc.open(); doc.write(html(r)); doc.close();
  setTimeout(() => { f.contentWindow!.focus(); f.contentWindow!.print(); setTimeout(() => f.remove(), 2000); }, 400);
}
export function downloadJson(obj: unknown, name: string) {
  download(new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' }), name);
}
export function workbookFromTables(tables: Record<string, object[]>, name: string) {
  const wb = XLSX.utils.book_new();
  for (const [t, rows] of Object.entries(tables)) {
    XLSX.utils.book_append_sheet(wb, rows.length ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet([['فاضي']]), t.slice(0, 30));
  }
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.writeFile(wb, name);
}
