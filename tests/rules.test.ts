import { test } from "node:test";
import assert from "node:assert/strict";
import { ZONES, type Side, type Inst } from "../src/lib/game.ts";
import { actionsFor, type Info, type Turn } from "../src/lib/rules.ts";

const INFO: Record<string, Info> = {
  M2: { name: "Two", type: "Monster", size: 2, power: 5000, critical: 2, call: { gauge: 1, life: 0 } },
  M1: { name: "One", type: "Monster", size: 1, k: ["Double Attack", "Move", "Soulguard"], lifelink: 2 },
  B: { name: "Buddy", type: "Monster", size: 1 },
  S: { name: "Spell", type: "Spell", cast: { gauge: 2, life: 0 } },
  SC: { name: "Counter spell", type: "Spell", k: ["Counter"] },
  SET: { name: "Set spell", type: "Spell", k: ["Set"] },
  I: { name: "Sword", type: "Item", power: 3000, critical: 2 },
  IC: { name: "New sword", type: "Item", k: ["Equipment Change"] },
  IM: { name: "Impact monster", type: "Impact Monster", size: 3 },
  x: { name: "Filler", type: "Spell" },
};
const info = (no: string) => INFO[no];
let id = 0;
const side = (z: Partial<Record<string, string[]>>, extra: Partial<Side> = {}): Side => ({
  life: 10, ...extra,
  zones: Object.fromEntries(ZONES.map((k) => [k, (z[k] ?? []).map((no): Inst => ({ id: id++, no }))])) as Side["zones"],
});
const turn = (phase: Turn["phase"], who = "me", n = 3, atk = 0): Turn => ({ id: who, phase, n, atk });
const labels = (s: Side, zone: string, i: number, t: Turn | null) => actionsFor({ side: s, zone: zone as never, i, info, turn: t, me: "me" }).filter((a) => !a.why).map((a) => a.label);
const act = (s: Side, zone: string, i: number, t: Turn, label: string) => actionsFor({ side: s, zone: zone as never, i, info, turn: t, me: "me" }).find((a) => a.label === label)!;

test("monsters are called only in your main phase, paying the call cost", () => {
  const s = side({ hand: ["M2"], gauge: ["x"] });
  assert.deepEqual(labels(s, "hand", 0, turn("attack")), []);
  assert.deepEqual(labels(s, "hand", 0, turn("main", "opp")), []);
  const a = act(s, "hand", 0, turn("main"), "Call to Center");
  assert.equal(a.next.zones.center[0].no, "M2");
  assert.equal(a.next.zones.gauge.length, 0);
  assert.ok(act(side({ hand: ["M2"] }), "hand", 0, turn("main"), "Call to Left").why, "needs gauge");
  assert.ok(labels(side({ hand: ["IM"], center: ["M2"] }), "hand", 0, turn("final")).includes("Call to Left (over size 3)"));
  assert.deepEqual(labels(side({ hand: ["IM"] }), "hand", 0, turn("main")), []);
});

test("buddy call once per game: +1 life and the buddy zone card rests", () => {
  const s = side({ hand: ["B"], buddy: ["B"] });
  const a = act(s, "hand", 0, turn("main"), "Buddy call to Right");
  assert.equal(a.next.life, 11);
  assert.equal(a.next.zones.buddy[0].rest, true);
  assert.ok(!labels(a.next.zones.hand.length ? a.next : { ...s, buddied: true }, "hand", 0, turn("main")).some((l) => l.startsWith("Buddy")));
});

test("spells: main phase, Counter at any time, Set spells go to the set zone", () => {
  assert.deepEqual(labels(side({ hand: ["S"], gauge: ["a", "b"] }), "hand", 0, turn("attack")), []);
  assert.deepEqual(labels(side({ hand: ["SC"] }), "hand", 0, turn("attack", "opp")), ["Cast"]);
  assert.equal(act(side({ hand: ["SET"] }), "hand", 0, turn("main"), "Cast and set").next.zones.set.length, 1);
});

test("items: one equipped; Equipment Change returns the old item to the hand once a turn", () => {
  const s = side({ hand: ["IC"], item: ["I"] });
  assert.equal(act(s, "hand", 0, turn("main"), "Equip").next.zones.drop[0].no, "I");
  const ec = act(s, "hand", 0, turn("main"), "Equip (Equipment Change)").next;
  assert.equal(ec.zones.hand[0].no, "I");
  assert.ok(!labels({ ...ec, zones: { ...ec.zones, hand: [...ec.zones.hand, { id: 999, no: "IC" }] } }, "hand", 1, turn("main")).includes("Equip (Equipment Change)"));
});

