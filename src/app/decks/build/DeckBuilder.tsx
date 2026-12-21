"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { Card } from "@/lib/packs";
import { canBeBuddy, checkDeck, exportDeck, groupDeck, importDeck, type Deck } from "@/lib/deck";
import Link from "next/link";
import { useAccount } from "@/lib/supabase";
import { useDecks } from "@/lib/decks";
import { useCollection } from "@/lib/collection";
import { DeckStats } from "@/components/DeckStats";
import { CardFrame } from "@/components/CardFrame";
import { ArtPicker, artOptions } from "@/components/ArtPicker";
import { withArt } from "@/lib/printings";

const SHOW = 60;
const onHash = (l: () => void) => { addEventListener("hashchange", l); return () => removeEventListener("hashchange", l); };

export function DeckBuilder({ cards }: { cards: Card[] }) {
  const byNumber = useMemo(() => new Map(cards.map((c) => [c.number, c])), [cards]);
  const { decks, save, remove } = useDecks();
  const { col } = useCollection();
  const { user, username } = useAccount();
  const [q, setQ] = useState("");
  const [artFor, setArtFor] = useState<Card | null>(null);
  const [world, setWorld] = useState("");
  const [type, setType] = useState("");
  const [limit, setLimit] = useState(SHOW);
  const [text, setText] = useState<string | null>(null); // import/export panel

  const router = useRouter();
  // The deck id lives in the URL hash, so each deck has its own link.
  const id = useSyncExternalStore(onHash, () => location.hash.slice(1), () => "");
  useEffect(() => {
    if (!location.hash) { history.replaceState(null, "", `#${Math.random().toString(36).slice(2, 10)}`); dispatchEvent(new HashChangeEvent("hashchange")); }
  }, []);
  const deck: Deck | null = id ? decks.find((d) => d.id === id) ?? { id, name: "New deck", cards: {}, updated: 0 } : null;

  const update = (f: (d: Deck) => Deck) => { if (deck) save(f(deck)); };
  const addCard = (c: Card) => update((d) => c.type === "Flag" && !/Drei|Lost World/.test(c.name)
    ? { ...d, flag: c.number }
    : { ...d, cards: { ...d.cards, [c.number]: (d.cards[c.number] ?? 0) + 1 } });
  const removeCard = (n: string) => update((d) => {
    const cards = { ...d.cards };
    if (--cards[n] <= 0) delete cards[n];
    return { ...d, cards };
  });

  const worlds = useMemo(() => [...new Set(cards.flatMap((c) => c.world.split("/").map((w) => w.trim())))].filter((w) => w && w !== "-").sort(), [cards]);
  const types = useMemo(() => [...new Set(cards.map((c) => c.type))].sort(), [cards]);
  // Every card, once per name, as its first printing with that printing's (default) art; other arts are unlocked by pulls, in the art picker.
  const first = useMemo(() => { const m = new Map<string, Card>(); for (const c of cards) if (!m.has(c.name)) m.set(c.name, c); return m; }, [cards]);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const seen = new Set<string>();
    return cards.filter((c) => {
      if (world && !c.world.includes(world)) return false;
      if (type && c.type !== type) return false;
      if (s && !c.name.toLowerCase().includes(s) && !c.number.toLowerCase().includes(s)) return false;
      if (seen.has(c.name)) return false;
      seen.add(c.name);
      return true;
    }).map((c) => first.get(c.name)!);
  }, [cards, first, q, world, type]);

  if (!deck) return null;
  const checks = checkDeck(deck, byNumber);
  const { groups, total } = groupDeck(deck, byNumber);
  const flag = deck.flag ? byNumber.get(deck.flag) : undefined;
  const buddy = deck.buddy ? byNumber.get(deck.buddy) : undefined;
  const field = "rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm";
  const btn = "rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:border-zinc-500";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Deck name" value={deck.name} onChange={(e) => update((d) => ({ ...d, name: e.target.value.slice(0, 60) }))}
          className={`${field} text-lg font-semibold`} />
        <span className="text-sm text-zinc-400">{total} cards · saved automatically</span>
        <div className="ml-auto flex gap-2">
          <button className={btn} onClick={() => setText(exportDeck(deck, byNumber))}>Export</button>
          <button className={btn} onClick={() => setText("")}>Import</button>
          <button className={btn} onClick={() => { remove(deck.id); router.push("/decks"); }}>Delete</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        {!user ? <span className="text-zinc-400"><Link href="/login" className="text-amber-300 hover:underline">Sign in</Link> to share this deck publicly.</span>
          : username === null ? <span className="text-zinc-400"><Link href="/login" className="text-amber-300 hover:underline">Pick a username</Link> to share this deck publicly.</span>
          : username && <>
            <label className="flex items-center gap-1"><input type="checkbox" checked={!!deck.public} onChange={(e) => update((d) => ({ ...d, public: e.target.checked }))} /> Public: anyone can view and copy it</label>
            {deck.public && <Link href={`/decks/view#${deck.id}`} className="text-amber-300 hover:underline">Public page</Link>}
          </>}
      </div>

      {text !== null && (
        <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-3">
          <label htmlFor="deck-text" className="text-sm text-zinc-300">One card per line: copies, card number, name. Flag and buddy lines start with Flag: and Buddy:.</label>
          <textarea id="deck-text" value={text} onChange={(e) => setText(e.target.value)} rows={8} className={`${field} w-full font-mono`} />
          <div className="flex gap-2">
            <button className={btn} onClick={() => navigator.clipboard?.writeText(text).catch(() => {})}>Copy</button>
            <button className={btn} onClick={() => { const d = importDeck(text, byNumber); update((x) => ({ ...x, ...d })); setText(null); }}>Load into deck</button>
            <button className={btn} onClick={() => setText(null)}>Close</button>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)_minmax(0,3fr)]">
        <section aria-label="Card search" className="space-y-2">
          <input aria-label="Search cards" placeholder="Search name or number" value={q} onChange={(e) => { setQ(e.target.value); setLimit(SHOW); }} className={`${field} w-full`} />
          <div className="flex flex-wrap gap-2">
            <select aria-label="World" value={world} onChange={(e) => setWorld(e.target.value)} className={field}>
              <option value="">All worlds</option>{worlds.map((w) => <option key={w}>{w}</option>)}
            </select>
            <select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)} className={field}>
              <option value="">All types</option>{types.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <p className="text-xs text-zinc-500">{results.length.toLocaleString()} cards · click to add, flags go to the flag slot</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {results.slice(0, limit).map((c) => (
              <CardFrame key={c.number} card={c} count={col[c.number]} onClick={() => addCard(c)} label={`Add ${c.name}`} />
            ))}
          </div>
          {results.length > limit && <button className={btn} onClick={() => setLimit(limit + SHOW)}>Show more</button>}
          {results.length === 0 && <p className="text-sm text-zinc-400">No matching cards.</p>}
        </section>

        <section aria-label="Deck" className="space-y-4">
          {groups.length === 0 && <p className="text-zinc-400">Click cards on the left to add them.</p>}
          {groups.map((g) => (
            <div key={g.t}>
              <h2 className="mb-1 text-sm font-semibold text-zinc-300">{g.t} ({g.list.reduce((a, e) => a + e.k, 0)})</h2>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {g.list.map(({ c, k }) => (
                  <div key={c.number} className="space-y-1">
                    <CardFrame card={withArt(c, deck.art)} count={k} />
                    <div className="flex justify-between gap-1 text-xs">
                      <button className="rounded border border-zinc-700 px-2" aria-label={`Remove one ${c.name}`} onClick={() => removeCard(c.number)}>−</button>
                      {canBeBuddy(c) && (
                        <button className={`rounded border px-1 ${deck.buddy === c.number ? "border-amber-400 text-amber-300" : "border-zinc-700"}`}
                          onClick={() => update((d) => ({ ...d, buddy: c.number }))}>Buddy</button>
                      )}
                      <button className="rounded border border-zinc-700 px-1" aria-label={`Choose art for ${c.name}`} onClick={() => setArtFor(c)}>Art</button>
                      <button className="rounded border border-zinc-700 px-2" aria-label={`Add one ${c.name}`} onClick={() => addCard(c)}>+</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>

        <aside className="space-y-3">
          <div>
            <h2 className="mb-1 text-sm font-semibold text-zinc-300">Flag</h2>
            {flag ? <div className="space-y-1"><CardFrame card={withArt(flag, deck.art)} /><button className="rounded border border-zinc-700 px-2 text-xs" aria-label={`Choose art for ${flag.name}`} onClick={() => setArtFor(flag)}>Art</button></div>
              : <p className="text-sm text-zinc-500">Add a flag from the search.</p>}
          </div>
          <div>
            <h2 className="mb-1 text-sm font-semibold text-zinc-300">Buddy</h2>
            {buddy ? <CardFrame card={withArt(buddy, deck.art)} /> : <p className="text-sm text-zinc-500">Press Buddy under a monster (or a card that can be a buddy) in the deck.</p>}
          </div>
          <div>
            <h2 className="mb-1 text-sm font-semibold text-zinc-300">Rule check</h2>
            <ul className="space-y-1 text-sm" aria-live="polite">
              {checks.map((c) => <li key={c.text} className={c.ok ? "text-emerald-400" : "text-rose-400"}>{c.ok ? "✓" : "✗"} {c.text}</li>)}
            </ul>
          </div>
          <DeckStats deck={deck} byNumber={byNumber} />
        </aside>
      </div>
      {artFor && <ArtPicker card={artFor} options={artOptions(artFor, cards, col)} chosen={deck.art?.[artFor.number]} onClose={() => setArtFor(null)}
        onPick={(url) => update((d) => { const art = { ...d.art }; if (url) art[artFor.number] = url; else delete art[artFor.number]; return { ...d, art }; })} />}
    </div>
  );
}
