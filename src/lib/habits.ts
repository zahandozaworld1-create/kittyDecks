// How players play each deck, learned from real games and used by the computer when it plays that deck.
// Every move a person makes is counted three ways: for that exact deck, for all decks with the same flag, and for the card everywhere.
import type { Side, Zone } from "./game.ts";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Act = "call" | "buddy" | "equip" | "cast" | "counter" | "charge" | "attack";
export type Habit = { deck: string; card: string; act: Act; lane: string; turn: number; n: number };

// One deck's identity: its flag, buddy and every card in it, in any order. A deck's cards stay the same all game,
// wherever they are, so this can be read straight from a side. Copies of a deck share it, so they share what is learned.
export function deckKey(s: Side): string {
  const all = (Object.keys(s.zones) as Zone[]).flatMap((z) => s.zones[z].map((c) => c.no)).sort().join(",");
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < all.length; i++) { h ^= all.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `d:${(h >>> 0).toString(36)}`;
}
export const flagKey = (s: Side) => `f:${s.zones.flag[0]?.no ?? "none"}`;

// The player's own turn count (1, 2, 3...), capped: by turn 6 the game has settled.
export const ownTurn = (n: number) => Math.min(6, Math.ceil(n / 2));

// What a rules action label (rules.ts) says about the move, for counting.
export function habitOf(label: string, counter = false): { act: Act; lane: string } | null {
  let m;
  if ((m = label.match(/^Buddy call to (Left|Center|Right)/))) return { act: "buddy", lane: m[1].toLowerCase() };
  if ((m = label.match(/^Call to (Left|Center|Right)/))) return { act: "call", lane: m[1].toLowerCase() };
  if (label.startsWith("Equip")) return { act: "equip", lane: "item" };
  if (label.startsWith("Cast")) return { act: counter ? "counter" : "cast", lane: "" };
  if (label === "Charge & draw") return { act: "charge", lane: "" };
  if ((m = label.match(/^(?:Link attack|Attack) (Left|Center|Right|fighter)/))) return { act: "attack", lane: m[1].toLowerCase() };
  return null;
}

// Collects one player's moves and sends them in batches.
export function recorder(db: SupabaseClient | null) {
  let rows: Habit[] = [];
  const flush = () => {
    if (!db || !rows.length) return;
    const batch = rows; rows = [];
    // Several moves of the same kind add up into one row.
    const sum = new Map<string, Habit>();
    for (const r of batch) { const k = [r.deck, r.card, r.act, r.lane, r.turn].join("|"); const s = sum.get(k); if (s) s.n += r.n; else sum.set(k, { ...r }); }
    void db.rpc("learn", { p: [...sum.values()].slice(0, 300) }).then(({ error }) => { if (error) console.warn("learn", error.message); });
  };
  return {
    add(side: Side, card: string, label: string, n: number, counter = false) {
      const h = habitOf(label, counter);
      if (!h) return;
      const turn = ownTurn(n);
      for (const deck of [deckKey(side), flagKey(side), "*"]) rows.push({ deck, card, ...h, turn, n: 1 });
      if (rows.length >= 45) flush();
    },
    flush,
  };
}

// What players did with a deck's cards: its own rows, its flag's, and every deck's.
export async function loadHabits(db: SupabaseClient | null, side: Side, names: string[]): Promise<Habit[]> {
  if (!db) return [];
  const { data, error } = await db.from("habits").select("deck, card, act, lane, turn, n")
    .in("deck", [deckKey(side), flagKey(side), "*"]).in("card", names.slice(0, 120)).limit(3000);
  if (error) { console.warn("habits", error.message); return []; }
  return data as Habit[];
}
