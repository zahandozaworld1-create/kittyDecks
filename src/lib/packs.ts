// Pack and box generation. Pure functions: pass in the set's cards and a random source.
export type Card = { set: string; number: string; name: string; type: string; world: string; rarity: string; alt?: string[]; wiki: string; img?: string; spImg?: string };
export type Pulled = Card & { foil?: boolean; sp?: boolean };
// Collection keys for pulled cards: the card number, plus "<number>#SP" for an SP pull, which unlocks its SP art.
export const SP_KEY = (no: string) => `${no}#SP`;
export const pulledKeys = (cards: Pulled[]) => cards.flatMap((c) => (c.sp ? [c.number, SP_KEY(c.number)] : [c.number]));
export type Kind =
  | "booster-early" | "booster" | "booster-hundred" | "booster-d" | "booster-secret" | "compilation" | "climax"
  | "extra-early" | "extra" | "character" | "ultimate";

type Profile = {
  packs: number; // packs per box
  top: Record<string, number>; // the guaranteed best card of each pack, counted per box (sums to packs)
  fill: string[]; // rarities of the other cards in a pack
  chase: { pool: string[]; chance: number }[]; // per box: replaces one pack's best card
  secretPack?: number; // chance per box of one Secret Pack (every card a different Secret of one variant) replacing a normal pack
  extraSecret?: number; // chance per box of a second Secret Pack, when the first is guaranteed
  foil?: number; // chance per pack that one filler card is a parallel foil
  noTwoRRR?: boolean;
  estimates: string; // what in this profile is not from a published source
};

const CHASE_SPECIAL = ["AR", "ER", "SR", "PR", "PREMIUM RARE", "INFINITE RARE", "CR", "FR"];

export const PROFILES: Record<Kind, Profile> = {
  "booster-early": { packs: 30, top: { RRR: 2, RR: 6, R: 22 }, fill: ["U", "C", "C", "C"],
    chase: [{ pool: ["SP"], chance: 4 / 16 }, { pool: ["BR"], chance: 1 / 16 }], estimates: "U and C mix per pack" },
  booster: { packs: 30, top: { RRR: 3, RR: 5, R: 22 }, fill: ["U", "C", "C", "C"], foil: 6 / 30,
    chase: [{ pool: ["SP"], chance: 4 / 16 }, { pool: ["BR"], chance: 1 / 16 }], estimates: "U and C mix per pack" },
  "booster-hundred": { packs: 30, top: { RRR: 3, RR: 5, R: 22 }, fill: ["U", "C", "C", "C"], foil: 6 / 30, secretPack: 3 / 16,
    chase: [{ pool: ["SP"], chance: 2 / 16 }, { pool: ["BR"], chance: 1 / 16 }], estimates: "RRR and RR per box, U and C mix" },
  // D-BT04 wiki: "Guaranteed 1 Buddy Rare, Special Parallel or Secret Pack per box."
  "booster-d": { packs: 30, top: { RRR: 3, RR: 5, R: 22 }, fill: ["U", "C", "C", "C"], foil: 6 / 30, secretPack: 1 / 3,
    chase: [{ pool: ["SP"], chance: 1 / 3 }, { pool: ["BR"], chance: 1 / 3 }],
    estimates: "RRR and RR per box, the split between BR, SP and Secret Pack, U and C mix" },
  // X-BT01 onward: "One Secret Pack is guaranteed per box."
  "booster-secret": { packs: 30, top: { RRR: 3, RR: 5, R: 22 }, fill: ["U", "C", "C", "C"], foil: 6 / 30, secretPack: 1, extraSecret: 1 / 16,
    chase: [{ pool: ["SP"], chance: 2 / 16 }, { pool: ["BR"], chance: 2 / 16 }, { pool: CHASE_SPECIAL, chance: 1 }],
    estimates: "RRR and RR per box, SP and BR rates, second Secret Pack rate, U and C mix" },
  // Alternative sets: 1 Secret Pack plus a bonus slot (BR, SP, RRR or another Secret Pack); X-CBT: "some even have two".
  compilation: { packs: 30, top: { RRR: 3, RR: 5, R: 22 }, fill: ["U", "C", "C", "C"], foil: 6 / 30, secretPack: 1, extraSecret: 1 / 4,
    chase: [{ pool: ["SP"], chance: 2 / 16 }, { pool: ["BR"], chance: 2 / 16 }, { pool: CHASE_SPECIAL, chance: 0.25 }],
    estimates: "box size, RRR and RR per box, SP and BR rates, second Secret Pack rate" },
  climax: { packs: 30, top: { RRR: 3, RR: 5, R: 22 }, fill: ["U", "C", "C", "C"], foil: 6 / 30, secretPack: 1, extraSecret: 1 / 16,
    chase: [{ pool: ["SP"], chance: 2 / 16 }, { pool: ["BR"], chance: 2 / 16 }, { pool: CHASE_SPECIAL, chance: 0.1 }],
    estimates: "box size, RRR and RR per box, SP and BR rates, second Secret Pack rate" },
  "extra-early": { packs: 15, top: { RRR: 2, RR: 4, R: 9 }, fill: ["U", "C", "C", "C"],
    chase: [{ pool: ["SP"], chance: 0.25 }, { pool: ["BR"], chance: 0.1 }], estimates: "RRR and RR per box, SP and BR rates" },
  extra: { packs: 15, top: { RRR: 2, RR: 4, R: 9 }, fill: ["R", "U", "U", "U", "U"], foil: 0.2,
    chase: [{ pool: ["SP"], chance: 0.2 }, { pool: ["BR"], chance: 0.1 }, { pool: ["SECRET"], chance: 0.3 }],
    estimates: "RRR and RR per box, SP, BR and Secret rates" },
  character: { packs: 30, top: { RRR: 4, RR: 8, R: 18 }, fill: ["U", "C"], foil: 0.2, secretPack: 1, extraSecret: 1 / 16,
    chase: [{ pool: ["SP"], chance: 0.25 }, { pool: ["BR"], chance: 0.1 }], estimates: "RRR and RR per box, SP and BR rates, second Secret Pack rate" },
  ultimate: { packs: 10, top: { RRR: 2, RR: 8 }, fill: ["R", "R", "U", "U", "U", "U"], foil: 0.3, noTwoRRR: true,
    chase: [{ pool: ["SP"], chance: 0.4 }, { pool: ["BR"], chance: 0.2 }, { pool: CHASE_SPECIAL, chance: 0.3 }],
    estimates: "packs per box, RRR and RR per box, SP, BR, SR and other chase rates" },
};

