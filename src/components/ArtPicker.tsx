"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import banners from "@/data/banners.json";
import type { Card } from "@/lib/packs";
import { SP_KEY } from "@/lib/packs";

export type ArtOption = { label: string; url: string; unlocked: boolean; how: string; set: string };
const BANNERS = banners as Record<string, { url: string }>;

// The arts a player may use for a card: the default, every printing of it they have pulled, and SP art they have pulled.
export function artOptions(card: Card, cards: Card[], col: Record<string, number>): ArtOption[] {
  const out: ArtOption[] = [];
  const add = (o: ArtOption) => { const old = out.find((x) => x.url === o.url); if (!old) out.push(o); else if (o.unlocked && !old.unlocked) Object.assign(old, o); };
  if (card.img) add({ label: `${card.number} · default`, url: card.img, unlocked: true, how: "", set: card.set });
  for (const c of cards) {
    if (c.name !== card.name) continue;
    if (c.img) add({ label: `${c.number} (${c.rarity})`, url: c.img, unlocked: (col[c.number] ?? 0) > 0, how: `Pull it from ${c.set} to unlock`, set: c.set });
    if (c.spImg) add({ label: `${c.number} (SP)`, url: c.spImg, unlocked: (col[SP_KEY(c.number)] ?? 0) > 0, how: `Pull the SP from ${c.set} to unlock`, set: c.set });
  }
  return out;
}

export function ArtPicker({ card, options, chosen, onPick, onClose }: { card: Card; options: ArtOption[]; chosen?: string; onPick: (url?: string) => void; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => { dlg.current?.showModal(); }, []);
  const current = chosen ?? card.img;
  const open = options.filter((o) => o.unlocked).length;
  return (
    <dialog ref={dlg} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) dlg.current?.close(); }} aria-label={`Choose art for ${card.name}`}
      className="kd-pop m-auto w-[min(56rem,94vw)] rounded-xl border border-zinc-700 bg-zinc-900 p-4 text-zinc-100 backdrop:bg-black/70">
      <div className="mb-1 flex items-center gap-2">
        <h2 className="font-bold">Art for {card.name}</h2>
        <button type="button" onClick={() => dlg.current?.close()} className="kd-btn ml-auto rounded-md border border-zinc-700 px-2 py-1 text-xs">Close</button>
      </div>
      <p className="mb-3 text-xs text-zinc-400">{open} of {options.length} unlocked. Pull a printing in a pack to unlock its art; click a locked one to open its packs.</p>
      <div className="grid max-h-[70vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-4">
        {options.map((a) => !a.unlocked ? (
          // A locked art: greyed out, with the set to pull it from; clicking opens that set's packs.
          <Link key={a.url} href={`/packs/${a.set}`} title={a.how} aria-label={`${card.name}, ${a.label}: card not yet found. ${a.how}`}
            className="group relative block space-y-1 rounded-lg border-2 border-transparent p-1 text-left text-xs transition hover:-translate-y-1 hover:border-zinc-500">
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- the original file, unchanged */}
              <img src={a.url} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full rounded opacity-40 grayscale" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded bg-zinc-500/30 p-1 text-center">
                <span className="rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-100">Card not yet found</span>
                {/* eslint-disable-next-line @next/next/no-img-element -- the wiki's own set logo, unchanged */}
                {BANNERS[a.set] ? <img src={BANNERS[a.set].url} alt={a.set} referrerPolicy="no-referrer" className="h-[15%] max-w-[80%] object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,.9)]" />
                  : <span className="rounded bg-black/70 px-1 text-[10px] text-zinc-300">{a.set}</span>}
              </div>
            </div>
            <span className="block truncate text-zinc-400">{a.label}</span>
          </Link>
        ) : (
          <button key={a.url} type="button"
            onClick={() => { onPick(a.url === card.img ? undefined : a.url); dlg.current?.close(); }}
            className={`group relative space-y-1 rounded-lg border-2 p-1 text-left text-xs transition ${a.url === current ? "border-amber-400" : "border-transparent hover:-translate-y-1 hover:border-zinc-500"}`}
            aria-pressed={a.url === current}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the original file, unchanged */}
            <img src={a.url} alt={`${card.name}, ${a.label}`} loading="lazy" referrerPolicy="no-referrer" className="w-full rounded" />
            <span className="block truncate text-zinc-300">{a.label}</span>
          </button>
        ))}
      </div>
    </dialog>
  );
}
