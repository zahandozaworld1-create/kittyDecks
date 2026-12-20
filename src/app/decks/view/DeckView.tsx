"use client";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { Card } from "@/lib/packs";
import { checkDeck, exportDeck, groupDeck, type Deck } from "@/lib/deck";
import { fromRow, useDecks, type Row } from "@/lib/decks";
import { supabase } from "@/lib/supabase";
import { DeckStats } from "@/components/DeckStats";
import { CardFrame } from "@/components/CardFrame";
import { withArt } from "@/lib/printings";

const onHash = (l: () => void) => { addEventListener("hashchange", l); return () => removeEventListener("hashchange", l); };
type Loaded = { id: string; deck?: Deck; author?: string | null; error?: string };

export function DeckView({ cards }: { cards: Card[] }) {
  const byNumber = useMemo(() => new Map(cards.map((c) => [c.number, c])), [cards]);
  const id = useSyncExternalStore(onHash, () => location.hash.slice(1), () => "");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [text, setText] = useState<string | null>(null);
  const { save } = useDecks();
  const router = useRouter();

  useEffect(() => {
    if (!supabase || !id) return;
    supabase.from("decks").select("*, profiles(username)").eq("id", id).maybeSingle().then(({ data, error }) => {
      if (error || !data) return setLoaded({ id, error: error?.message ?? "This deck doesn't exist or isn't public." });
      setLoaded({ id, deck: fromRow(data as Row), author: (data as { profiles: { username: string | null } | null }).profiles?.username });
    });
  }, [id]);

  if (!supabase) return <p className="text-zinc-400">Accounts aren&apos;t set up on this copy of the site.</p>;
  if (!id) return <p className="text-zinc-400">No deck chosen. <Link href="/decks/public" className="text-amber-300 hover:underline">Browse public decks</Link>.</p>;
  if (!loaded || loaded.id !== id) return <p className="text-zinc-400">Loading…</p>;
  if (!loaded.deck) return <p role="alert" className="text-rose-400">{loaded.error}</p>;

  const deck = loaded.deck;
  const { groups, total } = groupDeck(deck, byNumber);
  const checks = checkDeck(deck, byNumber);
  const flag = deck.flag ? byNumber.get(deck.flag) : undefined;
  const buddy = deck.buddy ? byNumber.get(deck.buddy) : undefined;
  const btn = "rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:border-zinc-500";
  const copy = () => {
    const newId = Math.random().toString(36).slice(2, 10);
    save({ id: newId, name: `${deck.name} (copy)`.slice(0, 60), flag: deck.flag, buddy: deck.buddy, cards: deck.cards, updated: 0 });
    router.push(`/decks/build#${newId}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-bold">{deck.name}</h1>
        <span className="text-sm text-zinc-400">by {loaded.author ?? "a player"} · {total} cards · updated {new Date(deck.updated).toLocaleDateString()}</span>
        <div className="ml-auto flex gap-2">
          <button className={btn} onClick={copy}>Copy to my decks</button>
          <button className={btn} onClick={() => setText(exportDeck(deck, byNumber))}>Export</button>
        </div>
      </div>

      {text !== null && (
        <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-3">
          <label htmlFor="deck-text" className="text-sm text-zinc-300">Deck list</label>
          <textarea id="deck-text" readOnly value={text} rows={8} className="w-full rounded-md border border-zinc-700 bg-zinc-950 p-2 font-mono text-sm" />
          <div className="flex gap-2">
            <button className={btn} onClick={() => navigator.clipboard?.writeText(text).catch(() => {})}>Copy</button>
            <button className={btn} onClick={() => setText(null)}>Close</button>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,1fr)]">
        <section aria-label="Deck" className="space-y-4">
          {groups.map((g) => (
            <div key={g.t}>
              <h2 className="mb-1 text-sm font-semibold text-zinc-300">{g.t} ({g.list.reduce((a, e) => a + e.k, 0)})</h2>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {g.list.map(({ c, k }) => <CardFrame key={c.number} card={withArt(c, deck.art)} count={k} />)}
              </div>
            </div>
          ))}
        </section>
        <aside className="space-y-3">
          <div><h2 className="mb-1 text-sm font-semibold text-zinc-300">Flag</h2>{flag ? <CardFrame card={withArt(flag, deck.art)} /> : <p className="text-sm text-zinc-500">None</p>}</div>
          <div><h2 className="mb-1 text-sm font-semibold text-zinc-300">Buddy</h2>{buddy ? <CardFrame card={withArt(buddy, deck.art)} /> : <p className="text-sm text-zinc-500">None</p>}</div>
          <div>
            <h2 className="mb-1 text-sm font-semibold text-zinc-300">Rule check</h2>
            <ul className="space-y-1 text-sm">
              {checks.map((c) => <li key={c.text} className={c.ok ? "text-emerald-400" : "text-rose-400"}>{c.ok ? "✓" : "✗"} {c.text}</li>)}
            </ul>
          </div>
          <DeckStats deck={deck} byNumber={byNumber} />
        </aside>
      </div>
    </div>
  );
}