// shortcut: card falls back to the next lower rarity when a set has none of the asked one; fine for sets missing C or U.
const FALLBACK = ["C", "U", "R", "RR", "RRR"];

export function poolsOf(cards: Card[]) {
  const pools: Record<string, Card[]> = {};
  for (const c of cards) (pools[c.rarity] ??= []).push(c);
  // Cards marked "RRR+SP" also count as SP cards.
  for (const c of cards) if (c.alt?.includes("SP") && c.rarity !== "SP") (pools.SP ??= []).push(c);
  return pools;
}

const pick = <T,>(a: T[], rnd: () => number) => a[Math.floor(rnd() * a.length)];

function draw(pools: Record<string, Card[]>, rarity: string, rnd: () => number): Card {
  let i = FALLBACK.indexOf(rarity);
  let r = rarity;
  while (!pools[r]?.length) {
    if (i < 0 || i >= FALLBACK.length - 1) r = Object.keys(pools)[0];
    else r = FALLBACK[++i];
    if (pools[r]?.length) break;
  }
  return pick(pools[r], rnd);
}

function shuffle<T>(a: T[], rnd: () => number) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Sets whose wiki page names a variant count that differs from "Secrets / pack size".
const VARIANTS: Record<string, number> = { "D-CBT": 4 };

// A set's Secret Pack variants: its Secret cards in runs of card numbers (the wiki lists each variant together,
// e.g. S-BT01's 15 Secrets are 5 Gargantua, 5 Star Dragon and 5 Ancient World cards). Runs go by number, so a card missing from the data leaves a gap.
export function secretVariants(secrets: Card[], size: number, set = ""): Card[][] {
  const no = (c: Card) => Number(c.number.match(/(\d+)\D*$/)?.[1] ?? NaN);
  const nums = secrets.map(no).filter((n) => !isNaN(n));
  if (!nums.length) return secrets.length ? [secrets] : [];
  const first = Math.min(...nums);
  const range = Math.max(...nums) - first + 1;
  const v = VARIANTS[set] ?? Math.max(1, Math.round(secrets.length / size));
  const per = Math.min(size, Math.ceil(range / v)); // runs of a pack's size; leftovers join the last variant
  const groups: Record<number, Card[]> = {};
  // D-CBT's flag cards are numbered ★☆☆☆ … ☆☆☆★: the star's place names their variant.
  for (const c of secrets) (groups[isNaN(no(c)) ? Math.max(0, c.number.indexOf("★") - c.number.indexOf("/") - 1) : Math.min(v - 1, Math.floor((no(c) - first) / per))] ??= []).push(c);
  return Object.values(groups);
}
export const isSecretPack = (pack: Pulled[]) => pack.length > 0 && pack.every((c) => c.rarity === "SECRET");

