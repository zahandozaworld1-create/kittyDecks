// The computer's game plan. It knows what each card does on paper (stats, keywords, the simple effects in fx) and
// what people did with it (habits.ts), and from that picks each move: dig for cards first, then build its board
// toward the setup players use with that deck, hold gauge for a counter, and attack where the attack counts.
import { draw, move, shuffle, type PublicSide, type Side, type Zone } from "./game.ts";
import type { Found, Hit, Info, Turn } from "./rules.ts";
import type { Habit } from "./habits.ts";

// A simple effect read from the card text (scripts/build-meta.mjs fxOf).
export type Fx = {
  on: "cast" | "enter"; draw?: number; gauge?: number; life?: number; nullify?: boolean;
  search?: { n: number; attrs?: string[]; types?: string[]; name?: string; size?: number };
};
type Lane = "left" | "center" | "right";
const LANES: Lane[] = ["left", "center", "right"];
const fxOf = (x: Info, on: Fx["on"]) => (x.fx ?? []).filter((f) => f.on === on);
const kw = (x: Info, k: string) => !!x.k?.includes(k);
const log2 = (n: number) => Math.log2(1 + n);

// A card's worth on paper.
export function baseValue(x: Info): number {
  let v = 0;
  if (/Monster/.test(x.type)) {
    v = (x.power ?? 0) / 1000 + 2 * (x.critical ?? 0) + (x.defense ?? 0) / 2000 + (x.size ?? 0) * 0.5;
    for (const [k, b] of [["Double Attack", 2], ["Triple Attack", 3], ["Penetrate", 1], ["Soulguard", 1], ["Counterattack", 1], ["Move", 0.5], ["Lifelink", -1]] as const) if (kw(x, k)) v += b;
  } else if (x.type === "Item") v = (x.power ?? 0) / 1000 + 2 * (x.critical ?? 0);
  else v = 1;
  for (const f of x.fx ?? []) v += (f.draw ?? 0) * 2 + (f.gauge ?? 0) + (f.life ?? 0) + (f.search ? 2.5 * f.search.n : 0) + (f.nullify ? 4 : 0);
  if (kw(x, "Counter")) v += 1;
  return v;
}

export type Plan = { value: (x: Info) => number; lane: (x: Info) => Lane; learned: number };

// What players do with this deck: what they play (and so want on the field), where they put each monster,
// and what they're happy to charge into the gauge. The exact deck counts most, then decks with its flag, then every deck.
export function makePlan(habits: Habit[], deck: string, flag: string): Plan {
  const plays = new Map<string, number>(), charges = new Map<string, number>(), lanes = new Map<string, Record<string, number>>();
  const add = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const h of habits) {
    const w = (h.deck === deck ? 3 : h.deck === flag ? 2 : 1) * h.n;
    if (h.act === "charge") add(charges, h.card, w);
    else if (h.act !== "attack") add(plays, h.card, w);
    if (h.act === "call" || h.act === "buddy") { const l = lanes.get(h.card) ?? {}; l[h.lane] = (l[h.lane] ?? 0) + w; lanes.set(h.card, l); }
  }
  return {
    learned: habits.filter((h) => h.deck === deck).reduce((t, h) => t + h.n, 0),
    value: (x) => baseValue(x) + 1.5 * log2(plays.get(x.name) ?? 0) - 1.5 * log2(charges.get(x.name) ?? 0),
    lane: (x) => {
      const l = lanes.get(x.name);
      if (l) { const best = Object.entries(l).sort((a, b) => b[1] - a[1])[0]?.[0]; if (LANES.includes(best as Lane)) return best as Lane; }
      return (x.size ?? 0) >= 2 ? "center" : "left"; // big monsters hold the center; small ones go to the side
    },
  };
}

// Carries out a card's simple effects on the computer's own side. Search takes the cards it values most.
export function applyFx(s: Side, fxs: Fx[], info: (no: string) => Info, value: (x: Info) => number, rnd: () => number): { next: Side; text: string } | null {
  const said: string[] = [];
  for (const f of fxs) {
    if (f.gauge) { for (let k = 0; k < f.gauge && s.zones.deck.length; k++) s = move(s, "deck", 0, "gauge"); said.push(`put ${f.gauge} card${f.gauge > 1 ? "s" : ""} from the deck into the gauge`); }
    if (f.draw) { s = draw(s, f.draw); said.push(`drew ${f.draw} card${f.draw > 1 ? "s" : ""}`); }
    if (f.life) { s = { ...s, life: s.life + f.life }; said.push(`gained ${f.life} life`); }
    if (f.search) {
      const q = f.search;
      const fits = (x: Info) => (!q.types || q.types.some((t) => x.type.includes(t))) && (!q.size || (x.size ?? 0) <= q.size)
        && (!q.name || x.name.toLowerCase().includes(q.name.toLowerCase())) && (!q.attrs || q.attrs.some((a) => x.attrs?.some((t) => t.toLowerCase().includes(a.toLowerCase()))));
      const found = s.zones.deck.map((c, i) => ({ c, i, x: info(c.no) })).filter((o) => fits(o.x)).sort((a, b) => value(b.x) - value(a.x)).slice(0, q.n);
      for (const o of found.sort((a, b) => b.i - a.i)) s = move(s, "deck", o.i, "hand", "bottom");
      s = { ...s, zones: { ...s.zones, deck: shuffle(s.zones.deck, rnd) } };
      said.push(found.length ? `searched their deck for ${found.map((o) => o.x.name).join(" and ")}` : "searched their deck and found nothing");
    }
  }
  return said.length ? { next: s, text: `${said.join(", ")} (card effect)` } : null;
}

