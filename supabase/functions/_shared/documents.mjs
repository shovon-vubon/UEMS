import { Buffer } from "node:buffer";
import { Document, Packer, Paragraph } from "docx";
import JSZip from "jszip";
import PDFDocument from "pdfkit";
import pptxgen from "pptxgenjs";
import { result } from "./delivery.mjs";

function reportRows(job) {
  const rows = [
    [job.title],
    [job.organization],
    [job.date, "Revision " + job.revision],
  ];
  for (const field of job.fields) {
    const answer = job.answers[field.key];
    rows.push([field.label]);
    if (Array.isArray(answer)) rows.push(...answer);
    else rows.push([String(answer ?? "")]);
  }
  if (job.remarks) rows.push(["Remarks"], [job.remarks]);
  return rows;
}

async function spreadsheet(rows) {
  const zip = new JSZip();
  const doc =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006";
  const sheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  const relationship = (type, target) =>
    `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${doc}/${type}" Target="${target}"/></Relationships>`;
  zip.file(
    "[Content_Types].xml",
    `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}worksheet+xml"/></Types>`,
  );
  zip.file("_rels/.rels", relationship("officeDocument", "xl/workbook.xml"));
  zip.file(
    "xl/workbook.xml",
    `<workbook xmlns="${sheet}" xmlns:r="${doc}"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    relationship("worksheet", "worksheets/sheet1.xml"),
  );
  const content = rows.map((cells, i) => {
    const values = cells.map((cell, j) => {
      const value = cell
        .replace(/_x([0-9a-f]{4})_/gi, "_x005F_x$1_")
        .replace(
          /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,
          (c) => "_x" + c.charCodeAt(0).toString(16).padStart(4, "0") + "_",
        )
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
      return `<c r="${String.fromCharCode(65 + j)}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${value}</t></is></c>`;
    });
    return `<row r="${i + 1}">${values.join("")}</row>`;
  });
  zip.file(
    "xl/worksheets/sheet1.xml",
    `<worksheet xmlns="${sheet}"><sheetData>${content.join("")}</sheetData></worksheet>`,
  );
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

export async function renderDocument(job) {
  const rows = reportRows(job);
  if (job.format === "xlsx") return spreadsheet(rows);
  const lines = rows.map((row) => row.join("   |   "));
  if (job.format === "docx") {
    return Packer.toBuffer(
      new Document({
        sections: [{ children: lines.map((line) => new Paragraph(line)) }],
      }),
    );
  }
  if (job.format === "pdf") {
    const pdf = new PDFDocument();
    const chunks = [];
    const done = new Promise((resolve, reject) => {
      pdf
        .on("data", (chunk) => chunks.push(chunk))
        .on("error", reject)
        .on("end", () => resolve(Buffer.concat(chunks)));
    });
    for (const line of lines) pdf.text(line).moveDown(0.4);
    pdf.end();
    return done;
  }
  if (job.format === "pptx") {
    const deck = new pptxgen();
    deck.layout = "LAYOUT_WIDE";
    const wrapped = lines.flatMap((line) =>
      line.split(/\r?\n/).flatMap((part) => part.match(/.{1,70}/gsu) || [""]),
    );
    for (let i = 0; i < wrapped.length; i += 13) {
      deck
        .addSlide()
        .addText(wrapped.slice(i, i + 13).join("\n"), {
          x: 0.6,
          y: 0.5,
          w: 12.1,
          h: 6.5,
          fontSize: 20,
          valign: "top",
          fit: "shrink",
        });
    }
    return deck.write({ outputType: "nodebuffer", compression: true });
  }
  throw Error("Unknown document format");
}

export async function processDocument(db) {
  const job = await result(db.rpc("claim_document"));
  if (!job) return false;
  let encoded = null;
  try {
    const file = await renderDocument(job);
    if (file.length <= 4194304) encoded = file.toString("base64");
  } catch {
    // Only the generic failure state is persisted for private documents.
  }
  await result(
    db.rpc("finish_document", { item: job.id, token: job.lease, encoded }),
  );
  return true;
}
