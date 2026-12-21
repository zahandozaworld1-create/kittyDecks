import { test } from "node:test";
import assert from "node:assert/strict";
import { ZONES, type Side, type Inst, type Zone } from "../src/lib/game.ts";
import { everyAction, type Info, type Turn } from "../src/lib/rules.ts";
import { startBot, type BotSave } from "../src/lib/bot.ts";
import { applyFx, choose, defend, makePlan } from "../src/lib/ai.ts";
import type { Habit } from "../src/lib/habits.ts";
import { localChannel } from "../src/lib/localRoom.ts";

const INFO: Record<string, Info> = {
  M: { name: "Mon", type: "Monster", size: 1, power: 5000, critical: 2, defense: 1000 },
  B: { name: "Big", type: "Monster", size: 2, power: 9000, critical: 2, defense: 9000 },
  D: { name: "Draw Two", type: "Spell", fx: [{ on: "cast", draw: 2 }] },
  S: { name: "Shield", type: "Spell", k: ["Counter"], cast: { gauge: 1, life: 0 }, fx: [{ on: "cast", nullify: true }] },
  F: { name: "Finder", type: "Monster", size: 1, power: 3000, critical: 1, defense: 3000, fx: [{ on: "enter", search: { n: 1, attrs: ["Hero"] } }] },
  H: { name: "Hero", type: "Monster", size: 1, power: 6000, critical: 2, defense: 5000, attrs: ["Hero"] },
  I: { name: "Sword", type: "Item", power: 3000, critical: 1 },
  x: { name: "Filler", type: "Spell" },
};
const info = (no: string) => INFO[no];
let id = 0;
const side = (z: Partial<Record<string, string[]>>): Side => ({ life: 10, zones: Object.fromEntries(ZONES.map((k) => [k, (z[k] ?? []).map((no): Inst => ({ id: id++, no }))])) as Side["zones"] });
const turn = (phase: Turn["phase"]): Turn => ({ id: "cpu", phase, n: 3, atk: 0 });
const foeOf = (foe: Side) => ({ id: "you", name: "You", life: 10, hand: 0, deck: 30, gauge: 0, zones: foe.zones });
const pick = (s: Side, t: Turn, foe: Side = side({}), habits: Habit[] = [], link: Zone[] = []) =>
  choose(everyAction(s, t, "cpu", info, foe.zones, null, link), { side: s, turn: t, foe: foeOf(foe), info, plan: makePlan(habits, "d:x", "f:x") });

test("computer: digs with draw spells before building its board", () => {
  assert.equal(pick(side({ hand: ["M", "D"], deck: ["x", "x"] }), turn("main"))?.label, "Cast");
});

test("computer: puts monsters where players put them, else big ones in the center and small ones on the side", () => {
  assert.equal(pick(side({ hand: ["M"] }), turn("main"))?.label, "Call to Left");
  assert.equal(pick(side({ hand: ["B"] }), turn("main"))?.label, "Call to Center");
  const habits: Habit[] = [{ deck: "d:x", card: "Mon", act: "call", lane: "right", turn: 1, n: 5 }];
  assert.equal(pick(side({ hand: ["M"] }), turn("main"), side({}), habits)?.label, "Call to Right");
  // It never swaps out a monster just as good, and then equips.
  assert.equal(pick(side({ hand: ["M", "I"], center: ["B"], left: ["M"], right: ["M"] }), turn("main"))?.label, "Equip");
  assert.equal(pick(side({ hand: ["M"], center: ["B"], left: ["M"], right: ["M"], item: ["I"] }), turn("main")), null);
});

test("computer: keeps gauge for its counter", () => {
  const costly: Info = { name: "Pricey", type: "Monster", size: 1, power: 5000, critical: 2, defense: 1000, call: { gauge: 1, life: 0 } };
  INFO.P = costly;
  assert.equal(pick(side({ hand: ["P", "S"], gauge: ["x"] }), turn("main")), null);
  assert.equal(pick(side({ hand: ["P", "S"], gauge: ["x", "x"] }), turn("main"))?.label, "Call to Left");
});

test("computer: charges the card it needs least", () => {
  const s = side({ hand: ["B", "x", "M"], deck: ["x"] });
  const a = pick(s, turn("start"));
  assert.equal(a?.label, "Charge & draw");
  assert.equal(s.zones.hand[a!.i].no, "x");
});

test("computer: breaks the center (alone or by linking) before going for the fighter", () => {
  assert.equal(pick(side({ center: ["M"] }), turn("attack"), side({ center: ["M"] }))?.label, "Attack Center: Mon");
  assert.equal(pick(side({ center: ["M"] }), turn("attack"))?.label, "Attack fighter");
  const two = side({ left: ["M"], right: ["M"] }), wall = side({ center: ["B"] });
  const first = pick(two, turn("attack"), wall);
  assert.equal(first?.label, "Start a link attack");
  assert.equal(pick(two, turn("attack"), wall, [], [first!.zone])?.label, "Link attack Center: Big");
});

test("computer: uses a nullify counter only when the hit matters", () => {
  const s = side({ hand: ["S"], gauge: ["x"] });
  const t: Turn = { id: "you", phase: "attack", n: 4, atk: 0 };
  const ctx = { side: s, turn: t, foe: null, info, plan: makePlan([], "", "") };
  const big = { target: "fighter" as const, name: "X", power: 5000, critical: 3, from: ["center" as Zone] };
  const small = { ...big, critical: 1 };
  assert.equal(defend(everyAction(s, t, "cpu", info, {}, big), big, ctx)?.label, "Cast");
  assert.equal(defend(everyAction(s, t, "cpu", info, {}, small), small, ctx), null);
});

test("computer: carries out search effects, taking the best match", () => {
  const s = side({ deck: ["x", "H", "M"] });
  const r = applyFx(s, INFO.F.fx!, info, makePlan([], "", "").value, () => 0.5)!;
  assert.deepEqual(r.next.zones.hand.map((c) => c.no), ["H"]);
  assert.equal(r.next.zones.deck.length, 2);
  assert.match(r.text, /searched their deck for Hero/);
});

test("computer: picks its game back up after a reload", async () => {
  const saved: BotSave = { side: side({ hand: ["M"], deck: ["x", "x"], flag: ["x"] }), turn: { id: "you", phase: "main", n: 2, atk: 0 } };
  const ch = localChannel("reload", "cpu"), you = localChannel("reload", "you");
  const states: number[] = [], turns: Turn[] = [];
  you.on("broadcast", { event: "state" }, ({ payload }) => states.push((payload as { hand: number }).hand))
    .on("broadcast", { event: "turn" }, ({ payload }) => turns.push(payload as Turn));
  const stop = startBot(ch, { id: "d", name: "d", cards: { M: 40 }, updated: 0 }, info, { saved, delay: 5 });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(states[0], 1);
  assert.deepEqual(turns[0], saved.turn);
  stop(); void you.unsubscribe();
});

test("local room: messages reach the other player, never the sender", async () => {
  const a = localChannel("t", "a"), b = localChannel("t", "b");
  const got: string[] = [];
  a.on("broadcast", { event: "x" }, () => got.push("a"));
  b.on("broadcast", { event: "x" }, () => got.push("b"));
  await a.send({ type: "broadcast", event: "x", payload: {} });
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(got, ["b"]);
  await b.track({});
  assert.deepEqual(Object.keys(a.presenceState()), ["b"]);
  void a.unsubscribe(); void b.unsubscribe();
});
