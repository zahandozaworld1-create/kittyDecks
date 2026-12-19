"use client";
import { useEffect, useRef, useState } from "react";
import type { Card } from "@/lib/packs";
import { WIKI_IMAGES, filesFor, printingsOf } from "@/lib/printings";

const API = "https://buddyfight.fandom.com/api.php";
type Art = { label: string; url: string };

const q = async (params: string) => (await fetch(`${API}?${params}&format=json&formatversion=2&origin=*`)).json();

// Every picture the wiki shows for this card (its page and its gallery), labelled with the printing it belongs to.
// Only those pictures count: promo codes repeat between cards, so a file named after a code may be another card.
async function arts(card: Card): Promise<Art[]> {
  const page = decodeURIComponent(card.wiki.split("/wiki/")[1] ?? card.name);
  const parsed = (await q(`action=parse&page=${encodeURIComponent(page)}&prop=wikitext&redirects=1`))?.parse;
  if (!parsed?.wikitext) return [];
  const prints = printingsOf(parsed.wikitext as string);
  const imgs = await q(`action=query&prop=images&imlimit=500&titles=${encodeURIComponent(`${parsed.title}|${parsed.title}/Gallery`)}`);
  const files = [...new Set<string>((imgs.query?.pages ?? []).flatMap((p: { images?: { title: string }[] }) => (p.images ?? []).map((i) => i.title.replace(/^File:/, ""))))]
    .filter((f) => /\d/.test(f) && /\.(png|jpe?g|webp)$/i.test(f) && !/screenshot|sample/i.test(f)); // anime stills and pre-release samples aren't card art
  const url: Record<string, string> = {};
  for (let i = 0; i < files.length; i += 50) {
    const j = await q(`action=query&prop=imageinfo&iiprop=url&titles=${encodeURIComponent(files.slice(i, i + 50).map((f) => `File:${f}`).join("|"))}`);
    const norm = new Map<string, string>((j.query?.normalized ?? []).map((r: { from: string; to: string }) => [r.to, r.from]));
    for (const p of j.query?.pages ?? []) { const u = p.imageinfo?.[0]?.url as string | undefined; if (u?.startsWith(WIKI_IMAGES)) url[(norm.get(p.title) ?? p.title).replace(/^File:/, "").replace(/_/g, " ")] = u; }
  }
  const out: Art[] = [];
  const add = (label: string, u?: string) => { if (u && !out.some((a) => a.url === u)) out.push({ label, url: u }); };
  for (const p of prints) add(`${p.no}${p.rarity ? ` (${p.rarity})` : ""}`, filesFor(p.no).map((f) => url[f]).find(Boolean));
  for (const [f, u] of Object.entries(url)) add(f.replace(/\.\w+$/, ""), u);
  return out;
}

export function ArtPicker({ card, chosen, onPick, onClose }: { card: Card; chosen?: string; onPick: (url?: string) => void; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState<Art[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    dlg.current?.showModal();
    let live = true;
    arts(card).then((a) => live && setList(a), () => live && setFailed(true));
    return () => { live = false; };
  }, [card]);
  const current = chosen ?? card.img;
  return (
    <dialog ref={dlg} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) dlg.current?.close(); }} aria-label={`Choose art for ${card.name}`}
      className="m-auto w-[min(56rem,94vw)] rounded-xl border border-zinc-700 bg-zinc-900 p-4 text-zinc-100 backdrop:bg-black/70">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="font-bold">Art for {card.name}</h2>
        <button type="button" onClick={() => dlg.current?.close()} className="ml-auto rounded-md border border-zinc-700 px-2 py-1 text-xs hover:border-zinc-400">Close</button>
      </div>
      {failed ? <p className="text-sm text-rose-400">Couldn&apos;t reach the wiki. Try again later.</p>
        : !list ? <p className="text-sm text-zinc-400">Finding every printing on the wiki…</p>
        : (
          <div className="grid max-h-[70vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-4">
            {list.map((a) => (
              <button key={a.url} type="button" onClick={() => { onPick(a.url === card.img ? undefined : a.url); dlg.current?.close(); }}
                className={`space-y-1 rounded-lg border-2 p-1 text-left text-xs ${a.url === current ? "border-amber-400" : "border-transparent hover:border-zinc-500"}`}
                aria-pressed={a.url === current}>
                {/* eslint-disable-next-line @next/next/no-img-element -- the original file, unchanged */}
                <img src={a.url} alt={`${card.name}, ${a.label}`} loading="lazy" referrerPolicy="no-referrer" className="w-full rounded" />
                <span className="block truncate text-zinc-300">{a.label}{a.url === card.img ? " · default" : ""}</span>
              </button>
            ))}
          </div>
        )}
    </dialog>
  );
}
