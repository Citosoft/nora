import { deflateSync } from "node:zlib";

function ascii85(data: Buffer): string {
  let out = "";
  for (let index = 0; index < data.length; index += 4) {
    const chunk = Buffer.alloc(4);
    data.copy(chunk, 0, index, Math.min(index + 4, data.length));
    const size = Math.min(4, data.length - index);
    let value = chunk.readUInt32BE(0);
    if (value === 0 && size === 4) { out += "z"; continue; }
    const digits: string[] = [];
    for (let digit = 0; digit < 5; digit += 1) { digits.unshift(String.fromCharCode((value % 85) + 33)); value = Math.floor(value / 85); }
    out += digits.slice(0, size + 1).join("");
  }
  return `${out}~>`;
}

/** A one-page PDF whose page text sits in an ASCII85 + Flate encoded content stream, as ReportLab and similar tools write it. */
export function encodedTextPdf(lines: readonly string[]): Buffer {
  const content = `BT /F1 12 Tf 72 720 Td 14 TL ${lines.map((line) => `(${line.replace(/[()\\]/g, "\\$&")}) Tj T*`).join(" ")} ET`;
  const stream = ascii85(deflateSync(Buffer.from(content, "latin1")));
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} /Filter [/ASCII85Decode /FlateDecode] >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(body, "latin1")); body += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(body, "latin1");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}
