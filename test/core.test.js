import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseChecklistIds, mergeChecklists, formCells, fileName, ageSexCell, TEMPLATE_FILE } from "../src/core.js";
import { fillForm, loadTemplate } from "../src/excel.js";

const data = JSON.parse(readFileSync(new URL("../data/species.json", import.meta.url), "utf8"));
const TEMPLATE = readFileSync(new URL(`../template/${TEMPLATE_FILE}`, import.meta.url));
const code = (name) => Object.keys(data.codes).find((c) => data.codes[c][1] === 0 && data.species[data.codes[c][0]].n === name);
const list = (subId, obsDt, obs, extra = {}) => ({ subId, obsDt, durationHrs: 1, subnational1Code: "IS-1", numSpecies: obs.length, obs, ...extra });

test("checklist IDs from links, in order, without duplicates", () => {
  assert.deepEqual(parseChecklistIds("https://ebird.org/checklist/S123456789 S2222222\nS123456789 foo"), ["S123456789", "S2222222"]);
  assert.deepEqual(parseChecklistIds("no ids"), []);
});

test("counts for the same species add up over checklists; times span them", () => {
  const r = mergeChecklists([
    list("S1000001", "2026-01-03 10:00", [{ speciesCode: code("Æðarfugl"), howManyStr: "40" }]),
    list("S1000002", "2026-01-03 11:30", [{ speciesCode: code("Æðarfugl"), howManyStr: "10" }, { speciesCode: code("Hrafn"), howManyStr: "2" }]),
  ], data);
  assert.deepEqual(r.onForm.map((x) => [x.name, x.total]), [["Æðarfugl", 50], ["Hrafn", 2]]);
  assert.equal(r.date, "2026-01-03");
  assert.equal(r.start, "10:00");
  assert.equal(r.end, "12:30");
  assert.deepEqual(r.errors, []);
});

test("checklists from different days can't be combined", () => {
  const r = mergeChecklists([list("S1000001", "2026-01-03 10:00", []), list("S1000002", "2026-01-04 10:00", [])], data);
  assert.equal(r.errors.length, 1);
});

test("X: no count, flagged; a number elsewhere is kept and flagged as partial", () => {
  const r = mergeChecklists([
    list("S1000001", "2026-01-03 10:00", [{ speciesCode: code("Stokkönd"), howManyStr: "X" }, { speciesCode: code("Hrafn"), howManyStr: "X" }]),
    list("S1000002", "2026-01-03 11:00", [{ speciesCode: code("Stokkönd"), howManyStr: "7" }]),
  ], data);
  const byName = Object.fromEntries(r.onForm.map((x) => [x.name, x]));
  assert.equal(byName["Stokkönd"].total, 7);
  assert.equal(byName["Hrafn"].total, null);
  assert.equal(r.warnings.length, 2);
});

test("species hidden by eBird and incomplete lists give warnings", () => {
  const r = mergeChecklists([list("S1000001", "2026-01-03 10:00", [], { numSpecies: 1, allObsReported: false })], data);
  assert.equal(r.warnings.length, 2);
});

test("age/sex codes", () => {
  assert.deepEqual(ageSexCell("adult|m"), { s: "m", a: "ad" });
  assert.deepEqual(ageSexCell("immature|f"), { s: "f", a: "juv" });
  assert.equal(ageSexCell("unknown|unknown"), null);
});

test("cells: header, species rows, other species, shaded sex/age cells go to the notes", () => {
  const eider = code("Æðarfugl"), raven = code("Hrafn");
  const other = Object.keys(data.codes).find((c) => data.codes[c][1] === 0 && !data.species[data.codes[c][0]].f);
  const r = mergeChecklists([list("S1000001", "2026-01-03 10:00", [
    { speciesCode: eider, howManyStr: "21", obsAux: [{ fieldName: "age_sex", auxCode: "adult|m", value: "12" }, { fieldName: "age_sex", auxCode: "adult|f", value: "9" }] },
    { speciesCode: raven, howManyStr: "3", obsAux: [{ fieldName: "age_sex", auxCode: "adult|m", value: "1" }] },
    { speciesCode: other, howManyStr: "1" },
  ])], data);
  const eiderRow = 29 + data.species[data.codes[eider][0]].f;
  const ravenRow = 29 + data.species[data.codes[raven][0]].f;
  const c = formCells(r, { area: "123", name: "Prófun" }, new Set([`D${ravenRow}`]));
  assert.equal(c.G2, "123");
  assert.deepEqual(c.G3, { date: "2026-01-03" });
  assert.equal(c.G4, "10:00-11:00");
  assert.equal(c[`B${eiderRow}`], 21);
  assert.equal(c[`C${eiderRow}`], 9);
  assert.equal(c[`D${eiderRow}`], 12);
  assert.equal(c[`D${ravenRow}`], undefined);
  assert.match(c[`G${ravenRow}`], /1 karlf\./);
  assert.equal(c.A93, data.species[data.codes[other][0]].n);
  assert.equal(c.B93, 1);
  assert.match(c.A107, /S1000001/);
  assert.equal(fileName({ area: "123" }, r), "vetrarfuglatalning-2026-svaedi-123-2026-01-03.xlsx");
});

test("every species on the form matches the template row's label", async () => {
  const ws = (await loadTemplate(TEMPLATE)).worksheets[0];
  for (const s of Object.values(data.species).filter((s) => s.f)) {
    assert.equal(String(ws.getCell(`A${29 + s.f}`).value).trim(), s.n);
  }
});

test("the filled file opens and keeps the form's formulas", async () => {
  const r = mergeChecklists([list("S1000001", "2026-01-03 10:00", [{ speciesCode: code("Hrafn"), howManyStr: "4" }])], data);
  const buf = await fillForm(TEMPLATE, (shaded) => formCells(r, { area: "7" }, shaded));
  const ws = (await loadTemplate(buf)).worksheets[0];
  assert.equal(ws.getCell("B91").value, 4);
  assert.equal(ws.getCell("G2").value, "7");
  assert.equal(ws.getCell("G3").value.toISOString().slice(0, 10), "2026-01-03");
  assert.deepEqual(ws.getCell("B101").value.formula, "SUM(B30:B100)");
});

test("the template is this season's form", async () => {
  const { SEASON } = await import("../src/core.js");
  const ws = (await loadTemplate(TEMPLATE)).worksheets[0];
  assert.equal(String(ws.getCell("E1").value).trim(), `FUGLATALNING ${SEASON}`);
});
