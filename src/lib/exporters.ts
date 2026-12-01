// Real file exports for the mockup (spec §6.L L03): Excel (SpreadsheetML 2003, opens in Excel with
// 2 sheets: raw data + summary, numbers kept numeric) and PDF via the browser print dialog (A4 + PAA logo).

export interface ReportTable {
  columns: { key: string; label: string; numeric?: boolean }[];
  rows: Record<string, string | number>[];
  summary: [string, string | number][];
}

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function cell(v: string | number | undefined) {
  if (typeof v === 'number' && Number.isFinite(v)) return `<Cell><Data ss:Type="Number">${v}</Data></Cell>`;
  return `<Cell><Data ss:Type="String">${esc(String(v ?? ''))}</Data></Cell>`;
}

export function buildExcelXml(title: string, period: string, t: ReportTable, meta: { by: string; at: string }) {
  const header = `<Row ss:StyleID="h">${t.columns.map((c) => cell(c.label)).join('')}</Row>`;
  const body = t.rows.map((r) => `<Row>${t.columns.map((c) => cell(r[c.key])).join('')}</Row>`).join('');
  const sum = [
    `<Row ss:StyleID="t">${cell(`PAA Farm — ${title}`)}</Row>`,
    `<Row>${cell('Kỳ')}${cell(period)}</Row>`,
    `<Row>${cell('Người xuất')}${cell(meta.by)}</Row>`,
    `<Row>${cell('Thời gian xuất')}${cell(meta.at)}</Row>`,
    '<Row/>',
    ...t.summary.map(([k, v]) => `<Row>${cell(k)}${cell(v)}</Row>`),
  ].join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#DCFCE7" ss:Pattern="Solid"/></Style><Style ss:ID="t"><Font ss:Bold="1" ss:Size="14"/></Style></Styles>
<Worksheet ss:Name="Tổng hợp"><Table>${sum}</Table></Worksheet>
<Worksheet ss:Name="Dữ liệu"><Table>${header}${body}</Table></Worksheet>
</Workbook>`;
}

export function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function slug(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

/** Share via the phone's share sheet when available (Zalo / WhatsApp / email). */
export async function shareFile(filename: string, content: string, mime: string, title: string) {
  try {
    const file = new File([content], filename, { type: mime });
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], title });
      return true;
    }
  } catch {
    /* user cancelled or unsupported */
  }
  return false;
}
