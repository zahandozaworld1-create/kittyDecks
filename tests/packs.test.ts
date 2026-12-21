// Run: npm test. Opens 10,000 boxes per set type and checks the box structure and chase rates.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openBox, poolsOf, seeded, isSecretPack, PROFILES, type Card, type Kind } from "../src/lib/packs.ts";

const cards: Card[] = JSON.parse(readFileSync(new URL("../src/data/cards.json", import.meta.url), "utf8"));
const sets: { id: string; kind: Kind }[] = JSON.parse(readFileSync(new URL("../src/data/sets.json", import.meta.url), "utf8"));
const sample: Record<string, string> = { "booster-early": "BT01", booster: "BT03", "booster-hundred": "H-BT02", "booster-d": "D-BT04", "booster-secret": "X-BT01",
  compilation: "S-BT01A", climax: "S-CBT01", "extra-early": "EB01", extra: "H-EB01", character: "X-CP01", ultimate: "S-UB06" };

test("every set maps to a profile and has cards", () => {
  for (const s of sets.filter((x) => (x.kind as string) !== "none")) {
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
        if (isSecretPack(pack)) assert.ok(pack.length <= 1 + p.fill.length && new Set(pack.map((c) => c.number)).size === pack.length);
        else assert.equal(pack.length, 1 + p.fill.length);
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

test("Secret Packs: one per box from X-BT01 on, all different cards of one variant, sometimes two", () => {
  const own = cards.filter((c) => c.set === "S-BT01");
  const rnd = seeded(7);
  let two = 0;
  for (let i = 0; i < 4000; i++) {
    const secret = openBox(own, "booster-secret", rnd).filter(isSecretPack);
    assert.ok(secret.length >= 1 && secret.length <= 2);
    if (secret.length === 2) two++;
    for (const pack of secret) {
      assert.equal(new Set(pack.map((c) => c.name)).size, 5);
      assert.equal(new Set(pack.map((c) => c.world)).size <= 2, true, pack.map((c) => c.world).join()); // one theme (Gargantua Dragon itself has no world)
    }
  }
  assert.ok(two / 4000 > 0.03 && two / 4000 < 0.1, `two Secret Packs in ${two} of 4000 boxes`);
});

test("pull rates: a guaranteed Secret Pack shows in every box, and chase cards are the rarest", async () => {
  const { boxStats } = await import("../src/lib/packs.ts");
  const st = boxStats(cards.filter((c) => c.set === "S-BT01"), "booster-secret", 500);
  assert.equal(st.rows.find((r) => r.rarity === "SECRET")!.chance, 1);
  assert.ok(st.secretPacks >= 1 && st.secretPacks < 1.15);
  assert.ok(st.chase.every((x, i) => i === 0 || st.chase[i - 1].chance <= x.chance));
  assert.ok(st.chase.every((x) => x.sp || ["SP", "BR", "SECRET", "AR", "RRR"].includes(x.card.rarity)), st.chase.map((x) => x.card.rarity).join());
});

test("set progress counts distinct cards and SP arts", async () => {
  const { setProgress, SP_KEY } = await import("../src/lib/packs.ts");
  const set = [{ number: "A1", rarity: "C" }, { number: "A1", rarity: "C" }, { number: "A2", rarity: "R", spImg: "x" }] as unknown as Card[];
  assert.deepEqual(setProgress(set, { A1: 3, [SP_KEY("A2")]: 1 }), { have: 1, total: 2, spHave: 1, spTotal: 1 });
});
