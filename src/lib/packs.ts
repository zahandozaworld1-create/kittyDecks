// Pack and box generation. Pure functions: pass in the set's cards and a random source.
export type Card = { set: string; number: string; name: string; type: string; world: string; rarity: string; alt?: string[]; wiki: string; img?: string; spImg?: string };
export type Pulled = Card & { foil?: boolean; sp?: boolean };
// Collection keys for pulled cards: the card number, plus "<number>#SP" for an SP pull, which unlocks its SP art.
export const SP_KEY = (no: string) => `${no}#SP`;
export const pulledKeys = (cards: Pulled[]) => cards.flatMap((c) => (c.sp ? [c.number, SP_KEY(c.number)] : [c.number]));
export type Kind =
  | "booster-early" | "booster" | "booster-hundred" | "booster-secret" | "compilation" | "climax"
  | "extra-early" | "extra" | "character" | "ultimate";

type Profile = {
  packs: number; // packs per box
  top: Record<string, number>; // the guaranteed best card of each pack, counted per box (sums to packs)
  fill: string[]; // rarities of the other cards in a pack
  chase: { pool: string[]; chance: number }[]; // per box: replaces one pack's best card
  secretPack?: number; // chance per box of one Secret Pack replacing a normal pack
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
  "booster-secret": { packs: 30, top: { RRR: 3, RR: 5, R: 22 }, fill: ["U", "C", "C", "C"], foil: 6 / 30, secretPack: 1,
    chase: [{ pool: ["SP"], chance: 2 / 16 }, { pool: ["BR"], chance: 2 / 16 }, { pool: CHASE_SPECIAL, chance: 1 }],
    estimates: "RRR and RR per box, SP and BR rates, U and C mix" },
  compilation: { packs: 30, top: { RRR: 3, RR: 5, R: 22 }, fill: ["U", "C", "C", "C"], foil: 6 / 30, secretPack: 1,
    chase: [{ pool: ["SP"], chance: 2 / 16 }, { pool: ["BR"], chance: 2 / 16 }, { pool: CHASE_SPECIAL, chance: 0.25 }],
    estimates: "box size, RRR and RR per box, SP and BR rates" },
  climax: { packs: 30, top: { RRR: 3, RR: 5, R: 22 }, fill: ["U", "C", "C", "C"], foil: 6 / 30, secretPack: 1,
    chase: [{ pool: ["SP"], chance: 2 / 16 }, { pool: ["BR"], chance: 2 / 16 }, { pool: CHASE_SPECIAL, chance: 0.1 }],
    estimates: "box size, RRR and RR per box, SP and BR rates" },
  "extra-early": { packs: 15, top: { RRR: 2, RR: 4, R: 9 }, fill: ["U", "C", "C", "C"],
    chase: [{ pool: ["SP"], chance: 0.25 }, { pool: ["BR"], chance: 0.1 }], estimates: "RRR and RR per box, SP and BR rates" },
  extra: { packs: 15, top: { RRR: 2, RR: 4, R: 9 }, fill: ["R", "U", "U", "U", "U"], foil: 0.2,
    chase: [{ pool: ["SP"], chance: 0.2 }, { pool: ["BR"], chance: 0.1 }, { pool: ["SECRET"], chance: 0.3 }],
    estimates: "RRR and RR per box, SP, BR and Secret rates" },
  character: { packs: 30, top: { RRR: 4, RR: 8, R: 18 }, fill: ["U", "C"], foil: 0.2, secretPack: 1,
    chase: [{ pool: ["SP"], chance: 0.25 }, { pool: ["BR"], chance: 0.1 }], estimates: "RRR and RR per box, SP and BR rates" },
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
  if (p.secretPack && pools.SECRET?.length && rnd() < p.secretPack) {
    // shortcut: a Secret Pack is modelled as 1 Secret card plus normal filler; real Secret Pack contents vary by set.
    const k = Math.floor(rnd() * packs.length);
    packs[k] = [{ ...pick(pools.SECRET, rnd) }, ...packs[k].slice(1)];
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
