// A server-run game: the whole state lives on the server, and every move goes through step(), which checks it against
// the rulebook (rules.ts) before applying it. Players never send card positions, only what they want to do.
// Card-effect moves (what a card's own text allows) can't be checked, so they're allowed and marked "(card effect)" in the log.
import { describe, draw, move, mulligan, newSide, publicSide, shuffleDeck, standAll, toggleRest, SLOTS, type PublicSide, type Side, type Zone } from "./game.ts";
import { PHASES, actionsFor, counterattacked, lost, resolveHit, usedOf, type Hit, type Info, type Phase, type Turn } from "./rules.ts";
import type { Deck } from "./deck.ts";

export type Match = {
  players: Record<string, { name: string; side: Side }>;
  turn: Turn | null;
  pending: { hit: Hit; by: string } | null; // an attack declared and not yet resolved by the defender
  winner: string | null;
  log: string[];
};
export type Move =
  | { t: "ready"; deck: Deck; name?: string } // name: set by the server from the account, never by the player
  | { t: "roll" }
  | { t: "mulligan" }
  | { t: "standDraw" }
  | { t: "act"; zone: Zone; i: number; label: string; link?: Zone[] }
  | { t: "phase"; to: Phase }
  | { t: "end" }
  | { t: "resolve" }
  | { t: "nullify" }
  | { t: "effect"; op: "draw" | "deckGauge" | "deckDrop" | "payGauge" | "shuffle" | "lifeUp" | "lifeDown" }
  | { t: "move"; zone: Zone; i: number; to: Zone; where?: "top" | "bottom" }
  | { t: "rest"; zone: Zone; i: number }
  | { t: "concede" }
  | { t: "say"; text: string };
type Env = { info: (no: string) => Info; rnd: () => number; deckOk: (d: Deck) => string | null };

export const newMatch = (): Match => ({ players: {}, turn: null, pending: null, winner: null, log: [] });
const ZONE = new Set<string>(["hand", "deck", "gauge", "drop", "flag", "buddy", "set", ...SLOTS]);
const PHASE: Record<Phase, string> = { start: "Start phase", main: "Main phase", attack: "Attack phase", final: "Final phase" };

// What one player may see: their own side in full, everyone else's public side.
export function view(m: Match, me: string) {
  const others: PublicSide[] = Object.entries(m.players).filter(([id]) => id !== me).map(([id, p]) => publicSide(p.side, id, p.name));
  return { me: m.players[me]?.side ?? null, others, turn: m.turn, pending: m.pending, winner: m.winner, log: m.log.slice(-200) };
}

