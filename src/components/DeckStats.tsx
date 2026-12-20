"use client";
import { useState } from "react";
import meta from "@/data/meta.json";
import type { Card } from "@/lib/packs";
import { deckStats, type Deck } from "@/lib/deck";

const pct = (x: number) => `${Math.round(x * 100)}%`;

// Size curve, keywords, average costs and how likely each card is to be drawn early.
export function DeckStats({ deck, byNumber }: { deck: Deck; byNumber: Map<string, Card> }) {
  const [all, setAll] = useState(false);
  const s = deckStats(deck, byNumber, meta as Parameters<typeof deckStats>[2]);
  if (!s.total) return null;
  const top = Math.max(1, ...s.sizes);
  const odds = all ? s.odds : s.odds.slice(0, 8);
  return (
    <section aria-label="Deck stats" className="space-y-3">
      <h2 className="text-sm font-semibold text-zinc-300">Deck stats</h2>
      <p className="text-xs text-zinc-400">Average monster power {Math.round(s.avgPower).toLocaleString()}</p>
      <div>
        <h3 className="mb-1 text-xs text-zinc-400">Monsters by size</h3>
        <div className="flex h-20 items-end gap-2">
          {s.sizes.map((n, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-0.5 text-[11px]">
              <span className="text-zinc-300">{n}</span>
              <div className="w-full rounded-t bg-amber-400" style={{ height: `${(n / top) * 3.25}rem` }} aria-hidden />
              <span className="text-zinc-500">{i === 3 ? "3+" : i}</span>
            </div>
          ))}
        </div>
      </div>
      {s.keywords.length > 0 && (
        <ul className="flex flex-wrap gap-1 text-[11px]" aria-label="Keywords">
          {s.keywords.map(([k, n]) => <li key={k} className="rounded bg-zinc-800 px-1.5 py-0.5"><span className="text-zinc-300">{k}</span> <b className="text-amber-300">{n}</b></li>)}
        </ul>
      )}
      <div>
        <h3 className="mb-1 text-xs text-zinc-400">Chance to draw at least one</h3>
        <table className="w-full text-[11px]">
          <thead><tr className="text-zinc-500"><th className="text-left font-normal">Card</th><th className="w-16 font-normal">Opening hand</th><th className="w-14 font-normal">By turn 3</th></tr></thead>
          <tbody>
            {odds.map(({ c, k, opening, turn3 }) => (
              <tr key={c.number} className="border-t border-zinc-800">
                <td className="max-w-0 truncate py-0.5 pr-1 text-zinc-300" title={c.name}>{k}× {c.name}</td>
                <td className="text-center">{pct(opening)}</td><td className="text-center">{pct(turn3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {s.odds.length > 8 && <button onClick={() => setAll(!all)} className="mt-1 text-xs text-sky-300 hover:underline">{all ? "Fewer" : `All ${s.odds.length} cards`}</button>}
      </div>
    </section>
  );
}
