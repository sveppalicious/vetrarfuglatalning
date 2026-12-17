import { test } from "node:test";
import assert from "node:assert/strict";
import { checklistResponse } from "../worker/ebird.js";

const fake = (status, body) => async () => new Response(JSON.stringify(body), { status });

test("rejects anything that isn't a checklist ID, without calling eBird", async () => {
  let called = false;
  const r = await checklistResponse("../etc", "key", async () => { called = true; });
  assert.equal(r.status, 400);
  assert.equal(called, false);
});

test("drops the observer's name, location and comments", async () => {
  const r = await checklistResponse("S1234567", "key", fake(200, {
    subId: "S1234567", obsDt: "2026-01-03 10:00", userDisplayName: "Nafn", locId: "L1", comments: "x",
    obs: [{ speciesCode: "comrav", howManyStr: "2", obsId: "OBS1", obsAux: [{ fieldName: "breeding_code", auxCode: "X" }] }],
  }));
  const b = await r.json();
  assert.equal(r.status, 200);
  assert.equal(b.userDisplayName, undefined);
  assert.equal(b.locId, undefined);
  assert.equal(b.comments, undefined);
  assert.deepEqual(b.obs, [{ speciesCode: "comrav", howManyStr: "2", obsAux: [] }]);
});

test("eBird's errors become plain messages", async () => {
  assert.equal((await checklistResponse("S1234567", "key", fake(404, {}))).status, 404);
  assert.equal((await checklistResponse("S1234567", "key", fake(403, {}))).status, 502);
  assert.equal((await checklistResponse("S1234567", "", fake(200, {}))).status, 500);
});
