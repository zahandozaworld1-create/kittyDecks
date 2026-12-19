// Deck model and rule checks, from the Buddyfight deck building rules:
// 1 flag, 1 buddy monster, 50 or more other cards, at most 4 copies of a card name (the buddy is not counted).
import type { Card } from "@/lib/packs";

export type Deck = { id: string; name: string; flag?: string; buddy?: string; cards: Record<string, number>; updated: number; public?: boolean; art?: Record<string, string> };
export type Check = { ok: boolean; text: string };

const isMonster = (c: Card) => /Monster/.test(c.type);
const worldsOf = (c: Card) => c.world.split("/").map((w) => w.replace(/\[\[|\]\]/g, "").trim()).filter(Boolean);

export function checkDeck(deck: Deck, byNumber: Map<string, Card>, owned?: Record<string, number>): Check[] {
  const flag = deck.flag ? byNumber.get(deck.flag) : undefined;
  const buddy = deck.buddy ? byNumber.get(deck.buddy) : undefined;
  const main = Object.entries(deck.cards).flatMap(([n, k]) => { const c = byNumber.get(n); return c ? [{ c, k }] : []; });
  const total = main.reduce((a, x) => a + x.k, 0);

  const perName = new Map<string, number>();
  for (const { c, k } of main) perName.set(c.name, (perName.get(c.name) ?? 0) + k);
  const over = [...perName].filter(([, k]) => k > 4).map(([n]) => n);

  const checks: Check[] = [
    { ok: !!flag, text: flag ? `Flag: ${flag.name}` : "Choose a flag" },
    { ok: !!buddy && isMonster(buddy), text: buddy ? (isMonster(buddy) ? `Buddy: ${buddy.name}` : `${buddy.name} is not a monster`) : "Choose a buddy monster" },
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
  if (owned) {
    const need: Record<string, number> = { ...deck.cards };
    for (const n of [deck.flag, deck.buddy]) if (n) need[n] = (need[n] ?? 0) + 1;
    const missing = Object.entries(need).reduce((a, [n, k]) => a + Math.max(0, k - (owned[n] ?? 0)), 0);
    checks.push({ ok: missing === 0, text: missing ? `${missing} cards not in your collection yet` : "You own every card" });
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
