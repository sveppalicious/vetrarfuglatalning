// Pure logic: eBird checklists in, the cells of the official Excel form out.
// No browser or network code here, so it runs the same in the page and in tests.
//
// The merging follows the winter count site's eBird import (web/src/lib/ebird.ts):
// counts for the same species are summed over checklists, "X" stays unknown, age/sex cells
// are summed, and checklists from different days can't be combined.

/** eBird hides these in Iceland, so they never come through the API. */
export const SENSITIVE_IS = ["Fálki", "Snæugla", "Eyrugla"];

/** The count this form is for: "FUGLATALNING 2026" (the 2026–27 winter). */
export const SEASON = 2026;
export const TEMPLATE_FILE = `eydublad-${SEASON}.xlsx`;

/** Rows of the 2026 form ("jól2026", the same rows as 2025). Species on the form: row = 29 + position (1–62). */
export const FORM = {
  firstSpeciesRow: 30,
  otherRows: [93, 94, 95, 96, 97, 98, 99, 100], // "Aðrar tegundir"
};

/** Checklist IDs (S123456789) from pasted links or IDs, in order, without duplicates. */
export function parseChecklistIds(text) {
  return [...new Set([...String(text).matchAll(/\bS\d{6,12}\b/g)].map((m) => m[0]))];
}

const pad = (n) => String(n).padStart(2, "0");
function addMinutes(hhmm, minutes) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = Math.min(h * 60 + m + Math.round(minutes), 23 * 60 + 59);
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}

/** "adult|m" -> { s: "m", a: "ad" }; juvenile and immature are both "juv". */
export function ageSexCell(code) {
  const [age = "", sex = ""] = String(code).toLowerCase().split("|");
  const a = age.startsWith("juv") || age.startsWith("imm") ? "juv" : age.startsWith("adult") ? "ad" : "unk";
  const s = sex === "m" || sex.startsWith("male") ? "m" : sex === "f" || sex.startsWith("female") ? "f" : "u";
  return s === "u" && a === "unk" ? null : { s, a };
}

const fmtDate = (iso) => { const [y, m, d] = iso.split("-"); return `${Number(d)}.${Number(m)}.${y}`; };

/**
 * Merge checklists into rows of the form.
 * data = { species: { [id]: { n: name, f?: form position } }, codes: { [ebirdCode]: [id, via, groupName?] } }
 */
export function mergeChecklists(lists, data) {
  const rows = new Map(); // tegund id -> row
  const unmatched = new Set();
  const warnings = [];
  const checklists = [];
  let start = null, end = null;

  for (const c of lists) {
    const [date, rawTime] = String(c.obsDt).split(" ");
    const time = c.obsTimeValid === false || !rawTime ? null : rawTime.slice(0, 5);
    const durationMin = c.durationHrs != null ? Math.round(c.durationHrs * 60) : null;
    const listEnd = time && durationMin != null ? addMinutes(time, durationMin) : null;
    checklists.push({ subId: c.subId, date, time, end: listEnd, durationMin, species: c.obs.length });

    if (c.subnational1Code && !c.subnational1Code.startsWith("IS-")) warnings.push(`${c.subId} er ekki frá Íslandi (${c.subnational1Code}).`);
    if (c.numSpecies != null && c.numSpecies > c.obs.length) {
      const n = c.numSpecies - c.obs.length;
      warnings.push(`${c.subId}: eBird sýnir ${n} ${n === 1 ? "tegund" : "tegundir"} færri en eru á gátlistanum, líklega ${n === 1 ? "viðkvæma tegund" : "viðkvæmar tegundir"} (${SENSITIVE_IS.join(", ").toLowerCase()}) sem eBird felur. Skráðu ${n === 1 ? "hana" : "þær"} beint í Excel-skjalið.`);
    }
    if (c.allObsReported === false) warnings.push(`${c.subId}: ekki voru allar tegundir skráðar á gátlistann („incomplete“ í eBird).`);
    if (time) {
      if (!start || time < start) start = time;
      if (listEnd && (!end || listEnd > end)) end = listEnd;
    }

    for (const o of c.obs) {
      const m = data.codes[o.speciesCode];
      const sp = m ? data.species[m[0]] : undefined;
      if (!m || !sp) { unmatched.add(o.speciesCode); continue; }
      const id = m[0];
      const row = rows.get(id) ?? { id, name: sp.n, form: sp.f ?? null, total: null, x: false, grid: null, notes: [], groupNames: [] };
      const n = /^\d+$/.test(String(o.howManyStr).trim()) ? Number(o.howManyStr) : null;
      if (n == null) row.x = true;
      else row.total = (row.total ?? 0) + n;
      for (const aux of o.obsAux ?? []) {
        if (aux.fieldName !== "age_sex") continue;
        const cell = ageSexCell(aux.auxCode);
        const v = Number(aux.value);
        if (!cell || !Number.isInteger(v) || v <= 0) continue;
        row.grid ??= { m: {}, f: {}, u: {} };
        row.grid[cell.s][cell.a] = (row.grid[cell.s][cell.a] ?? 0) + v;
      }
      const note = o.comments?.trim();
      if (note && !row.notes.includes(note)) row.notes.push(note);
      if (m[1] === 2 && !row.groupNames.includes(m[2])) row.groupNames.push(m[2]);
      rows.set(id, row);
    }
  }

  const dates = [...new Set(checklists.map((c) => c.date))].sort();
  const errors = [];
  if (dates.length > 1) errors.push(`Gátlistarnir eru frá ${dates.length} dögum (${dates.map(fmtDate).join(", ")}). Talning er einn dagur: notaðu aðeins gátlista frá sama degi.`);
  const xRows = [...rows.values()].filter((r) => r.x && r.total == null);
  if (xRows.length) warnings.push(`Aðeins „X“ (enginn fjöldi) í eBird: ${xRows.map((r) => r.name).join(", ")}. Skráðu fjöldann í Excel-skjalið.`);
  const partX = [...rows.values()].filter((r) => r.x && r.total != null);
  if (partX.length) warnings.push(`Með fjölda á einum gátlista en „X“ á öðrum: ${partX.map((r) => r.name).join(", ")}. Á eyðublaðið fer aðeins talinn fjöldi; bættu við ef þú veist hve margir voru á hinum.`);

  const all = [...rows.values()];
  return {
    checklists,
    errors,
    warnings,
    unmatched: [...unmatched],
    date: dates[0] ?? null,
    start,
    end,
    onForm: all.filter((r) => r.form).sort((a, b) => a.form - b.form),
    others: all.filter((r) => !r.form).sort((a, b) => a.name.localeCompare(b.name, "is")),
  };
}

