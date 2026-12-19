"use client";
import { localStore, useStore } from "@/lib/store";

// shortcut: the collection lives in this browser's localStorage; move it to Supabase with accounts (plan step 4-5).
export type Collection = Record<string, number>; // card number -> copies
const EMPTY: Collection = {};
const store = localStore<Collection>("kittydecks.collection.v1", EMPTY);

export function useCollection() {
  const col = useStore(store);
  const add = (numbers: string[]) => {
    const next = { ...store.get() };
    for (const n of numbers) next[n] = (next[n] ?? 0) + 1;
    store.set(next);
  };
  return { col, add };
}
