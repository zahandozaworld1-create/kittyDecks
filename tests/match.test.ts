// Run: npm test. The server-run game: every move is checked before it changes anything.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newMatch, step, view, type Match, type Move } from "../src/lib/match.ts";
import type { Info } from "../src/lib/rules.ts";

const INFO: Record<string, Info> = {
  F: { name: "Flag", type: "Flag" }, B: { name: "Buddy", type: "Monster", size: 1, power: 3000, critical: 1, defense: 3000 },
  M: { name: "Big", type: "Monster", size: 1, power: 6000, critical: 2, defense: 2000 },
  C: { name: "Spiky", type: "Monster", size: 1, power: 1000, critical: 1, defense: 9000, k: ["Counterattack"] },
};
const deck = (no: string) => ({ id: "d", name: "d", updated: 0, flag: "F", buddy: "B", cards: { [no]: 50 } });
let r = 0.1;
const env = { info: (no: string) => INFO[no], rnd: () => (r = (r * 9301 + 0.49297) % 1), deckOk: (d: { cards: Record<string, number> }) => (Object.values(d.cards).reduce((a, b) => a + b, 0) >= 50 ? null : "Deck too small") };
const go = (m: Match, who: string, mv: Move) => { const x = step(m, who, mv, env); if ("error" in x) throw new Error(`${who} ${mv.t}: ${x.error}`); return x.m; };
const no = (m: Match, who: string, mv: Move) => { const x = step(m, who, mv, env); assert.ok("error" in x, `${who} ${mv.t} should be refused`); return (x as { error: string }).error; };

function start(a = "M", b = "C") {
  let m = go(newMatch(), "A", { t: "ready", deck: deck(a), name: "Ann" });
  m = go(m, "B", { t: "ready", deck: deck(b), name: "Bo" });
  m = go(m, "A", { t: "roll" });
  if (m.turn!.id !== "A") m = { ...m, turn: { ...m.turn!, id: "A" } }; // fix who starts so the test reads in order
  return m;
}

test("joining: two players, valid decks, names from the server", () => {
  assert.match(no(newMatch(), "A", { t: "ready", deck: { ...deck("M"), cards: { M: 10 } } }), /too small/);
  const m = start();
  assert.match(no(m, "X", { t: "ready", deck: deck("M") }), /two players/);
  assert.match(no(m, "X", { t: "standDraw" }), /not playing/);
  assert.deepEqual(m.log.slice(0, 2), ["Ann is ready", "Bo is ready"]);
  const v = view(m, "B");
  assert.equal(v.me!.zones.hand.length, 6);
  assert.ok(!("hand" in v.others[0].zones) && v.others[0].hand === 6, "the opponent's hand is hidden");
});

test("turn order and phases are enforced by the server", () => {
  let m = start();
  assert.match(no(m, "B", { t: "standDraw" }), /start of your turn/);
  assert.match(no(m, "A", { t: "phase", to: "main" }), /Stand and draw/);
  m = go(m, "A", { t: "standDraw" });
  assert.match(no(m, "A", { t: "phase", to: "attack" }), /in order/);
  m = go(m, "A", { t: "phase", to: "main" });
  assert.match(no(m, "A", { t: "act", zone: "hand", i: 0, label: "Attack fighter" }), /isn't allowed/);
  m = go(m, "A", { t: "act", zone: "hand", i: 0, label: "Call to Center" });
  assert.equal(m.players.A.side.zones.center.length, 1);
  assert.match(no(m, "A", { t: "end" }), /Final phase/);
});

test("attacks: the defender resolves the attack the server recorded, and Counterattack hits back", () => {
  let m = start();
  m = go(m, "A", { t: "standDraw" }); m = go(m, "A", { t: "phase", to: "main" });
  m = go(m, "A", { t: "act", zone: "hand", i: 0, label: "Call to Center" });
  m = go(m, "A", { t: "phase", to: "attack" });
  m = go(m, "A", { t: "act", zone: "center", i: 0, label: "Attack fighter" });
  assert.equal(m.pending!.hit.critical, 2);
  assert.match(no(m, "A", { t: "resolve" }), /No attack on you/);
  m = go(m, "B", { t: "resolve" });
  assert.equal(m.players.B.side.life, 8);
  // B's turn: a Counterattack monster in B's center, attacked by A's Big next turn.
  m = go(m, "A", { t: "phase", to: "final" }); m = go(m, "A", { t: "end" });
  m = go(m, "B", { t: "standDraw" }); m = go(m, "B", { t: "phase", to: "main" });
  m = go(m, "B", { t: "act", zone: "hand", i: 0, label: "Call to Center" });
  m = go(m, "B", { t: "phase", to: "attack" }); m = go(m, "B", { t: "phase", to: "final" }); m = go(m, "B", { t: "end" });
  m = go(m, "A", { t: "standDraw" }); m = go(m, "A", { t: "phase", to: "main" }); m = go(m, "A", { t: "phase", to: "attack" });
  m = go(m, "A", { t: "act", zone: "center", i: 0, label: "Attack Center: Spiky" });
  m = go(m, "B", { t: "resolve" });
  assert.equal(m.players.B.side.zones.center.length, 1, "9000 defense holds");
  assert.equal(m.players.A.side.zones.center.length, 0, "Counterattack destroyed the attacker");
  assert.match(m.log.at(-1)!, /Ann lost Big to Counterattack/);
});

test("card effects are allowed but marked; losing ends the game", () => {
  let m = start();
  m = go(m, "B", { t: "effect", op: "draw" });
  assert.match(m.log.at(-1)!, /Bo drew a card \(card effect\)/);
  for (let k = 0; k < 10; k++) m = go(m, "B", { t: "effect", op: "lifeDown" });
  assert.equal(m.winner, "A");
  assert.match(no(m, "A", { t: "standDraw" }), /over/);
  assert.equal(go(start(), "A", { t: "concede" }).winner, "B");
});