export function step(m: Match, me: string, mv: Move, env: Env): { m: Match } | { error: string } {
  const err = (error: string) => ({ error });
  if (m.winner && mv.t !== "say") return err("The game is over.");
  const ids = Object.keys(m.players);
  const p = m.players[me];
  if (mv.t === "ready") {
    if (p) return err("You're already at the table.");
    if (ids.length >= 2) return err("This game already has two players.");
    const bad = env.deckOk(mv.deck);
    if (bad) return err(bad);
    return done({ ...m, players: { ...m.players, [me]: { name: mv.name || "Player", side: newSide(mv.deck, env.rnd) } } }, me, "is ready");
  }
  if (!p) return err("You're not playing in this game.");
  const oppId = ids.find((id) => id !== me);
  const opp = oppId ? m.players[oppId] : null;
  const s = p.side, t = m.turn;
  const mine = t?.id === me;
  const set = (side: Side, text: string, extra: Partial<Match> = {}) => done({ ...m, ...extra, players: { ...m.players, [me]: { ...p, side } } }, me, text);

  switch (mv.t) {
    case "roll": {
      if (t) return err("The first turn is already decided.");
      if (!oppId) return err("Wait for your opponent to pick a deck.");
      const first = env.rnd() < 0.5 ? me : oppId;
      return done({ ...m, turn: { id: first, phase: "start", n: 1, atk: 0 } }, me, `rolled: ${m.players[first].name} goes first`);
    }
    case "mulligan": {
      const z = s.zones;
      const fresh = !s.mulled && z.hand.length === 6 && z.gauge.length === 2 && !z.drop.length && [...SLOTS, "set"].every((f) => !z[f as Zone].length);
      if (!fresh) return err("Mulligan is only allowed once, before you've done anything.");
      return set(mulligan(s, env.rnd), "took a mulligan");
    }
    case "standDraw": {
      if (!mine || t!.phase !== "start" || usedOf(s, t!.n).drew) return err("You can stand and draw only at the start of your turn.");
      const st = standAll(s);
      return set({ ...(st.zones.deck.length ? draw(st) : st), used: { ...usedOf(st, t!.n), drew: true } }, "stood their cards and drew");
    }
    case "act": {
      if (!t) return err("Roll for first turn first.");
      if (!ZONE.has(mv.zone)) return err("Unknown zone.");
      const link = (mv.link ?? []).filter((a) => SLOTS.includes(a as never));
      const a = actionsFor({ side: s, zone: mv.zone, i: mv.i, info: env.info, turn: t, me, foe: opp?.side.zones, link, attack: m.pending && m.pending.by !== me ? m.pending.hit : null }).find((x) => x.label === mv.label);
      if (!a || a.link) return err("That move isn't allowed right now.");
      if (a.why) return err(a.why);
      if (a.hit && m.pending) return err("Wait until the last attack is resolved.");
      return set(a.next, a.text, {
        turn: a.attack ? { ...t, atk: t.atk + 1 } : t,
        pending: a.hit ? { hit: a.hit, by: me } : m.pending,
      });
    }
    case "phase": {
      if (!mine) return err("It's not your turn.");
      if (PHASES[PHASES.indexOf(t!.phase) + 1] !== mv.to) return err("Phases go in order.");
      if (t!.phase === "start" && !usedOf(s, t!.n).drew) return err("Stand and draw first.");
      if (m.pending) return err("Wait until the last attack is resolved.");
      return done({ ...m, turn: { ...t!, phase: mv.to, atk: 0 } }, me, `moved to the ${PHASE[mv.to]}`);
    }
    case "end": {
      if (!mine || t!.phase !== "final" || !oppId) return err("You can end your turn in your Final phase.");
      return done({ ...m, turn: { id: oppId, phase: "start", n: t!.n + 1, atk: 0 } }, me, "ended their turn");
    }
    case "resolve":
    case "nullify": {
      const pend = m.pending;
      if (!pend || pend.by === me) return err("No attack on you to resolve.");
      if (mv.t === "nullify") return done({ ...m, pending: null }, me, `nullified ${pend.hit.name}'s attack (card effect)`);
      const r = resolveHit(s, pend.hit, env.info);
      let next: Match = { ...m, pending: null, players: { ...m.players, [me]: { ...p, side: r.next } } };
      next = withLine(next, me, r.text);
      if (r.counterattack) {
        const atk = next.players[pend.by];
        const c = counterattacked(atk.side, pend.hit.from, env.info);
        next = withLine({ ...next, players: { ...next.players, [pend.by]: { ...atk, side: c.next } } }, pend.by, c.text);
      }
      return { m: settle(next) };
    }
    case "effect": {
      const d = s.zones.deck.length, g = s.zones.gauge.length;
      const ops: Record<typeof mv.op, () => [Side, string] | null> = {
        draw: () => (d ? [draw(s), "drew a card"] : null),
        deckGauge: () => (d ? [move(s, "deck", 0, "gauge"), "put the top card of their deck into the gauge"] : null),
        deckDrop: () => (d ? [move(s, "deck", 0, "drop"), describe(env.info(s.zones.deck[0].no).name, "deck", "drop")] : null),
        payGauge: () => (g ? [move(s, "gauge", 0, "drop"), "paid 1 gauge"] : null),
        shuffle: () => [shuffleDeck(s, env.rnd), "shuffled their deck"],
        lifeUp: () => [{ ...s, life: s.life + 1 }, `life → ${s.life + 1}`],
        lifeDown: () => [{ ...s, life: s.life - 1 }, `life → ${s.life - 1}`],
      };
      const r = ops[mv.op]?.();
      if (!r) return err("Nothing to do that with.");
      return set(r[0], `${r[1]} (card effect)`);
    }
    case "move": {
      if (!ZONE.has(mv.zone) || !ZONE.has(mv.to) || !s.zones[mv.zone][mv.i]) return err("No card there.");
      const c = s.zones[mv.zone][mv.i];
      const soul = mv.where === "bottom" && SLOTS.includes(mv.to as never);
      return set(move(s, mv.zone, mv.i, mv.to, mv.where ?? "top"), `${describe(env.info(c.no).name, mv.zone, mv.to)}${soul ? " (soul)" : ""} (card effect)`);
    }
    case "rest": {
      const c = SLOTS.includes(mv.zone as never) || mv.zone === "set" ? s.zones[mv.zone][mv.i] : undefined;
      if (!c) return err("No card there.");
      return set(toggleRest(s, mv.zone, mv.i), `${c.rest ? "stood" : "rested"} ${env.info(c.no).name} (card effect)`);
    }
    case "say": {
      const text = String(mv.text ?? "").trim().slice(0, 300);
      return text ? { m: { ...m, log: [...m.log, `${p.name}: ${text}`].slice(-300) } } : err("Say something.");
    }
    case "concede":
      return { m: withLine({ ...m, winner: oppId ?? null }, me, "conceded") };
  }
}

const withLine = (m: Match, who: string, text: string): Match => ({ ...m, log: [...m.log, `${m.players[who]?.name || "A player"} ${text}`].slice(-300) });
// No life or no deck left ends the game.
function settle(m: Match): Match {
  if (m.winner) return m;
  const out = Object.entries(m.players).filter(([id, p]) => lost(publicSide(p.side, id, p.name)));
  const ids = Object.keys(m.players);
  return out.length === 1 && ids.length === 2 ? { ...m, winner: ids.find((id) => id !== out[0][0])! } : m;
}
const done = (m: Match, who: string, text: string) => ({ m: settle(withLine(m, who, text)) });
