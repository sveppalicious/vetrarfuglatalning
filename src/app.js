// The page: fetch checklists through /api/checklist/:id, show what goes on the form, download it.
import data from "../data/species.json";
import { parseChecklistIds, mergeChecklists, formCells, fileName, TEMPLATE_FILE } from "./core.js";

const $ = (sel) => document.querySelector(sel);
const checklists = new Map(); // subId -> eBird checklist, in the order they were added
let result = null;
const touched = new Set(); // date/time fields the counter changed themselves
const REMEMBER = ["name", "email", "address", "area"];
const STORE = "vetrarfugl-ebird";
const API = (document.querySelector('meta[name="checklist-api"]')?.content ?? "").replace(/\/+$/, "");

const form = $("#form");
const field = (name) => form.elements.namedItem(name);

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
const fmtDate = (iso) => { const [y, m, d] = iso.split("-"); return `${Number(d)}.${Number(m)}.${y}`; };
const fmtNum = (n) => n.toLocaleString("is-IS");

function status(el, text, isError = false) {
  el.textContent = text;
  el.classList.toggle("error", isError);
}

async function fetchOne(id) {
  let res;
  try {
    res = await fetch(`${API}/api/checklist/${id}`);
  } catch {
    throw new Error("Engin tenging. Athugaðu nettenginguna og reyndu aftur.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Villa ${res.status} við að sækja ${id}.`);
  return body;
}

$("#fetch").addEventListener("click", async () => {
  const st = $("#fetch-status");
  const ids = parseChecklistIds($("#ids").value).filter((id) => !checklists.has(id));
  if (!ids.length) {
    status(st, checklists.size ? "Þessir gátlistar eru þegar sóttir." : "Engin gátlistanúmer fundust. Þau byrja á S og síðan tölustafir, t.d. S123456789.", !checklists.size);
    return;
  }
  const btn = $("#fetch");
  btn.disabled = true;
  status(st, ids.length === 1 ? "Sæki gátlista …" : `Sæki ${ids.length} gátlista …`);
  const settled = await Promise.allSettled(ids.map(fetchOne));
  btn.disabled = false;
  const failed = [];
  settled.forEach((s, i) => (s.status === "fulfilled" ? checklists.set(ids[i], s.value) : failed.push(s.reason.message)));
  status(st, failed.join(" "), failed.length > 0);
  if (!failed.length) $("#ids").value = "";
  update();
});

function update() {
  result = checklists.size ? mergeChecklists([...checklists.values()], data) : null;
  const show = !!result;
  for (const id of ["#step-check", "#step-form"]) {
    const el = $(id);
    if (show && el.hidden) el.dataset.new = "";
    el.hidden = !show;
  }
  if (!result) return;

  $("#lists").innerHTML = result.checklists.map((c) => `
    <li><span class="id">${esc(c.subId)}</span>
      <span class="meta">${esc(fmtDate(c.date))}${c.time ? `, ${esc(c.time)}${c.end ? `–${esc(c.end)}` : ""}` : ", enginn tími"} · ${c.species} tegundir</span>
      <button type="button" data-remove="${esc(c.subId)}" aria-label="Fjarlægja ${esc(c.subId)}">Fjarlægja</button></li>`).join("");

  const notices = [
    ...result.errors.map((e) => `<li class="error">${esc(e)}</li>`),
    ...result.warnings.map((w) => `<li>${esc(w)}</li>`),
    ...(result.unmatched.length ? [`<li>Fundust ekki á tegundalista talningarinnar og fara ekki á eyðublaðið: ${esc(result.unmatched.join(", "))}.</li>`] : []),
  ];
  $("#notices").innerHTML = notices.join("");

  const row = (r) => `
    <li><span>${esc(r.name)}</span><span class="leader" aria-hidden="true"></span>
      <span class="n${r.total == null ? " x" : ""}">${r.total == null ? "X" : fmtNum(r.total)}</span>
      ${r.groupNames.length ? `<span class="note">eBird: ${esc(r.groupNames.join(", "))}</span>` : ""}</li>`;
  const total = [...result.onForm, ...result.others].reduce((a, r) => a + (r.total ?? 0), 0);
  $("#sheet").innerHTML = `
    ${result.onForm.length ? `<h3>Tegundir á eyðublaðinu</h3><ol>${result.onForm.map(row).join("")}</ol>` : ""}
    ${result.others.length ? `<h3>Aðrar tegundir</h3><ol>${result.others.map(row).join("")}</ol>` : ""}
    ${!result.onForm.length && !result.others.length ? "<p>Engar tegundir af tegundalista talningarinnar.</p>" : ""}
    <div class="total"><span>Samtals fuglar</span><span>${fmtNum(total)}</span></div>`;

  // Date and times follow the checklists until the counter changes them.
  if (!touched.has("date")) field("date").value = result.date ?? "";
  if (!touched.has("timeFrom")) field("timeFrom").value = result.start ?? "";
  if (!touched.has("timeTo")) field("timeTo").value = result.end ?? "";
}

$("#lists").addEventListener("click", (e) => {
  const id = e.target.closest("[data-remove]")?.dataset.remove;
  if (!id) return;
  checklists.delete(id);
  update();
});

for (const name of ["date", "timeFrom", "timeTo"]) field(name).addEventListener("input", () => touched.add(name));

// Remembered fields (only on this computer, only if the box is ticked).
try {
  const saved = JSON.parse(localStorage.getItem(STORE) ?? "{}");
  for (const k of REMEMBER) if (saved[k]) field(k).value = saved[k];
} catch { /* private mode: nothing remembered */ }

let template = null;
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const st = $("#download-status");
  if (!result) return;
  if (result.errors.length) { status(st, result.errors[0], true); return; }
  const fields = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]));
  const missing = [];
  for (const [name, label] of [["area", "svæðisnúmer"], ["date", "dagsetningu"]]) {
    const bad = !fields[name];
    field(name).setAttribute("aria-invalid", String(bad));
    if (bad) missing.push(label);
  }
  if (missing.length) { status(st, `Vantar ${missing.join(" og ")}.`, true); field(missing[0] === "svæðisnúmer" ? "area" : "date").focus(); return; }

  try {
    if (fields.remember === "on") localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(REMEMBER.map((k) => [k, fields[k] ?? ""]))));
    else localStorage.removeItem(STORE);
  } catch { /* ignore */ }

  const btn = $("#download");
  btn.disabled = true;
  status(st, "Útbý skjalið …");
  try {
    template ??= await (await fetch(TEMPLATE_FILE)).arrayBuffer();
    const { fillForm } = await import("./excel.js"); // ExcelJS (≈1 MB) only when downloading
    const bytes = await fillForm(template, (shaded) => formCells(result, fields, shaded));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: fileName(fields, result) });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    status(st, `Skjalið ${a.download} er sótt. Opnaðu það, lestu það yfir og sendu það eins og venjulega.`);
  } catch (err) {
    console.error(err);
    status(st, "Ekki tókst að útbúa skjalið. Reyndu aftur.", true);
  } finally {
    btn.disabled = false;
  }
});
