"use client";
import { localStore, useStore } from "@/lib/store";
import { supabase, currentUser } from "@/lib/supabase";
import type { Pulled } from "@/lib/packs";

// Signed in: the account's collection lives on the server, which alone adds cards; this store is its local copy.
// Signed out: the collection lives only in this browser.
export type Collection = Record<string, number>; // card number -> copies
const EMPTY: Collection = {};
export const collectionStore = localStore<Collection>("kittydecks.collection.v1", EMPTY);

const addLocal = (numbers: string[]) => {
  const next = { ...collectionStore.get() };
  for (const n of numbers) next[n] = (next[n] ?? 0) + 1;
  collectionStore.set(next);
};

// On sign-in, load the account's collection. Cards opened while signed out stay with the browser and aren't uploaded,
// since the server can't tell real pulls from edited ones.
export async function syncCollection() {
  if (!supabase || !currentUser()) return;
  const remote: Collection = {};
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("collections").select("card_number, copies").range(from, from + 999);
    if (error) return console.error("Loading collection failed", error.message);
    for (const r of data) remote[r.card_number] = r.copies;
    if (data.length < 1000) break;
  }
  collectionStore.set(remote);
}

// Calls a KittyDecks server route as the signed-in player; returns the JSON body or throws its error message.
export async function callServer<T>(path: string, body: object): Promise<T> {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error ?? `Request failed (${r.status})`);
  return json as T;
}

export async function openBoxOnServer(set: string) {
  const { box } = await callServer<{ box: Pulled[][] }>("/api/open", { set });
  addLocal(box.flat().map((c) => c.number));
  return box;
}

export function useCollection() {
  const col = useStore(collectionStore);
  // Only for players who aren't signed in; signed-in pulls come from the server.
  const add = (numbers: string[]) => addLocal(numbers);
  return { col, add };
}
