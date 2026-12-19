"use client";
import type { Deck } from "@/lib/deck";
import { localStore, useStore } from "@/lib/store";
import { supabase, currentUser } from "@/lib/supabase";

const NONE: Deck[] = [];
export const decksStore = localStore<Deck[]>("kittydecks.decks.v1", NONE);

export type Row = { id: string; user_id: string; name: string; flag: string | null; buddy: string | null; cards: Record<string, number>; public: boolean; updated_at: string; art?: Record<string, string> };
const toRow = (d: Deck, user_id: string): Row => ({ id: d.id, user_id, name: d.name.trim() || "Untitled deck", flag: d.flag ?? null, buddy: d.buddy ?? null, cards: d.cards, art: d.art ?? {}, public: !!d.public, updated_at: new Date(d.updated).toISOString() });
export const fromRow = (r: Row): Deck => ({ id: r.id, name: r.name, flag: r.flag ?? undefined, buddy: r.buddy ?? undefined, cards: r.cards, art: r.art ?? {}, public: r.public, updated: Date.parse(r.updated_at) });

async function upsert(ds: Deck[]) {
  const u = currentUser();
  if (!supabase || !u || !ds.length) return;
  const { error } = await supabase.from("decks").upsert(ds.map((d) => toRow(d, u.id)));
  if (error) console.error("Saving deck failed", error.message);
}

// On sign-in: union of this browser's and the account's decks, the newer copy of each id wins.
// shortcut: a deck deleted on another device comes back if this browser still has it; add tombstones if that bites.
export async function syncDecks() {
  const u = currentUser();
  if (!supabase || !u) return;
  const { data, error } = await supabase.from("decks").select("*").eq("user_id", u.id);
  if (error) return console.error("Loading decks failed", error.message);
  const byId = new Map((data as Row[]).map((r) => [r.id, fromRow(r)]));
  const newer = decksStore.get().filter((d) => (byId.get(d.id)?.updated ?? -1) < d.updated);
  for (const d of newer) byId.set(d.id, d);
  decksStore.set([...byId.values()].sort((a, b) => b.updated - a.updated));
  await upsert(newer);
}

export function useDecks() {
  const decks = useStore(decksStore);
  const save = (d: Deck) => {
    const saved = { ...d, updated: Date.now() };
    decksStore.set([saved, ...decksStore.get().filter((x) => x.id !== d.id)]);
    void upsert([saved]);
  };
  const remove = (id: string) => {
    decksStore.set(decksStore.get().filter((x) => x.id !== id));
    if (supabase && currentUser()) void supabase.from("decks").delete().eq("id", id).then(({ error }) => error && console.error("Deleting deck failed", error.message));
  };
  return { decks, save, remove };
}
