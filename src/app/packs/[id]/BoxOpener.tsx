"use client";
import { useState } from "react";
import { openBox, type Card, type Kind, type Pulled } from "@/lib/packs";
import { useCollection } from "@/lib/collection";
import { CardFrame } from "@/components/CardFrame";

const ORDER = ["SECRET", "BR", "SP", "AR", "ER", "SR", "PR", "PREMIUM RARE", "INFINITE RARE", "CR", "FR", "RRR", "RR", "R", "U", "C"];

export function BoxOpener({ cards, kind }: { cards: Card[]; kind: Kind }) {
  const { add } = useCollection();
  const [box, setBox] = useState<Pulled[][] | null>(null);
  const [shown, setShown] = useState(0); // packs opened so far

  // shortcut: boxes are rolled in the browser, so pulls can be faked; move to a server function with accounts.
  const newBox = () => { const b = openBox(cards, kind); setBox(b); setShown(0); };
  const openNext = (n: number) => {
    if (!box) return;
    const upto = Math.min(box.length, shown + n);
    add(box.slice(shown, upto).flat().map((c) => c.number));
    setShown(upto);
  };

  const opened = box ? box.slice(0, shown).flat() : [];
  const summary = ORDER.map((r) => [r, opened.filter((c) => (c.sp ? "SP" : c.rarity) === r).length] as const).filter(([, n]) => n);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={newBox} className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black hover:bg-amber-300">
          {box ? "New box" : "Open a box"}
        </button>
        {box && shown < box.length && (
          <>
            <button onClick={() => openNext(1)} className="rounded-lg border border-zinc-700 px-3 py-2 hover:border-zinc-500">Open next pack</button>
            <button onClick={() => openNext(box.length)} className="rounded-lg border border-zinc-700 px-3 py-2 hover:border-zinc-500">Open all</button>
          </>
        )}
        {box && <span className="text-sm text-zinc-400">{shown} / {box.length} packs opened · saved to your collection</span>}
      </div>
      {summary.length > 0 && (
        <p className="text-sm text-zinc-300" aria-live="polite">
          Pulled: {summary.map(([r, n]) => `${n} ${r}`).join(", ")}
        </p>
      )}
      {box?.slice(0, shown).map((pack, i) => (
        <div key={i}>
          <h3 className="mb-1 text-xs text-zinc-500">Pack {i + 1}</h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
            {pack.map((c, j) => (
              <div key={j} className="kd-flip" style={{ animationDelay: `${j * 60}ms` }}><CardFrame card={c} /></div>
            ))}
          </div>
        </div>
      )).reverse()}
    </div>
  );
}
