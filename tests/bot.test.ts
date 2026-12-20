import { test } from "node:test";
import assert from "node:assert/strict";
import { ZONES, type Side, type Inst } from "../src/lib/game.ts";
import { everyAction, type Info, type Turn } from "../src/lib/rules.ts";
import { choose } from "../src/lib/bot.ts";
import { localChannel } from "../src/lib/localRoom.ts";

const INFO: Record<string, Info> = {
  M: { name: "Mon", type: "Monster", size: 1, power: 5000, critical: 2, defense: 1000 },
  I: { name: "Sword", type: "Item", power: 3000, critical: 1 },
  x: { name: "Filler", type: "Spell" },
};
const info = (no: string) => INFO[no];
let id = 0;
const side = (z: Partial<Record<string, string[]>>): Side => ({ life: 10, zones: Object.fromEntries(ZONES.map((k) => [k, (z[k] ?? []).map((no): Inst => ({ id: id++, no }))])) as Side["zones"] });
const turn = (phase: Turn["phase"]): Turn => ({ id: "cpu", phase, n: 3, atk: 0 });
const pick = (s: Side, t: Turn, foe: Side = side({})) =>
  choose(everyAction(s, t, "cpu", info, foe.zones), t, { id: "you", name: "You", life: 10, hand: 0, deck: 30, gauge: 0, zones: foe.zones }, s.zones.hand.length)?.label ?? null;

test("computer: fills the center first, then an item, never replacing a monster", () => {
  assert.equal(pick(side({ hand: ["M", "I"] }), turn("main")), "Call to Center");
  assert.equal(pick(side({ hand: ["I", "M"], center: ["M"], left: ["M"], right: ["M"] }), turn("main")), "Equip");
  assert.equal(pick(side({ hand: ["M"], center: ["M"], left: ["M"], right: ["M"], item: ["I"] }), turn("main")), null);
});

test("computer: attacks the center monster when there is one, else the fighter", () => {
  assert.equal(pick(side({ center: ["M"] }), turn("attack"), side({ center: ["M"] })), "Attack Center: Mon");
  assert.equal(pick(side({ center: ["M"] }), turn("attack")), "Attack fighter");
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
