"use client";
import { localStore, useStore } from "@/lib/store";
import { supabase, currentUser } from "@/lib/supabase";

// shortcut: pulls are rolled in the browser and written by the client, so a player could edit their collection; roll on the server before ranked play.
export type Collection = Record<string, number>; // card number -> copies
const EMPTY: Collection = {};
export const collectionStore = localStore<Collection>("kittydecks.collection.v1", EMPTY);

async function push(col: Collection, numbers: string[]) {
  const u = currentUser();
  if (!supabase || !u) return;
  const rows = [...new Set(numbers)].map((n) => ({ user_id: u.id, card_number: n, copies: col[n] }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from("collections").upsert(rows.slice(i, i + 500));
    if (error) console.error("Saving collection failed", error.message);
  }
}

// On sign-in: keep the higher count per card (max, not sum, so a browser that already holds the account's cards doesn't double them).
export async function syncCollection() {
  if (!supabase) return;
  const remote: Collection = {};
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("collections").select("card_number, copies").range(from, from + 999);
    if (error) return console.error("Loading collection failed", error.message);
    for (const r of data) remote[r.card_number] = r.copies;
    if (data.length < 1000) break;
  }
  const local = collectionStore.get();
  const merged = { ...remote };
  const changed = Object.keys(local).filter((n) => local[n] > (remote[n] ?? 0));
  for (const n of changed) merged[n] = local[n];
  collectionStore.set(merged);
  await push(merged, changed);
}

export function useCollection() {
  const col = useStore(collectionStore);
  const add = (numbers: string[]) => {
    const next = { ...collectionStore.get() };
    for (const n of numbers) next[n] = (next[n] ?? 0) + 1;
    collectionStore.set(next);
    void push(next, numbers);
  };
  return { col, add };
}
