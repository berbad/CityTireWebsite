function safe(value) {
  const text = String(value ?? '');
  return /^\s*[=+\-@]/.test(text) ? "'" + text : text;
}
export function csv(rows) {
  return (
    '\uFEFF' +
    rows.map((row) => row.map((v) => '"' + safe(v).replaceAll('"', '""') + '"').join(',')).join('\r\n')
  );
}
const xml = (text) =>
  String(text ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
export async function workbook(rows) {
  const { zipSync, strToU8 } = await import('fflate');
  const ns = 'http://schemas.openxmlformats.org/',
    base = ns + 'spreadsheetml/2006/main',
    office = ns + 'officeDocument/2006/relationships';
  const rel = (type, target) =>
    strToU8(
      '<Relationships xmlns="' +
        ns +
        'package/2006/relationships"><Relationship Id="rId1" Type="' +
        office +
        '/' +
        type +
        '" Target="' +
        target +
        '"/></Relationships>',
    );
  const cells = rows
    .map(
      (row, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        row
          .map((v) =>
            typeof v === 'number' && Number.isFinite(v)
              ? '<c><v>' + v + '</v></c>'
              : '<c t="inlineStr"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>',
          )
          .join('') +
        '</row>',
    )
    .join('');
  return zipSync({
    '[Content_Types].xml': strToU8(
      '<Types xmlns="' +
        ns +
        'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    '_rels/.rels': rel('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml': strToU8(
      '<workbook xmlns="' +
        base +
        '" xmlns:r="' +
        office +
        '"><sheets><sheet name="City Tire" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': rel('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml': strToU8(
      '<worksheet xmlns="' +
        base +
        '"><cols><col min="1" max="1" width="34" customWidth="1"/><col min="2" max="6" width="21" customWidth="1"/></cols><sheetData>' +
        cells +
        '</sheetData></worksheet>',
    ),
  });
}
export async function download(data, extension) {
  const rows = [
    ['City Tire · Recorded receipts', data.period],
    ['Chicago time', 'Count', 'Amount (USD)'],
    ['Total', data.count, data.totalCents / 100],
    ['Average', '', data.averageCents === null ? '' : data.averageCents / 100],
    ['Tires listed', data.tires],
    ['Returning phone numbers', data.returning],
    [],
    ['Period', 'Receipts', 'Amount (USD)'],
    ...data.periods.map((v) => [v.label, v.count, v.totalCents / 100]),
    [],
    ['Service', 'Units', 'Amount (USD)'],
    ...data.services.map((v) => [v.label, v.quantity, v.totalCents / 100]),
    [],
    ['Tire size', 'On receipts'],
    ...data.sizes.map((v) => [v.label, v.quantity]),
    [],
    ['Requested size', 'Requested units'],
    ...data.requests.map((v) => [v.label, v.quantity]),
  ];
  const file = new Blob([extension === 'csv' ? csv(rows) : await workbook(rows)], {
    type:
      extension === 'csv'
        ? 'text/csv;charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'city-tire-' + data.period + '.' + extension;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
