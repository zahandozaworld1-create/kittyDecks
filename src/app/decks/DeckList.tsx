"use client";
import Link from "next/link";
import { useDecks } from "@/lib/decks";

export function DeckList() {
  const { decks } = useDecks();
  return (
    <div className="space-y-3">
      <Link href="/decks/build" className="inline-block rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black hover:bg-amber-300">New deck</Link>
      {decks.length === 0 && <p className="text-zinc-400">No decks yet.</p>}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {decks.map((d) => (
          <li key={d.id}>
            <Link href={`/decks/build#${d.id}`} className="block rounded-lg border border-zinc-800 bg-zinc-900 p-3 hover:border-amber-400">
              <div className="font-medium">{d.name}{d.public && <span className="ml-2 text-xs text-emerald-400">Public</span>}</div>
              <div className="text-xs text-zinc-400">{Object.values(d.cards).reduce((a, b) => a + b, 0)} cards · edited {new Date(d.updated).toLocaleDateString()}</div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
