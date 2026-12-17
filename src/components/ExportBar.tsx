import { toExcel, toPdf, toWord, type Report } from '../lib/export';
export default function ExportBar({ report }: { report: () => Report }) {
  return (
    <div className="grid3 noprint" style={{ marginBottom: 12 }}>
      <button className="btn sec sm" onClick={() => toExcel(report())}>Excel</button>
      <button className="btn sec sm" onClick={() => toPdf(report())}>PDF</button>
      <button className="btn sec sm" onClick={() => toWord(report())}>Word</button>
    </div>
  );
}
