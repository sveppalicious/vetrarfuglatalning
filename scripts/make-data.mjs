// Builds data/species.json from the winter count site's eBird mapping and the species list.
// Run on Sverrir's machine only: it reads the site's repository and the local dev database.
//   node scripts/make-data.mjs [path to vetrarfuglatalning repo] [local db name]
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const repo = process.argv[2] ?? "/Users/sveppi/Documents/Personal/Náttúrufræðistofnun/Vetrarfuglatalning";
const dbName = process.argv[3] ?? "vetrarfugl_dev";
const ebird = JSON.parse(readFileSync(`${repo}/web/src/lib/ebird-map.json`, "utf8"));

// tegund: id, Icelandic name, position on the printed form (1–62 = row 30–91 in the Excel form).
const rows = execFileSync("psql", ["-X", "-At", "-F", "\t", "-d", dbName, "-c",
  `select id, islnam, coalesce("eyðublað", 0) from vetrarfuglatalning.tegund where taxon_id is not null order by id`],
  { encoding: "utf8" }).trim().split("\n").map((l) => l.split("\t"));

const species = {};
for (const [id, name, form] of rows) {
  const f = Number(form);
  species[id] = { n: name, ...(f >= 1 && f <= 62 ? { f } : {}) };
}
// eBird species code -> [tegund id, how it was matched]: 0 = the species, 1 = subspecies/form, 2 = group ("Ógr. …")
const VIA = { name: 0, parent: 1, group: 2 };
const codes = {};
for (const [code, m] of Object.entries(ebird.map)) {
  if (!species[m.t]) continue;
  codes[code] = m.via === "group" ? [m.t, 2, m.n ?? code] : [m.t, VIA[m.via] ?? 0];
}
const out = { generated: new Date().toISOString().slice(0, 10), source: `ebird-map.json of ${ebird.generated}`, species, codes };
writeFileSync(new URL("../data/species.json", import.meta.url), JSON.stringify(out));
console.log(`${Object.keys(species).length} species (${Object.values(species).filter((s) => s.f).length} on the form), ${Object.keys(codes).length} eBird codes`);
