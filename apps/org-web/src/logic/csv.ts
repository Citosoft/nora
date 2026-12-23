type CsvValue = string | number | null;

/** Quotes where needed. Text a spreadsheet would run as a formula gets a leading apostrophe, as names and titles are typed by members. */
function cell(value: CsvValue): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function csvText(rows: readonly (readonly CsvValue[])[]): string {
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