test("attacks: attack phase only, item needs an empty center, first turn attacks once, Double Attack stands once", () => {
  const s = side({ center: ["M1"], item: ["I"] });
  assert.ok(!labels(s, "center", 0, turn("main")).includes("Attack fighter"));
  assert.ok(labels(s, "center", 0, turn("attack")).includes("Attack fighter"));
  assert.ok(!labels(s, "item", 0, turn("attack")).includes("Attack fighter"));
  const once = act(s, "center", 0, turn("attack", "me", 1), "Attack fighter").next;
  assert.ok(!labels(once, "item", 0, turn("attack", "me", 1)).includes("Attack fighter"));
  const stood = act(once, "center", 0, turn("attack", "me", 1), "Stand (Double Attack)").next;
  assert.equal(stood.zones.center[0].rest, false);
  const again = act(stood, "center", 0, turn("attack", "me", 1), "Attack fighter").next;
  assert.ok(!labels(again, "center", 0, turn("attack", "me", 1)).some((l) => l.startsWith("Stand")));
});

test("Move only at the start of an attack phase; Soulguard needs soul; Lifelink costs life", () => {
  const s = side({ left: ["M1", "x"] });
  assert.ok(labels(s, "left", 0, turn("attack", "opp")).includes("Move to Center"));
  assert.ok(!labels(s, "left", 0, turn("attack", "opp", 3, 1)).includes("Move to Center"));
  assert.equal(act(s, "left", 0, turn("main", "opp"), "Soulguard").next.zones.left.length, 1);
  assert.ok(!labels(side({ left: ["M1"] }), "left", 0, turn("main")).includes("Soulguard"));
  const gone = act(s, "left", 0, turn("main"), "Destroyed → drop").next;
  assert.equal(gone.life, 8);
  assert.equal(gone.zones.drop.length, 2);
});

test("nothing is allowed before the first turn is rolled", () => {
  assert.deepEqual(labels(side({ hand: ["M2"], gauge: ["x"] }), "hand", 0, null), []);
});

test("responses: Counter cards answer anything; Soulguard and Counterattack work by themselves", async () => {
  const { everyAction, responses, canPlay } = await import("../src/lib/rules.ts");
  const s = side({ hand: ["SC", "S"], left: ["M1", "x"] });
  const opp = turn("main", "opp");
  assert.deepEqual(responses(everyAction(s, opp, "me", info), false).map((a) => a.label), ["Cast"]);
  assert.deepEqual(responses(everyAction(s, opp, "me", info), true).map((a) => a.label).sort(), ["Cast"]);
  assert.equal(responses(everyAction(side({ hand: ["S"] }), opp, "me", info), true).length, 0);
  assert.equal(canPlay(everyAction(side({ left: ["M1"] }), turn("main"), "me", info)), false, "only Destroyed is left");
  assert.equal(canPlay(everyAction(side({ left: ["M1"] }), turn("attack"), "me", info)), true, "it can attack");
  assert.equal(canPlay(everyAction(side({ hand: ["SC"] }), turn("attack"), "me", info)), false, "a Counter card in hand doesn't hold up the phase");
});

test("attack targets and results: center guards the fighter, power vs defense, Soulguard, Penetrate", async () => {
  const { resolveHit } = await import("../src/lib/rules.ts");
  const INFO2: Record<string, Info> = { ...INFO, D: { name: "Wall", type: "Monster", size: 1, defense: 5000 }, G: { name: "Guard", type: "Monster", size: 1, defense: 3000, k: ["Soulguard"] } };
  const info2 = (no: string) => INFO2[no];
  const atk = (foe: Partial<Record<string, string[]>>) => actionsFor({ side: side({ center: ["M2"] }), zone: "center", i: 0, info: info2, turn: turn("attack"), me: "me", foe: side(foe).zones })
    .map((a) => `${a.label}${a.why ? " (no)" : ""}`).filter((l) => l.startsWith("Attack"));
  assert.deepEqual(atk({}), ["Attack fighter"]);
  assert.deepEqual(atk({ center: ["D"], left: ["G"] }), ["Attack Left: Guard", "Attack Center: Wall", "Attack fighter (no)"]);
  const hit = { name: "Two", power: 5000, critical: 2, from: ["center" as const] };
  assert.equal(resolveHit(side({}), { ...hit, target: "fighter" }, info2).next.life, 8);
  assert.equal(resolveHit(side({ center: ["D"] }), { ...hit, target: "center" }, info2).next.zones.center.length, 0, "5000 power destroys 5000 defense");
  assert.equal(resolveHit(side({ center: ["D"] }), { ...hit, power: 4000, target: "center" }, info2).next.zones.center.length, 1);
  const sg = resolveHit(side({ left: ["G", "x"] }), { ...hit, target: "left" }, info2).next;
  assert.deepEqual([sg.zones.left.length, sg.zones.drop.length], [1, 1], "Soulguard drops a soul instead");
  const pen = resolveHit(side({ center: ["D"] }), { ...hit, target: "center", penetrate: true }, info2).next;
  assert.deepEqual([pen.zones.center.length, pen.life], [0, 8]);
});

