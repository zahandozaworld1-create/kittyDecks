import setsJson from "@/data/sets.json";
import cardsJson from "@/data/cards.json";
import type { Card, Kind } from "@/lib/packs";

export type SetInfo = { id: string; code: string; name: string; kind: Kind; lang: "EN" | "JP"; wiki: string; cardCount: number };
export const sets = setsJson as SetInfo[];
export const cards = cardsJson as Card[];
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
