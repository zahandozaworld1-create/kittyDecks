import type { Pulled } from "@/lib/packs";
import { worldColor } from "@/lib/worlds";

const RARE = new Set(["RRR", "SP", "SECRET", "BR", "AR", "ER", "SR", "PR", "PREMIUM RARE", "INFINITE RARE", "CR", "FR"]);

// KittyDecks' own card frame: name, type, world, rarity and number. No official art or text.
export function CardFrame({ card, count, onClick, label }: { card: Pulled; count?: number; onClick?: () => void; label?: string }) {
  const color = worldColor(card.world);
  const shiny = card.foil || card.sp || RARE.has(card.rarity);
  const cls = `relative flex aspect-[5/7] w-full flex-col overflow-hidden rounded-xl border-2 bg-zinc-900 text-left shadow transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 ${shiny ? "kd-shiny" : ""}`;
  const body = (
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
  // With onClick the frame is a button (deck builder); otherwise it links to the card's wiki page.
  return onClick ? (
    <button type="button" onClick={onClick} aria-label={label ?? card.name} className={cls} style={{ borderColor: color }}>{body}</button>
  ) : (
    <a href={card.wiki} target="_blank" rel="noreferrer" title={`${card.name}: open on the Buddyfight Wiki`} className={cls} style={{ borderColor: color }}>{body}</a>
  );
}
