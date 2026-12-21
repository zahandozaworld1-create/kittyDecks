import setsJson from "@/data/sets.json";
import cardsJson from "@/data/cards.json";
import startersJson from "@/data/starters.json";
import imagesJson from "@/data/images.json";
import bannersJson from "@/data/banners.json";
import type { Card, Kind } from "@/lib/packs";

export type SetInfo = { id: string; code: string; name: string; kind: Kind; lang: "EN" | "JP"; wiki: string; cardCount: number };
// Sets with kind "none" (S-SS01A Buddy Ragnarok) have their cards on the site but no pack opening.
const allSets = setsJson as (Omit<SetInfo, "kind"> & { kind: Kind | "none" })[];
export const sets = allSets.filter((s): s is SetInfo => s.kind !== "none");
export type Starter = { id: string; name: string; wiki: string; world: string; flag: string; buddy: string; cards: Record<string, number>; list: Card[] };
// The original Trial Decks: the real game's starter decks, and where players got their first flag.
export const starters = startersJson as unknown as Starter[];
// Card pictures on the Buddyfight Wiki, linked from its image server and never resized: each printing's own picture
// (so reprints show their set's art), else the card page's main one; spImg is the same set's SP printing.
const IMAGES = imagesJson as Record<"no" | "sp" | "name", Record<string, string>>;
const url = (p?: string) => (p ? `https://static.wikia.nocookie.net/buddyfight/images/${p.replace("@", "/revision/latest?cb=")}` : undefined);
export const cards: Card[] = [...(cardsJson as Card[]), ...starters.flatMap((s) => s.list)]
  .map((c) => ({ ...c, img: url(IMAGES.no[c.number] ?? IMAGES.name[c.name]), spImg: url(IMAGES.sp[c.number]) }));
// Booster sets plus the Trial Decks, for the card list's set filter.
export const setOptions = [...allSets, ...starters.map((s) => ({ id: s.id, code: s.id, name: `${s.name} (Trial Deck)` }))];
export const setById = (id: string) => sets.find((s) => s.id === id);
export const cardsOf = (id: string) => cards.filter((c) => c.set === id);

export const SERIES: { name: string; test: (s: SetInfo) => boolean }[] = [
  { name: "Original", test: (s) => /^(BT|EB|CP)/.test(s.code) },
  { name: "Hundred", test: (s) => s.code.startsWith("H-") },
  { name: "D", test: (s) => s.code.startsWith("D-") },
  { name: "X", test: (s) => s.code.startsWith("X-") },
  { name: "X2", test: (s) => s.code.startsWith("X2-") },
  { name: "Ace", test: (s) => s.code.startsWith("S-") && !s.code.startsWith("S-UB-C") },
  { name: "Crossover", test: (s) => s.code.startsWith("S-UB-C") },
];

// Each set's banner: its logo on the Buddyfight Wiki (see scripts/build-banners.mjs), linked unchanged.
export const bannerOf = (id: string) => (bannersJson as Record<string, { url: string; w: number; h: number }>)[id];
