// Deck model and rule checks, from the Buddyfight deck building rules:
// 1 flag, 1 buddy (a monster, or a card whose text allows it), 50 or more other cards, at most 4 copies of a card name (the buddy is not counted).
import type { Card } from "@/lib/packs";

export type Deck = { id: string; name: string; flag?: string; buddy?: string; cards: Record<string, number>; updated: number; public?: boolean; art?: Record<string, string> };
export type Check = { ok: boolean; text: string };

// Cards other than monsters whose own text lets them be the buddy (found by scanning every non-monster card's wiki text for this).
const BUDDY_CARDS = new Set([
  'Sky Castle of Drago Phantom Thief, "Lebla Maurice"', "Karma Demonic Sword of the King, Laevateinn Abyss",
  "Immortal Sword, Durandal", "Immortal Sword of the King, Durandal", '"Demonic Descent Sword of the King" Laevateinn',
  'Immortal Sword, Durandal "Re:B"', '"Demonic Descent Sword of the King" Laevateinn "Re:B"',
]);
export const canBeBuddy = (c: Card) => /Monster/.test(c.type) || BUDDY_CARDS.has(c.name);
const worldsOf = (c: Card) => c.world.split("/").map((w) => w.replace(/\[\[|\]\]/g, "").trim()).filter(Boolean);

export function checkDeck(deck: Deck, byNumber: Map<string, Card>): Check[] {
  const flag = deck.flag ? byNumber.get(deck.flag) : undefined;
  const buddy = deck.buddy ? byNumber.get(deck.buddy) : undefined;
  const main = Object.entries(deck.cards).flatMap(([n, k]) => { const c = byNumber.get(n); return c ? [{ c, k }] : []; });
  const total = main.reduce((a, x) => a + x.k, 0);

  const perName = new Map<string, number>();
  for (const { c, k } of main) perName.set(c.name, (perName.get(c.name) ?? 0) + k);
  const over = [...perName].filter(([, k]) => k > 4).map(([n]) => n);

  const checks: Check[] = [
    { ok: !!flag, text: flag ? `Flag: ${flag.name}` : "Choose a flag" },
    { ok: !!buddy && canBeBuddy(buddy), text: buddy ? (canBeBuddy(buddy) ? `Buddy: ${buddy.name}` : `${buddy.name} can't be a buddy`) : "Choose a buddy" },
    { ok: total >= 50, text: `${total} cards in the deck (50 or more)` },
    { ok: over.length === 0, text: over.length ? `More than 4 copies: ${over.join(", ")}` : "No card name over 4 copies" },
    { ok: !main.some(({ c }) => c.type === "Flag" && !/Drei|Lost World/.test(c.name)), text: "No flags in the main deck, except ones that allow it" },
  ];

  // shortcut: only "<X> World" flags are checked, by world name; other flags (Dragon Ein, attribute flags) need their card text.
  const flagWorld = flag?.name.replace(/ \(card\)$/, ""); // wiki names world flags "Dragon World (card)"
  if (flagWorld && / World$/.test(flagWorld)) {
    const off = main.filter(({ c }) => { const w = worldsOf(c); return w.length > 0 && !w.some((x) => x === flagWorld || x === "Generic" || x === "-"); });
    checks.push({ ok: off.length === 0, text: off.length ? `${off.length} card kinds are not ${flagWorld} or Generic` : `All cards fit ${flagWorld}` });
  }
  return checks;
}

// Text format, one line per card: "<copies> <card number> <name>". Flag and buddy lines start with "Flag:" and "Buddy:".
export function exportDeck(deck: Deck, byNumber: Map<string, Card>) {
  const name = (n?: string) => (n ? `${n} ${byNumber.get(n)?.name ?? ""}`.trim() : "");
  return [`Flag: ${name(deck.flag)}`, `Buddy: ${name(deck.buddy)}`,
    ...Object.entries(deck.cards).map(([n, k]) => `${k} ${name(n)}`)].join("\n");
}

export function importDeck(text: string, byNumber: Map<string, Card>): Omit<Deck, "id" | "name" | "updated"> {
  const out: Omit<Deck, "id" | "name" | "updated"> = { cards: {} };
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const special = line.match(/^(Flag|Buddy):\s*(\S+)/i);
    if (special) { if (byNumber.has(special[2])) out[special[1].toLowerCase() as "flag" | "buddy"] = special[2]; continue; }
    const m = line.match(/^(\d+)x?\s+(\S+)/);
    if (m && byNumber.has(m[2])) out.cards[m[2]] = (out.cards[m[2]] ?? 0) + Number(m[1]);
  }
  return out;
}

const TYPE_ORDER = ["Monster", "Impact Monster", "Spell", "Impact", "Item"];
// The deck's cards grouped by type in play order, for the builder and the public deck view.
export function groupDeck(deck: Deck, byNumber: Map<string, Card>) {
  const entries = Object.entries(deck.cards).flatMap(([n, k]) => { const c = byNumber.get(n); return c && k > 0 ? [{ c, k }] : []; });
  const groups = [...TYPE_ORDER, ...new Set(entries.map((e) => e.c.type).filter((t) => !TYPE_ORDER.includes(t)))]
    .map((t) => ({ t, list: entries.filter((e) => e.c.type === t) })).filter((g) => g.list.length);
  return { groups, total: entries.reduce((a, e) => a + e.k, 0) };
}

type Meta = { size?: number; power?: number; k?: string[] };
const OPENING = 6, BY_TURN3 = 9; // opening hand, then one draw a turn (shortcut: ignores Charge & Draw and the first player's skipped draw)
// Chance that at least one of `k` copies is among the first `n` cards of an `N`-card deck.
export const seenChance = (N: number, k: number, n: number) => { let miss = 1; for (let i = 0; i < Math.min(n, N); i++) miss *= Math.max(0, N - k - i) / (N - i); return 1 - miss; };

// Deck statistics from each card's game facts (src/data/meta.json, keyed by card name).
export function deckStats(deck: Deck, byNumber: Map<string, Card>, meta: Record<string, Meta>) {
  const entries = Object.entries(deck.cards).flatMap(([n, k]) => { const c = byNumber.get(n); return c && k > 0 ? [{ c, k, m: meta[c.name] ?? {} }] : []; });
  const total = entries.reduce((a, e) => a + e.k, 0);
  const sizes = [0, 0, 0, 0];
  const keywords = new Map<string, number>();
  let power = 0, powered = 0; // no average cost: meta.json has costs for only some cards
  for (const { c, k, m } of entries) {
    if (/Monster/.test(c.type) && m.size !== undefined) sizes[Math.min(m.size, 3)] += k;
    for (const w of m.k ?? []) keywords.set(w, (keywords.get(w) ?? 0) + k);
    if (m.power !== undefined && /Monster/.test(c.type)) { power += m.power * k; powered += k; }
  }
  const odds = entries.map(({ c, k }) => ({ c, k, opening: seenChance(total, k, OPENING), turn3: seenChance(total, k, BY_TURN3) }))
    .sort((a, b) => b.k - a.k || a.c.name.localeCompare(b.c.name));
  return { total, sizes, keywords: [...keywords].sort((a, b) => b[1] - a[1]),
    avgPower: powered ? power / powered : 0, odds };
}
