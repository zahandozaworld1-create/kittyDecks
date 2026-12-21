import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDeck, exportDeck, groupDeck, importDeck, type Deck } from "../src/lib/deck.ts";
import type { Card } from "../src/lib/packs.ts";

const mk = (number: string, name: string, type: string, world: string): Card => ({ set: "T", number, name, type, world, rarity: "C", wiki: "" });
const pool = [mk("F1", "Dragon World", "Flag", "-"), mk("B1", "Drum", "Monster", "Dragon World"), mk("S1", "Shield", "Spell", "Generic"),
  mk("M1", "Knight", "Monster", "Dragon World"), mk("M2", "Knight", "Monster", "Dragon World"), mk("K1", "Ninja", "Monster", "Katana World")];
for (let i = 0; i < 13; i++) pool.push(mk(`D${i}`, `Dragon ${i}`, "Monster", "Dragon World"));
const by = new Map(pool.map((c) => [c.number, c]));
const base: Deck = { id: "d", name: "t", flag: "F1", buddy: "B1", updated: 0, cards: Object.fromEntries(pool.filter((c) => c.number.startsWith("D")).map((c) => [c.number, 4])) };
const fails = (d: Deck) => checkDeck(d, by).filter((c) => !c.ok).map((c) => c.text);

test("a legal 52-card deck passes", () => assert.deepEqual(fails(base), []));
test("under 50 cards fails", () => assert.match(fails({ ...base, cards: { D0: 4 } }).join(), /4 cards in the deck/));
test("copy limit counts the same name across printings", () =>
  assert.match(fails({ ...base, cards: { ...base.cards, M1: 3, M2: 2 } }).join(), /More than 4 copies: Knight/));
test("off-world cards fail for a world flag", () => assert.match(fails({ ...base, cards: { ...base.cards, K1: 1 } }).join(), /not Dragon World/));
test("missing flag and buddy fail", () => assert.equal(fails({ ...base, flag: undefined, buddy: undefined }).length, 2));
test("export then import round-trips", () => {
  const back = importDeck(exportDeck(base, by), by);
  assert.deepEqual(back, { flag: "F1", buddy: "B1", cards: base.cards });
});

test("groupDeck orders by type and skips unknown cards and zero counts from shared decks", () => {
  const { groups, total } = groupDeck({ ...base, cards: { S1: 2, M1: 3, NOPE: 9, M2: 0 } }, by);
  assert.deepEqual(groups.map((g) => g.t), ["Monster", "Spell"]);
  assert.equal(total, 5);
});

test("every starter (Trial Deck) passes the deck rules with its own flag and buddy", async () => {
  const { default: starters } = await import("../src/data/starters.json", { with: { type: "json" } });
  assert.equal(starters.length, 7);
  for (const s of starters) {
    const byNo = new Map(s.list.map((c: Card) => [c.number, c]));
    const bad = checkDeck({ id: s.id, name: s.name, flag: s.flag, buddy: s.buddy, cards: s.cards, updated: 0 }, byNo).filter((c) => !c.ok);
    assert.deepEqual(bad, [], s.id);
  }
});

test("world check also runs for flags named like the wiki's \"Dragon World (card)\"", () => {
  const flag2 = mk("F2", "Dragon World (card)", "Flag", "Dragon World");
  const by2 = new Map([...by, ["F2", flag2]]);
  const texts = checkDeck({ ...base, flag: "F2", cards: { ...base.cards, K1: 1 } }, by2).filter((c) => !c.ok).map((c) => c.text);
  assert.ok(texts.some((t) => /not Dragon World/.test(t)), texts.join("; "));
});

test("deck stats: sizes, keywords, costs and draw odds", async () => {
  const { deckStats, seenChance } = await import("../src/lib/deck.ts");
  const a = { set: "X", number: "A", name: "Alpha", type: "Monster", world: "Dragon World", rarity: "C", wiki: "" };
  const b = { ...a, number: "B", name: "Beta", type: "Spell" };
  const byNumber = new Map([["A", a], ["B", b]]);
  const s = deckStats({ id: "d", name: "d", updated: 0, cards: { A: 4, B: 46 } }, byNumber,
    { Alpha: { size: 2, power: 5000, k: ["Soulguard"] }, Beta: { k: ["Counter"] } });
  assert.deepEqual(s.sizes, [0, 0, 4, 0]);
  assert.deepEqual(s.keywords, [["Counter", 46], ["Soulguard", 4]]);
  assert.equal(s.avgPower, 5000);
  // 4 copies in 50 cards, opening hand of 6: 1 - (44·43·42·41)/(50·49·48·47) ≈ 41.05%
  assert.ok(Math.abs(seenChance(50, 4, 6) - 0.41055) < 0.0001, String(seenChance(50, 4, 6)));
  assert.equal(seenChance(50, 50, 6), 1);
});

test("an item or spell whose text allows it can be the buddy; other items can't", () => {
  const item = { ...mk("I1", "Karma Demonic Sword of the King, Laevateinn Abyss", "Item", "Legend World") };
  const other = mk("I2", "Some Sword", "Item", "Dragon World");
  const by2 = new Map([...by, [item.number, item], [other.number, other]]);
  const f = (buddy: string) => checkDeck({ ...base, buddy }, by2).filter((c) => !c.ok).map((c) => c.text);
  assert.ok(!f("I1").some((t) => /buddy/.test(t)));
  assert.match(f("I2").join(), /can't be a buddy/);
});
