// Fetch one eBird checklist with the server's API key, and keep only what the form needs.
// The observer's name, the checklist comments and the location are dropped.
const EBIRD_API = "https://api.ebird.org/v2";
export const CHECKLIST_ID = /^S\d{6,12}$/;

const json = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...extra } });

export async function checklistResponse(id, apiKey, fetchImpl = fetch) {
  if (!CHECKLIST_ID.test(id)) return json(400, { error: `„${id}“ er ekki gátlistanúmer úr eBird.` });
  if (!apiKey) return json(500, { error: "eBird-lykil vantar á þjóninum." });
  let res;
  try {
    res = await fetchImpl(`${EBIRD_API}/product/checklist/view/${id}`, { headers: { "X-eBirdApiToken": apiKey } });
  } catch {
    return json(502, { error: "Náði ekki sambandi við eBird. Reyndu aftur eftir smástund." });
  }
  if (res.status === 404 || res.status === 400) return json(404, { error: `Gátlisti ${id} fannst ekki í eBird.` });
  if (res.status === 401 || res.status === 403) return json(502, { error: "eBird hafnaði beiðninni (API-lykill)." });
  if (!res.ok) return json(502, { error: `eBird svaraði með villu ${res.status} fyrir ${id}.` });
  const c = await res.json();
  const slim = {
    subId: c.subId,
    obsDt: c.obsDt,
    obsTimeValid: c.obsTimeValid,
    durationHrs: c.durationHrs,
    subnational1Code: c.subnational1Code,
    allObsReported: c.allObsReported,
    numSpecies: c.numSpecies,
    obs: (c.obs ?? []).map((o) => ({
      speciesCode: o.speciesCode,
      howManyStr: o.howManyStr,
      ...(o.comments ? { comments: o.comments } : {}),
      ...(o.obsAux?.length ? { obsAux: o.obsAux.filter((a) => a.fieldName === "age_sex").map(({ fieldName, auxCode, value }) => ({ fieldName, auxCode, value })) } : {}),
    })),
  };
  return json(200, slim, { "cache-control": "private, max-age=300" });
}
