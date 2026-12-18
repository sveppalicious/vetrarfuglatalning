// Fill the official form (template/eydublad-<year>.xlsx, converted from NÍ's .xls with Excel).
// Only values are written: the form's layout, borders, shading and formulas stay as they are.
import ExcelJS from "exceljs/dist/exceljs.min.js";
import { FORM } from "./core.js";

/** Sex/age cells the form greys out for a species: the counter isn't asked for them. */
export function shadedCells(ws) {
  const out = new Set();
  const lastRow = FORM.firstSpeciesRow + 61;
  for (let r = FORM.firstSpeciesRow; r <= lastRow; r++) {
    for (const col of ["C", "D", "E", "F"]) {
      const fill = ws.getCell(`${col}${r}`).fill;
      if (fill && fill.type === "pattern" && fill.pattern && fill.pattern !== "none") out.add(`${col}${r}`);
    }
  }
  return out;
}

export async function loadTemplate(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  return wb;
}

/** Write the cells into a fresh copy of the template and return the .xlsx bytes. */
export async function fillForm(templateBuffer, cellsFor) {
  const wb = await loadTemplate(templateBuffer);
  const ws = wb.worksheets[0];
  const cells = cellsFor(shadedCells(ws));
  for (const [addr, v] of Object.entries(cells)) {
    const cell = ws.getCell(addr);
    if (v && typeof v === "object" && v.date) {
      const [y, m, d] = v.date.split("-").map(Number);
      cell.value = new Date(Date.UTC(y, m - 1, d));
    } else {
      cell.value = v;
    }
  }
  // Excel recalculates "Samtals fuglar" and "Fjöldi tegunda" when the file is opened.
  wb.calcProperties = { ...(wb.calcProperties ?? {}), fullCalcOnLoad: true };
  return wb.xlsx.writeBuffer();
}
