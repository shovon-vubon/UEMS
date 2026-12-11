import { expect, it } from "vitest";
import JSZip from "jszip";
import { renderDocument } from "../scripts/documents.mjs";

const report = {
  title: "Fictional review",
  organization: "Demo team",
  revision: 2,
  date: "2026-12-11",
  fields: [{ key: "items", label: "Items" }],
  answers: { items: [["=1+1", "A & B"]] },
  remarks: "Approved",
};

it.each([
  ["docx", "word/document.xml"],
  ["xlsx", "xl/worksheets/sheet1.xml"],
  ["pptx", "ppt/slides/slide1.xml"],
])("writes record content to the %s package", async (format, part) => {
  const archive = await JSZip.loadAsync(
    await renderDocument({ ...report, format }),
  );
  const xml = await archive.file(part).async("string");
  for (const value of [
    "Fictional review",
    "Revision 2",
    "Items",
    "=1+1",
    "A &amp; B",
    "Approved",
  ])
    expect(xml).toContain(value);
  if (format === "xlsx") expect(xml).not.toContain("<f>");
});

it("finishes the PDF stream", async () => {
  const pdf = await renderDocument({ ...report, format: "pdf" });
  expect(pdf.toString("ascii", 0, 5)).toBe("%PDF-");
  expect(pdf.toString("ascii", -10)).toContain("%%EOF");
});