const sum = (...xs) => { const v = xs.reduce((a, x) => a + (x ?? 0), 0); return v > 0 ? v : null; };

/** Kvenf., Karlf., Fullo., Ungf. from the summed eBird age/sex grid. */
export function marginals(g) {
  if (!g) return { females: null, males: null, adults: null, juveniles: null };
  return {
    females: sum(g.f.juv, g.f.ad, g.f.unk),
    males: sum(g.m.juv, g.m.ad, g.m.unk),
    adults: sum(g.m.ad, g.f.ad, g.u.ad),
    juveniles: sum(g.m.juv, g.f.juv, g.u.juv),
  };
}

function rowNote(r) {
  const parts = [...r.notes];
  if (r.groupNames.length) parts.push(`eBird: ${r.groupNames.join(", ")}`);
  if (r.x) parts.push(r.total == null ? "X í eBird, fjöldi ótalinn" : "X á einum gátlista að auki");
  return parts.join(". ").slice(0, 250) || null;
}

/**
 * The cells to write: { "G2": value, ... }. Values are strings, numbers or { date: "YYYY-MM-DD" }.
 * fields = what the counter typed on the page; result = mergeChecklists(...).
 * shaded = Set of cell addresses that the form greys out (sex/age not asked for that species).
 */
export function formCells(result, fields, shaded = new Set()) {
  const cells = {};
  const put = (addr, v) => { if (v !== null && v !== undefined && v !== "") cells[addr] = v; };
  const f = fields;

  put("B2", f.name);
  put("B3", f.address);
  put("B5", f.email);
  put("B6", f.otherCounters);
  put("G2", f.area);
  const date = f.date || result.date;
  if (date) cells.G3 = { date };
  const from = f.timeFrom || result.start, to = f.timeTo || result.end;
  put("G4", from && to ? `${from}-${to}` : from || to);
  put("A8", f.areaDescription);
  put("E15", f.method);
  put("B16", f.binoculars);
  put("E16", f.scope);
  put("B18", f.temperature); put("D18", f.windDirection); put("F18", f.wind); put("H18", f.beaufort);
  put("B19", f.precipitation); put("D19", f.cloudCover); put("F19", f.cloudX8); put("H19", f.snow);
  put("B20", f.sea); put("D20", f.conditions);
  put("A22", f.weather);

  const writeRow = (row, r, withName) => {
    if (withName) put(`A${row}`, r.name);
    put(`B${row}`, r.total);
    const m = marginals(r.grid);
    const lost = [];
    for (const [col, key, label] of [["C", "females", "kvenf."], ["D", "males", "karlf."], ["E", "adults", "fullo."], ["F", "juveniles", "ungf."]]) {
      if (m[key] == null) continue;
      if (shaded.has(`${col}${row}`)) lost.push(`${m[key]} ${label}`);
      else put(`${col}${row}`, m[key]);
    }
    const note = [rowNote(r), lost.length ? `eBird: ${lost.join(", ")}` : null].filter(Boolean).join(". ");
    put(`G${row}`, note || null);
  };

  for (const r of result.onForm) writeRow(FORM.firstSpeciesRow + r.form - 1, r, false);
  const overflow = [];
  result.others.forEach((r, i) => {
    if (i < FORM.otherRows.length) writeRow(FORM.otherRows[i], r, true);
    else overflow.push(`${r.name}: ${r.total ?? "X"}`);
  });

  const ids = result.checklists.map((c) => c.subId);
  const comments = [
    f.comments,
    overflow.length ? `Fleiri tegundir: ${overflow.join(", ")}.` : null,
    ids.length ? `Úr eBird: ${ids.join(", ")}.` : null,
  ].filter(Boolean).join("\n");
  put("A107", comments);
  return cells;
}

/** A file name like "vetrarfuglatalning-2026-svaedi-123-2027-01-03.xlsx". */
export function fileName(fields, result) {
  const area = String(fields.area ?? "").replace(/[^0-9A-Za-z]+/g, "") || "svaedi";
  const date = fields.date || result.date || "";
  return `vetrarfuglatalning-${SEASON}-svaedi-${area}${date ? `-${date}` : ""}.xlsx`;
}
