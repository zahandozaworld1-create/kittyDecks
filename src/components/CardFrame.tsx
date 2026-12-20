"use client";
import { useEffect, useRef, useState } from "react";
import { CardText } from "@/components/CardText";
import GlareHover from "@/components/bits/GlareHover";
import type { Pulled } from "@/lib/packs";
import { worldColor } from "@/lib/worlds";

const RARE = new Set(["RRR", "SP", "SECRET", "BR", "AR", "ER", "SR", "PR", "PREMIUM RARE", "INFINITE RARE", "CR", "FR"]);

// A card: its picture from the Buddyfight Wiki when there is one, else KittyDecks' own frame with name, type, world and rarity.
// Without onClick, clicking the card opens its details; with onClick (add to deck, play), a small "i" button does, unless noInfo.
export function CardFrame({ card, count, onClick, label, noInfo }: { card: Pulled; count?: number; onClick?: () => void; label?: string; noInfo?: boolean }) {
  const [open, setOpen] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) dlg.current?.showModal(); }, [open]);
  const color = worldColor(card.world);
  const [broken, setBroken] = useState(false);
  const shiny = card.foil || card.sp || RARE.has(card.rarity);
  const src = card.sp && card.spImg ? card.spImg : card.img; // an SP pull shows its SP art
  const cls = `relative flex aspect-[5/7] w-full flex-col overflow-hidden rounded-xl ${src && !broken ? "border" : "border-2"} bg-zinc-900 text-left shadow transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 ${shiny ? "kd-shiny" : ""}`;
  const pic = src && !broken;
  const body = pic ? (
    <>
      <GlareHover width="100%" height="100%" borderRadius="inherit" glareOpacity={shiny ? 0.55 : 0.3} glareSize={shiny ? 45 : 30} variant={shiny ? "twin" : "streak"}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the original file, unchanged: no Next image resizing */}
        <img src={src} alt={card.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="h-full w-full object-contain" />
      </GlareHover>
      {(card.sp || card.foil) && <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-[10px] font-bold text-amber-300">{card.sp ? "SP" : "Foil"}</span>}
      {count ? <span className="absolute right-1 top-1/2 rounded-full bg-black/70 px-1.5 text-[11px] font-bold text-white">×{count}</span> : null}
    </>
  ) : (
    <>
      <div className="px-2 py-1.5 text-[11px] font-semibold leading-tight text-white" style={{ background: color }}>{card.name}</div>
      <div className="flex flex-1 items-center justify-center p-2">
        <span className="text-center text-[10px] uppercase tracking-wide text-zinc-400">{card.type}</span>
      </div>
      <div className="space-y-0.5 px-2 pb-1.5 text-[10px] text-zinc-300">
        <div className="truncate">{card.world || "Generic"}</div>
        <div className="flex justify-between">
          <span className="font-bold text-amber-300">{card.sp ? "SP" : card.rarity}{card.foil ? " foil" : ""}</span>
          <span className="text-zinc-500">{card.number}</span>
        </div>
      </div>
      {count ? <span className="absolute right-1 top-1/2 rounded-full bg-black/70 px-1.5 text-[11px] font-bold text-white">×{count}</span> : null}
    </>
  );
  return (
    <div className="kd-card relative">
      <button type="button" onClick={onClick ?? (() => setOpen(true))} aria-label={label ?? (onClick ? card.name : `${card.name}: details`)} className={cls} style={{ borderColor: color }}>{body}</button>
      {onClick && !noInfo && (
        <button type="button" onClick={() => setOpen(true)} aria-label={`${card.name}: details`}
          className="absolute right-1 top-1 h-6 w-6 rounded-full bg-black/75 text-xs font-bold text-white ring-1 ring-white/40 hover:bg-black">i</button>
      )}
      {open && (
        <dialog ref={dlg} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === e.currentTarget) dlg.current?.close(); }}
          className="m-auto w-[min(44rem,94vw)] rounded-xl border border-zinc-700 bg-zinc-900 p-0 text-zinc-100 backdrop:bg-black/70" aria-label={card.name}>
          <div className="grid gap-3 p-4 sm:grid-cols-[14rem_1fr]">
            {/* eslint-disable-next-line @next/next/no-img-element -- the original file, unchanged */}
            {src ? <img src={src} alt={card.name} referrerPolicy="no-referrer" className="w-full rounded-lg" /> : null}
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <h2 className="text-lg font-bold leading-tight">{card.name}</h2>
                <button type="button" onClick={() => dlg.current?.close()} className="ml-auto rounded-md border border-zinc-700 px-2 py-1 text-xs hover:border-zinc-400">Close</button>
              </div>
              <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <div><dt className="inline text-zinc-400">Card code </dt><dd className="inline font-mono">{card.number}</dd></div>
                <div><dt className="inline text-zinc-400">Rarity </dt><dd className="inline font-semibold text-amber-300">{card.sp ? "SP" : card.rarity}{card.foil ? " foil" : ""}</dd></div>
              </dl>
              <CardText card={card} />
              <a href={card.wiki} target="_blank" rel="noreferrer" className="inline-block text-xs text-amber-300 hover:underline">Open on the Buddyfight Wiki</a>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