type Ctx = { side: Side; turn: Turn; foe: PublicSide | null; info: (no: string) => Info; plan: Plan };
const cardOf = (c: Ctx, a: Found) => c.info(c.side.zones[a.zone][a.i].no);

// Gauge to keep for the cheapest counter that nullifies an attack, so the computer can still defend on the opponent's turn.
function reserve(c: Ctx) {
  const costs = c.side.zones.hand.map((h) => c.info(h.no)).filter((x) => fxOf(x, "cast").some((f) => f.nullify)).map((x) => x.cast?.gauge ?? 0);
  return costs.length ? Math.min(...costs) : 0;
}

export function choose(all: Found[], c: Ctx): Found | null {
  const ok = all.filter((a) => !a.why && !a.react);
  const { side, turn, foe, plan } = c;
  const v = (a: Found) => plan.value(cardOf(c, a));

  if (turn.phase === "start") {
    // Charge the card it needs least, and draw one in its place.
    if (side.zones.hand.length < 2) return null;
    return ok.filter((a) => a.label === "Charge & draw").sort((a, b) => v(a) - v(b))[0] ?? null;
  }

  if (turn.phase === "main") {
    const keep = reserve(c);
    const fine = (a: Found, counterItself = false) => counterItself || a.next.zones.gauge.length >= Math.min(keep, side.zones.gauge.length);
    // 1. Dig: spells that draw, charge or search come first, so the rest of the turn has more to work with.
    const dig = ok.filter((a) => a.zone === "hand" && a.label.startsWith("Cast") && fxOf(cardOf(c, a), "cast").some((f) => f.draw || f.gauge || f.search || (f.life && side.life <= 6)) && !fxOf(cardOf(c, a), "cast").some((f) => f.nullify))
      .filter((a) => fine(a)).sort((a, b) => v(b) - v(a))[0];
    if (dig) return dig;
    // 2. Build the board: the best monster for each area, in the area players put it in, replacing only a clearly weaker one.
    let best: { a: Found; gain: number } | null = null;
    for (const a of ok) {
      const m = a.zone === "hand" && a.label.match(/^(Buddy call|Call) to (Left|Center|Right)$/);
      if (!m || !fine(a)) continue;
      const lane = m[2].toLowerCase() as Lane, x = cardOf(c, a), here = side.zones[lane][0];
      const gain = plan.value(x) + (plan.lane(x) === lane ? 2 : 0) + (m[1] === "Buddy call" ? 1.5 : 0) - (here ? plan.value(c.info(here.no)) + 3 : 0);
      if (gain > 0.5 && (!best || gain > best.gain)) best = { a, gain };
    }
    if (best) return best.a;
    // 3. An item, if it's better than the one it holds.
    const held = side.zones.item[0];
    const eq = ok.filter((a) => a.zone === "hand" && a.label === "Equip" && fine(a) && v(a) > (held ? plan.value(c.info(held.no)) + 1 : 0)).sort((a, b) => v(b) - v(a))[0];
    return eq ?? null; // everything else stays in hand: cards in hand are options later
  }

  if (turn.phase === "attack") {
    const stand = ok.find((a) => a.label.startsWith("Stand ("));
    if (stand) return stand;
    const attacks = ok.filter((a) => a.attack);
    const power = (a: Found) => a.hit?.power ?? 0;
    const at = (target: string) => attacks.filter((a) => a.hit?.target === target).sort((p, q) => power(p) - power(q));
    const center = foe?.zones.center?.[0];
    if (!center) return at("fighter").at(-1) ?? null; // the way to the fighter is open
    const def = c.info(center.no).defense ?? 0;
    // Break the center with the weakest card that can, so the rest can hit the fighter.
    const one = at("center").find((a) => power(a) >= def);
    if (one) return one;
    // Not alone: start a link attack with the strongest card if two together are enough.
    const linking = all.some((a) => a.label.startsWith("Link attack"));
    if (linking) return at("center").filter((a) => a.label.startsWith("Link attack")).find((a) => power(a) >= def) ?? null;
    const standing = attacks.filter((a) => a.hit?.target === "center");
    const top2 = standing.map(power).sort((p, q) => q - p);
    if (top2.length >= 2 && top2[0] + top2[1] >= def) {
      const first = standing.sort((p, q) => power(q) - power(p))[0];
      return ok.find((a) => a.link && a.zone === first.zone) ?? null;
    }
    // The center can't fall this turn: take out a side monster that can.
    for (const lane of ["left", "right"]) {
      const m = foe?.zones[lane as Zone]?.[0];
      if (m) { const a = at(lane).find((x) => power(x) >= (c.info(m.no).defense ?? 0)); if (a) return a; }
    }
    return null;
  }
  return null;
}

// Whether to answer an attack, and with what: a counter that nullifies it, when the hit matters.
export function defend(answers: Found[], hit: Hit, c: Ctx): Found | null {
  const nullifiers = answers.filter((a) => a.zone === "hand" && (fxOf(cardOf(c, a), "cast").some((f) => f.nullify) || (!cardOf(c, a).fx && /Shield/i.test(cardOf(c, a).name))));
  if (!nullifiers.length) return null;
  const target = hit.target === "fighter" ? null : c.side.zones[hit.target][0];
  const worth = hit.target === "fighter"
    ? hit.critical >= 2 || c.side.life - hit.critical <= 4
    : !!target && (c.info(target.no).defense ?? 0) <= hit.power && c.plan.value(c.info(target.no)) >= 8;
  if (!worth) return null;
  return nullifiers.sort((a, b) => (cardOf(c, a).cast?.gauge ?? 0) - (cardOf(c, b).cast?.gauge ?? 0))[0];
}