export function openBox(cards: Card[], kind: Kind, rnd: () => number = Math.random): Pulled[][] {
  const p = PROFILES[kind];
  const pools = poolsOf(cards);
  const tops = shuffle(Object.entries(p.top).flatMap(([r, n]) => Array(n).fill(r) as string[]), rnd);
  const packs: Pulled[][] = tops.map((r) => {
    const pack: Pulled[] = [draw(pools, r, rnd)];
    for (const f of p.fill) {
      // Ultimate Boosters never hold two RRR, so a filler R never upgrades.
      pack.push({ ...draw(pools, f, rnd) });
    }
    if (p.foil && rnd() < p.foil) { const k = 1 + Math.floor(rnd() * p.fill.length); pack[k] = { ...pack[k], foil: true }; }
    return pack;
  });
  for (const c of p.chase) {
    const pool = c.pool.flatMap((r) => pools[r] ?? []);
    if (pool.length && rnd() < c.chance) {
      const k = Math.floor(rnd() * packs.length);
      const card = pick(pool, rnd);
      packs[k][0] = { ...card, sp: c.pool.includes("SP") || undefined };
    }
  }
  const variants = secretVariants(pools.SECRET ?? [], 1 + p.fill.length, cards[0]?.set);
  if (p.secretPack && variants.length && rnd() < p.secretPack) {
    const n = p.extraSecret && rnd() < p.extraSecret ? 2 : 1;
    const ks = shuffle(packs.map((_, i) => i), rnd).slice(0, n);
    for (const k of ks) packs[k] = shuffle([...pick(variants, rnd)], rnd).slice(0, 1 + p.fill.length).map((c) => ({ ...c }));
  }
  return packs;
}

// Small seeded random source, so tests and replays give the same boxes.
export function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Rarities from rarest to most common, for summaries.
export const RARITY_ORDER = ["SECRET", "BR", "SP", "AR", "ER", "SR", "PR", "PREMIUM RARE", "INFINITE RARE", "CR", "FR", "RRR", "RR", "R", "U", "C"];
export const rarityOf = (c: Pulled) => (c.sp ? "SP" : c.rarity);

// Pull rates measured by opening many boxes with the same odds as the pack opener (so every set's own rules count).
export function boxStats(cards: Card[], kind: Kind, boxes = 2000, rnd = seeded(1)) {
  const total: Record<string, number> = {}, any: Record<string, number> = {}, perCard = new Map<string, { card: Card; sp: boolean; boxes: number }>();
  let secretPacks = 0;
  for (let b = 0; b < boxes; b++) {
    const box = openBox(cards, kind, rnd);
    secretPacks += box.filter(isSecretPack).length;
    const seen = new Set<string>(), cardsSeen = new Set<string>();
    for (const c of box.flat()) {
      const r = rarityOf(c);
      total[r] = (total[r] ?? 0) + 1;
      seen.add(r);
      const key = c.sp ? SP_KEY(c.number) : c.number;
      if (!cardsSeen.has(key)) { cardsSeen.add(key); const e = perCard.get(key) ?? { card: c, sp: !!c.sp, boxes: 0 }; e.boxes++; perCard.set(key, e); }
    }
    for (const r of seen) any[r] = (any[r] ?? 0) + 1;
  }
  const rows = RARITY_ORDER.filter((r) => total[r]).map((r) => ({ rarity: r, perBox: total[r] / boxes, chance: any[r] / boxes }));
  // Chase cards: the rarest single cards, by the share of boxes holding at least one copy (cards never pulled in the run count as 0).
  // An SP card, or the SP version of a card that has one, is pulled with the sp flag. Rarities no pack holds (promo, "?") are left out.
  const all = [...cards.map((c) => ({ card: c, sp: c.rarity === "SP" })), ...cards.filter((c) => c.alt?.includes("SP") && c.rarity !== "SP").map((c) => ({ card: c, sp: true }))]
    .filter((x) => total[x.sp ? "SP" : x.card.rarity]);
  const chase = all.map((x) => ({ ...x, chance: (perCard.get(x.sp ? SP_KEY(x.card.number) : x.card.number)?.boxes ?? 0) / boxes }))
    .sort((a, b) => a.chance - b.chance || RARITY_ORDER.indexOf(a.card.rarity) - RARITY_ORDER.indexOf(b.card.rarity)).slice(0, 10);
  return { boxes, rows, secretPacks: secretPacks / boxes, chase };
}

// How much of a set a collection holds: distinct cards owned, and SP arts owned where the set has them.
export function setProgress(cards: Card[], col: Record<string, number>) {
  const nos = [...new Set(cards.map((c) => c.number))];
  const sps = [...new Set(cards.filter((c) => c.rarity === "SP" || c.spImg).map((c) => c.number))];
  return { have: nos.filter((n) => col[n]).length, total: nos.length, spHave: sps.filter((n) => col[SP_KEY(n)]).length, spTotal: sps.length };
}
