import { test } from "node:test";
import assert from "node:assert/strict";
import { newSide, move, draw, publicSide, describe, toggleRest, mulligan, standAll, ZONES } from "../src/lib/game.ts";
import { seeded } from "../src/lib/packs.ts";

const deck = { id: "d", name: "t", flag: "F", buddy: "B", updated: 0, cards: { A: 4, C: 4, D: 4, E: 4, G: 4, H: 4, I: 4, J: 4, K: 4, L: 4, M: 4, N: 4, O: 2 } };
const count = (s: ReturnType<typeof newSide>) => ZONES.reduce((a, z) => a + s.zones[z].length, 0);

test("game start: 6 in hand, 2 gauge, 10 life, flag and buddy placed, nothing lost", () => {
  const s = newSide(deck, seeded(1));
  assert.equal(s.zones.hand.length, 6);
  assert.equal(s.zones.gauge.length, 2);
  assert.equal(s.zones.deck.length, 50 - 8);
  assert.equal(s.life, 10);
  assert.deepEqual([s.zones.flag[0].no, s.zones.buddy[0].no], ["F", "B"]);
  assert.equal(new Set(ZONES.flatMap((z) => s.zones[z].map((c) => c.id))).size, 52);
});

test("moves keep every card, put calls on top and soul underneath, and stand cards leaving the field", () => {
  let s = newSide(deck, seeded(2));
  const first = s.zones.hand[0];
  s = move(s, "hand", 0, "center");
  s = move(s, "hand", 0, "center", "bottom");
  assert.equal(s.zones.center[0].id, first.id);
  s = toggleRest(s, "center", 0);
  assert.equal(s.zones.center[0].rest, true);
  s = move(s, "center", 0, "drop");
  assert.equal(s.zones.drop[0].rest, false);
  s = draw(s, 100);
  assert.equal(s.zones.deck.length, 0);
  assert.equal(count(s), 52);
});

test("public view hides hand, deck and gauge, and logs hide hidden-to-hidden moves", () => {
  const p = publicSide(newSide(deck, seeded(3)), "u", "Kit");
  assert.equal(p.hand, 6);
  assert.equal(p.zones.hand, undefined);
  assert.equal(p.zones.deck, undefined);
  assert.equal(p.zones.gauge, undefined);
  assert.equal(describe("Drum", "hand", "gauge"), "moved a card from Hand to Gauge");
  assert.equal(describe("Drum", "hand", "center"), "moved Drum from Hand to Center");
});

test("mulligan gives a fresh 6 and 2 gauge from the whole deck, once marked", () => {
  const s = newSide(deck, seeded(4));
  const m = mulligan(s, seeded(5));
  assert.equal(m.zones.hand.length, 6);
  assert.equal(m.zones.gauge.length, 2);
  assert.equal(m.zones.deck.length, 42);
  assert.equal(m.mulled, true);
  assert.equal(count(m), 52);
  assert.notDeepEqual(m.zones.hand.map((c) => c.id), s.zones.hand.map((c) => c.id));
});

test("standAll stands field cards only", () => {
  let s = newSide(deck, seeded(6));
  s = move(s, "hand", 0, "left"); s = toggleRest(s, "left", 0);
  s = toggleRest(s, "buddy", 0);
  const t = standAll(s);
  assert.equal(t.zones.left[0].rest, false);
  assert.equal(t.zones.buddy[0].rest, true); // a buddy zone card rested by a buddy call stays rested
});
