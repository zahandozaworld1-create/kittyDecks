"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Item = { id: string; name: string; cards: Record<string, number>; updated_at: string; profiles: { username: string | null } | null };

export function PublicDecks() {
  const [decks, setDecks] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!supabase) return;
    // shortcut: newest 200 only, filtered in the browser; page through on the server once there are more.
    supabase.from("decks").select("id, name, cards, updated_at, profiles(username)").eq("public", true)
      .order("updated_at", { ascending: false }).limit(200)
      .then(({ data, error }) => { if (error) setError(error.message); else setDecks(data as unknown as Item[]); });
  }, []);

  if (!supabase) return <p className="text-zinc-400">Accounts aren&apos;t set up on this copy of the site.</p>;
  if (error) return <p role="alert" className="text-rose-400">Couldn&apos;t load decks: {error}</p>;
  if (!decks) return <p className="text-zinc-400">Loading…</p>;
  const s = q.trim().toLowerCase();
  const shown = decks.filter((d) => !s || d.name.toLowerCase().includes(s) || d.profiles?.username?.toLowerCase().includes(s));

  return (
    <div className="space-y-3">
      <input aria-label="Search decks" placeholder="Search deck name or player" value={q} onChange={(e) => setQ(e.target.value)}
        className="w-full max-w-sm rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm" />
      {shown.length === 0 && <p className="text-zinc-400">{decks.length ? "No decks match." : "No public decks yet. Tick Public in the deck builder to share one."}</p>}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((d) => (
          <li key={d.id}>
            <Link href={`/decks/view#${d.id}`} className="block rounded-lg border border-zinc-800 bg-zinc-900 p-3 hover:border-amber-400">
              <div className="font-medium">{d.name}</div>
              <div className="text-xs text-zinc-400">
                by {d.profiles?.username ?? "a player"} · {Object.values(d.cards).reduce((a, b) => a + (Number(b) || 0), 0)} cards · {new Date(d.updated_at).toLocaleDateString()}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
