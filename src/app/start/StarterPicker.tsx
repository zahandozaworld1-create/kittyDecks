"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Starter } from "@/lib/data";
import { useState } from "react";
import { callServer, syncCollection, useCollection } from "@/lib/collection";
import { useUser } from "@/lib/supabase";
import { useDecks } from "@/lib/decks";
import { localStore, useStore } from "@/lib/store";
import { worldColor } from "@/lib/worlds";

// Signed-in players get one starter per account (checked on the server); guests one per browser.
const newId = () => Math.random().toString(36).slice(2, 10);
const claimed = localStore<{ id: string; deck: string; user?: string } | null>("kittydecks.starter.v1", null);

export function StarterPicker({ starters }: { starters: (Omit<Starter, "list"> & { buddyName: string; flagName: string })[] }) {
  const saved = useStore(claimed);
  const { add } = useCollection();
  const { save } = useDecks();
  const router = useRouter();

  const user = useUser();
  const [error, setError] = useState("");
  // A claim made as a guest doesn't count for an account, and the other way round.
  const mine = saved && (saved.user ?? null) === (user?.id ?? null) ? saved : null;

  const claim = async (s: (typeof starters)[number]) => {
    if (mine || !confirm(`Take ${s.name} as your free starter? You can only pick one.`)) return;
    const id = newId();
    setError("");
    if (user) {
      // The account's one starter is recorded and its cards added on the server.
      try { await callServer("/api/starter", { id: s.id }); } catch (e) { return setError((e as Error).message); }
      await syncCollection();
    } else add([s.flag, s.buddy, ...Object.entries(s.cards).flatMap(([n, k]) => Array<string>(k).fill(n))]);
    save({ id, name: `${s.name} (starter)`, flag: s.flag, buddy: s.buddy, cards: s.cards, updated: 0 });
    claimed.set({ id: s.id, deck: id, user: user?.id });
    router.push(`/decks/build#${id}`);
  };

  return (
    <div className="space-y-3">
      {mine && (
        <p role="status" className="rounded-lg border border-emerald-700 bg-emerald-950/40 p-3 text-sm text-emerald-200">
          You picked {starters.find((s) => s.id === mine.id)?.name}. Its cards are in your collection.{" "}
          <Link href={`/decks/build#${mine.deck}`} className="underline">Open the deck</Link> or <Link href="/play" className="underline">play a game</Link>.
        </p>
      )}
      {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {starters.map((s) => (
          <li key={s.id} className="flex flex-col rounded-xl border-2 bg-zinc-900 p-3" style={{ borderColor: worldColor(s.world) }}>
            <div className="text-xs text-zinc-400">{s.id} · {s.world}</div>
            <div className="text-lg font-semibold">{s.name}</div>
            <div className="mb-3 text-sm text-zinc-400">Buddy: {s.buddyName}<br />{Object.values(s.cards).reduce((a, b) => a + b, 0)} cards + {s.flagName.replace(/ \(card\)$/, "")} flag</div>
            <div className="mt-auto flex items-center gap-3">
              <button disabled={!!mine} onClick={() => claim(s)}
                className="rounded-lg bg-amber-400 px-3 py-1.5 text-sm font-semibold text-black hover:bg-amber-300 disabled:opacity-40">
                {mine?.id === s.id ? "Your starter" : "Take this deck"}
              </button>
              <a href={s.wiki} target="_blank" rel="noreferrer" className="text-xs text-zinc-400 hover:text-white">Card list on the wiki</a>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