test("link attacks: picked cards attack together, power and critical add up, one attack", () => {
  const s = side({ left: ["M2"], center: ["M1"], item: ["I"] });
  const foe = side({ right: ["B"] }).zones;
  const at = (zone: string, link: string[]) => actionsFor({ side: s, zone: zone as never, i: 0, info, turn: turn("attack"), me: "me", foe, link: link as never });
  const start = at("left", []).find((a) => a.label === "Start a link attack")!;
  assert.ok(start.link && start.next === s, "picking changes nothing yet");
  const a = at("center", ["left"]).find((x) => x.label === "Link attack Right: Buddy")!;
  assert.deepEqual([a.hit!.power, a.hit!.critical, a.hit!.from], [5000, 2, ["left", "center"]]);
  assert.deepEqual([a.next.zones.left[0].rest, a.next.zones.center[0].rest, a.next.used!.attacks], [true, true, 1]);
  assert.ok(at("item", ["left"]).find((x) => x.label === "Link attack fighter")!.why, "an item joins only while the center is empty");
  assert.ok(!at("left", ["left"]).some((x) => x.attack), "a picked card can't be picked again");
});

test("Counterattack: the attacked monster survives, so every card that attacked it is destroyed", async () => {
  const { resolveHit, counterattacked } = await import("../src/lib/rules.ts");
  const INFO3: Record<string, Info> = { ...INFO, C: { name: "Spiky", type: "Monster", size: 1, defense: 6000, k: ["Counterattack"] }, CS: { name: "Spiky guard", type: "Monster", size: 1, defense: 1000, k: ["Counterattack", "Soulguard"] } };
  const info3 = (no: string) => INFO3[no];
  const hit = { name: "Two + One", power: 5000, critical: 2, target: "center" as const, from: ["left", "center"] as never };
  assert.equal(resolveHit(side({ center: ["C"] }), hit, info3).counterattack, true, "kept by defense");
  assert.equal(resolveHit(side({ center: ["CS", "x"] }), hit, info3).counterattack, true, "kept by Soulguard");
  assert.equal(resolveHit(side({ center: ["CS"] }), hit, info3).counterattack, undefined, "destroyed: no Counterattack");
  const r = counterattacked(side({ left: ["M2"], center: ["M1", "x"] }), ["left", "center"], info);
  assert.deepEqual([r.next.zones.left.length, r.next.zones.center.length, r.next.zones.drop.length], [0, 0, 3]);
  assert.equal(r.next.life, 8, "M1's Lifelink 2 still costs life");
  assert.match(r.text, /Two and One/);
});

test("a card's own cast limit: Green Dragon Shield needs an attack on you and an empty center", async () => {
  const { everyAction, responses } = await import("../src/lib/rules.ts");
  const INFO4: Record<string, Info> = { ...INFO, GDS: { name: "Green Dragon Shield", type: "Spell", k: ["Counter"], when: ["attacked", "centerEmpty"] },
    LOW: { name: "Last stand", type: "Spell", k: ["Counter"], when: ["life<=3"] }, TRIBE: { name: "Call of the tribe", type: "Spell", k: ["Counter"], when: ["field:Armordragon"] },
    AD: { name: "Armor", type: "Monster", size: 1, attrs: ["Armordragon", "Red Dragon"] } };
  const i4 = (no: string) => INFO4[no];
  const opp = turn("attack", "opp");
  const hit = { target: "fighter" as const, name: "Big", power: 5000, critical: 2, from: ["center" as const] };
  const can = (s: Side, attack: typeof hit | null) => responses(everyAction(s, opp, "me", i4, undefined, attack), !!attack).map((a) => a.label);
  assert.deepEqual(can(side({ hand: ["GDS"] }), null), [], "not without an attack");
  assert.deepEqual(can(side({ hand: ["GDS"] }), hit), ["Cast"], "attacked with an empty center");
  assert.deepEqual(can(side({ hand: ["GDS"], center: ["M2"] }), hit), [], "not with a monster in the center");
  const why = actionsFor({ side: side({ hand: ["GDS"], center: ["M2"] }), zone: "hand", i: 0, info: i4, turn: opp, me: "me", attack: hit })[0].why;
  assert.equal(why, "Only while your center is empty");
  assert.deepEqual(can(side({ hand: ["LOW"] }, { life: 4 }), hit), []);
  assert.deepEqual(can(side({ hand: ["LOW"] }, { life: 3 }), hit), ["Cast"]);
  assert.deepEqual(can(side({ hand: ["TRIBE"] }), hit), []);
  assert.deepEqual(can(side({ hand: ["TRIBE"], left: ["AD"] }), hit), ["Cast"]);
});
