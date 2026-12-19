// Card printings on the Buddyfight Wiki and their pictures. Shared by scripts/build-images.mjs and the deck builder's art picker.
import type { Card } from "./packs.ts";

export const WIKI_IMAGES = "https://static.wikia.nocookie.net/buddyfight/images/";
export type Printing = { no: string; rarity: string };

// Printings listed in a card page's |setN= fields: "BT01/0001 (RRR) - BT01/S001 (SP)".
export const printingsOf = (wikitext: string): Printing[] => [...wikitext.matchAll(/\|\s*set\d+\s*=([^\n]*)/g)].flatMap((m) =>
  [...m[1].matchAll(/([A-Z0-9][A-Za-z0-9-]*\/[A-Z]{0,3}\d+[A-Z]{0,3})\s*(?:\(([^)]+)\))?/g)].map((x) => ({ no: x[1], rarity: (x[2] ?? "").trim() })));

// The wiki names a printing's picture after its card code: BT01/0001 → BT01-0001EN.png (or without EN, or .jpg).
export const filesFor = (no: string) => { const b = no.replace(/\//g, "-"); return b.endsWith("EN") ? [`${b}.png`, `${b}.jpg`] : [`${b}EN.png`, `${b}.png`, `${b}EN.jpg`, `${b}.jpg`]; };

// The picture a deck chose for this card; only wiki image links are used, so a shared deck can't point anywhere else.
export const withArt = <T extends Card>(c: T, art?: Record<string, string>): T => {
  const u = art?.[c.number];
  return u?.startsWith(WIKI_IMAGES) ? { ...c, img: u, spImg: undefined } : c;
};
