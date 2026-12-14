/**
 * Writes confirmed values into the real BHSF Form 1-A PDF (its own fillable fields, not an overlay).
 * The result stays editable, so a person can still fix anything before they print, sign and submit.
 * Paper-only fields (SSN, document numbers) are never written, whatever is passed in.
 */
import { readFile } from "node:fs/promises";
import { PDFDocument, PDFTextField, PDFRadioGroup, PDFCheckBox } from "pdf-lib";
import { FIELDS, FIELD_BY_ID, type Values } from "./fields.js";
import { valuesForPdf } from "./extract.js";

export const FORM_PDF = new URL("../../assets/BHSF-Form-1-A-rev-2026-03-01.pdf", import.meta.url);
/** PDF page index (1-based) where printed page 1 starts, for viewers: open with #page=3. */
export const FIRST_FILLED_PDF_PAGE = 3;

let cached: Uint8Array | null = null;
async function template(): Promise<Uint8Array> {
  cached ??= new Uint8Array(await readFile(FORM_PDF));
  return cached;
}

export type FillReport = { written: string[]; problems: { id: string; problem: string }[] };

export async function fillPdf(values: Values, opts: { pdf?: Uint8Array } = {}): Promise<{ bytes: Uint8Array; report: FillReport }> {
  const doc = await PDFDocument.load(opts.pdf ?? (await template()));
  const form = doc.getForm();
  const report: FillReport = { written: [], problems: [] };
  const safe = valuesForPdf(values);

  for (const [id, value] of Object.entries(safe)) {
    const f = FIELD_BY_ID.get(id);
    if (!f || f.paperOnly || value === null) continue;
    try {
      if (f.kind === "multi") {
        const list = Array.isArray(value) ? value : [value];
        for (const opt of list) {
          const box = f.boxes?.[opt];
          if (!box) { report.problems.push({ id, problem: `No box for "${opt}"` }); continue; }
          (form.getField(box) as PDFCheckBox).check();
        }
        if (list.length) report.written.push(id);
        continue;
      }
      if (!f.pdf) continue; // app-only questions (e.g. "mail at a different address?") have no box
      const field = form.getField(f.pdf);
      const text = Array.isArray(value) ? value.join(", ") : value;
      if (field instanceof PDFRadioGroup) {
        const want = f.kind === "yesno" ? (text === "yes" ? "Yes" : "No") : text;
        const opt = field.getOptions().find((o) => o.toLowerCase() === want.toLowerCase());
        if (!opt) { report.problems.push({ id, problem: `"${want}" is not an option` }); continue; }
        field.select(opt);
      } else if (field instanceof PDFTextField) {
        const max = field.getMaxLength();
        field.setText(max !== undefined ? text.slice(0, max) : text);
      } else if (field instanceof PDFCheckBox) {
        if (text === "yes") field.check(); else field.uncheck();
      }
      report.written.push(id);
    } catch (err) {
      report.problems.push({ id, problem: err instanceof Error ? err.message : String(err) });
    }
  }

  // Keep it editable for the rep; ask viewers to redraw fields so every reader shows the values.
  form.updateFieldAppearances();
  const bytes = await doc.save({ updateFieldAppearances: false });
  return { bytes, report };
}

/** For tests: read back what's in the PDF for our fields. */
export async function readBack(bytes: Uint8Array): Promise<Record<string, string | string[] | boolean | undefined>> {
  const form = (await PDFDocument.load(bytes)).getForm();
  const out: Record<string, string | string[] | boolean | undefined> = {};
  for (const f of FIELDS) {
    if (f.kind === "multi") {
      out[f.id] = Object.entries(f.boxes ?? {}).filter(([, name]) => (form.getField(name) as PDFCheckBox).isChecked()).map(([o]) => o);
    } else if (f.pdf) {
      const field = form.getField(f.pdf);
      out[f.id] = field instanceof PDFRadioGroup ? field.getSelected() : field instanceof PDFTextField ? field.getText() : undefined;
    }
  }
  return out;
}

/** SSN box stays empty: tests check it. */
export const SSN_PDF_FIELD = "4 Social Security number SSN";
