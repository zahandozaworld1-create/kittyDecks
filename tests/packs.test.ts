// Run: npm test. Opens 10,000 boxes per set type and checks the box structure and chase rates.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openBox, poolsOf, seeded, PROFILES, type Card, type Kind } from "../src/lib/packs.ts";

const cards: Card[] = JSON.parse(readFileSync(new URL("../src/data/cards.json", import.meta.url), "utf8"));
const sets: { id: string; kind: Kind }[] = JSON.parse(readFileSync(new URL("../src/data/sets.json", import.meta.url), "utf8"));
const sample: Record<string, string> = { "booster-early": "BT01", booster: "BT03", "booster-hundred": "H-BT02", "booster-secret": "X-BT01",
  compilation: "S-BT01A", climax: "S-CBT01", "extra-early": "EB01", extra: "H-EB01", character: "X-CP01", ultimate: "S-UB06" };

test("every set maps to a profile and has cards", () => {
  for (const s of sets) {
    assert.ok(PROFILES[s.kind], s.id);
    assert.ok(cards.some((c) => c.set === s.id), `${s.id} has no cards`);
  }
});

for (const [kind, id] of Object.entries(sample) as [Kind, string][]) {
  test(`${kind} (${id}): 10,000 boxes match the profile`, () => {
    const p = PROFILES[kind];
    const own = cards.filter((c) => c.set === id);
    const rnd = seeded(42);
    let chaseHits = 0;
    const N = 10_000;
    for (let i = 0; i < N; i++) {
      const box = openBox(own, kind, rnd);
      assert.equal(box.length, p.packs);
      for (const pack of box) {
        assert.equal(pack.length, 1 + p.fill.length);
        assert.ok(pack.every((c) => c.set === id));
        if (p.noTwoRRR) assert.ok(pack.filter((c) => c.rarity === "RRR").length <= 1);
      }
      if (box.flat().some((c) => c.sp || c.rarity === "BR")) chaseHits++;
    }
    const pools = poolsOf(own);
    // Only chase pools this set actually has can hit.
    const spBr = p.chase.filter((c) => (c.pool.includes("SP") || c.pool.includes("BR")) && c.pool.some((r) => pools[r]?.length)).map((c) => c.chance);
    const expected = 1 - spBr.reduce((m, c) => m * (1 - c), 1);
    // BR cards can also appear as Secret Pack cards on some sets, so only a floor is checked.
    assert.ok(chaseHits / N > expected - 0.02, `${kind}: SP/BR boxes ${chaseHits / N} < ${expected}`);
  });
}

test("an SP pull also records an SP key, which unlocks its SP art", async () => {
  const { pulledKeys } = await import("../src/lib/packs.ts");
  const c = { set: "BT01", number: "BT01/0001", name: "A", type: "Monster", world: "", rarity: "RRR", wiki: "" };
  assert.deepEqual(pulledKeys([c, { ...c, sp: true }]), ["BT01/0001", "BT01/0001", "BT01/0001#SP"]);
});
