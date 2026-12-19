// Online play state: each player moves their own cards; rules.ts decides which moves the rulebook allows.
import type { Deck } from "@/lib/deck";

export const SLOTS = ["item", "left", "center", "right"] as const;
export const ZONES = ["hand", "deck", "gauge", "drop", "flag", "buddy", "set", ...SLOTS] as const;
export type Zone = (typeof ZONES)[number];
export type Inst = { id: number; no: string; rest?: boolean };
// used: what this player has spent this turn (see rules.ts); buddied: the once-per-game buddy call is done.
export type Side = { life: number; zones: Record<Zone, Inst[]>; mulled?: boolean; buddied?: boolean; art?: Record<string, string>; used?: import("./rules.ts").Used };
// What the opponent sees: no hand, deck order or gauge contents.
export type PublicSide = { id: string; name: string; art?: Record<string, string>; life: number; hand: number; deck: number; gauge: number; zones: Partial<Record<Zone, Inst[]>> };

export const LABEL: Record<Zone, string> = { hand: "Hand", deck: "Deck", gauge: "Gauge", drop: "Drop", flag: "Flag", buddy: "Buddy zone", set: "Set spells", item: "Item", left: "Left", center: "Center", right: "Right" };
const HIDDEN = new Set<Zone>(["hand", "deck", "gauge"]);
const FIELD = new Set<Zone>(["set", ...SLOTS]);

export function shuffle<T>(a: T[], rnd: () => number) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

// Game start: flag and buddy placed, deck shuffled, 6 cards in hand, top 2 into the gauge, 10 life.
export function newSide(deck: Deck, rnd: () => number): Side {
  let id = 0;
  const inst = (no: string): Inst => ({ id: id++, no });
  const main = shuffle(Object.entries(deck.cards).flatMap(([n, k]) => Array.from({ length: k }, () => n)), rnd).map(inst);
  const zones = Object.fromEntries(ZONES.map((z) => [z, [] as Inst[]])) as Record<Zone, Inst[]>;
  if (deck.flag) zones.flag = [inst(deck.flag)];
  if (deck.buddy) zones.buddy = [inst(deck.buddy)];
  zones.hand = main.splice(0, 6);
  zones.gauge = main.splice(0, 2);
  zones.deck = main;
  return { life: 10, zones, art: deck.art };
}

// Index 0 is the top of a pile: the deck's top card, or the visible card of a field slot (the rest is its soul).
export function move(s: Side, from: Zone, i: number, to: Zone, where: "top" | "bottom" = "top"): Side {
  const card = s.zones[from][i];
  if (!card) return s;
  const zones = { ...s.zones, [from]: s.zones[from].filter((_, k) => k !== i) };
  const placed = FIELD.has(to) ? card : { ...card, rest: false };
  zones[to] = where === "top" ? [placed, ...zones[to]] : [...zones[to], placed];
  return { ...s, zones };
}

export const draw = (s: Side, n = 1) => { for (let k = 0; k < n && s.zones.deck.length; k++) s = move(s, "deck", 0, "hand", "bottom"); return s; };
export const toggleRest = (s: Side, z: Zone, i: number): Side =>
  ({ ...s, zones: { ...s.zones, [z]: s.zones[z].map((c, k) => (k === i ? { ...c, rest: !c.rest } : c)) } });
export const shuffleDeck = (s: Side, rnd: () => number): Side => ({ ...s, zones: { ...s.zones, deck: shuffle(s.zones.deck, rnd) } });

export function publicSide(s: Side, id: string, name: string): PublicSide {
  const zones: PublicSide["zones"] = {};
  for (const z of ZONES) if (!HIDDEN.has(z)) zones[z] = s.zones[z];
  return { id, name, art: s.art, life: s.life, hand: s.zones.hand.length, deck: s.zones.deck.length, gauge: s.zones.gauge.length, zones };
}

// Log line for a move; a card's name is shown only if it passes through a zone both players can see.
export function describe(name: string, from: Zone, to: Zone) {
  const seen = !HIDDEN.has(from) || !HIDDEN.has(to);
  return `moved ${seen ? name : "a card"} from ${LABEL[from]} to ${LABEL[to]}`;
}

// Regular Fight mulligan (once, before the game starts): the official order is hand back, shuffle, draw 6, then charge 2.
// Our gauge was already charged from the deck, so hand and gauge both go back; the result is the same.
export function mulligan(s: Side, rnd: () => number): Side {
  const deck = shuffle([...s.zones.deck, ...s.zones.hand, ...s.zones.gauge], rnd);
  return { ...s, mulled: true, zones: { ...s.zones, hand: deck.slice(0, 6), gauge: deck.slice(6, 8), deck: deck.slice(8) } };
}

// Start phase helper: stand every card on the field.
export const standAll = (s: Side): Side =>
  ({ ...s, zones: { ...s.zones, ...Object.fromEntries([...FIELD].map((z) => [z, s.zones[z].map((c) => (c.rest ? { ...c, rest: false } : c))])) } });
