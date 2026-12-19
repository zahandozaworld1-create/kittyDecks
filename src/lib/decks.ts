"use client";
import type { Deck } from "@/lib/deck";
import { localStore, useStore } from "@/lib/store";

// shortcut: decks live in this browser's localStorage; move to Supabase with accounts and public decks.
const NONE: Deck[] = [];
const store = localStore<Deck[]>("kittydecks.decks.v1", NONE);

export function useDecks() {
  const decks = useStore(store);
  const save = (d: Deck) => store.set([{ ...d, updated: Date.now() }, ...store.get().filter((x) => x.id !== d.id)]);
  const remove = (id: string) => store.set(store.get().filter((x) => x.id !== id));
  return { decks, save, remove };
}
