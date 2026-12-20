"use client";
import { useEffect, useState, type ReactNode } from "react";
import type { Card } from "@/lib/packs";

const WIKI = "https://buddyfight.fandom.com";
type Stat = [name: string, value: string];
type Text = { body: ReactNode[] | null; keys: string[]; stats: Stat[] } | null;
// Card colours: power red, critical white, defense blue.
const STAT_COLOR: Record<string, string> = { Power: "text-red-400", Critical: "text-white", Defense: "text-sky-400" };
const cache = new Map<string, Text>();

// Rebuilds the wiki's ability cell as text, line breaks and wiki links only, so nothing from the page runs here.
function nodes(el: Node, key = "k"): ReactNode[] {
  return [...el.childNodes].map((n, i) => {
    const k = `${key}-${i}`;
    if (n.nodeType === Node.TEXT_NODE) return n.textContent;
    if (!(n instanceof Element)) return null;
    if (n.tagName === "BR") return <br key={k} />;
    const inner = nodes(n, k);
    const href = n.getAttribute("href");
    if (n.tagName === "A" && href?.startsWith("/wiki/")) {
      const chip = !!n.querySelector("span[style*='background']");
      return <a key={k} href={WIKI + href} target="_blank" rel="noreferrer" className={chip ? "rounded bg-red-700 px-1 font-semibold text-white no-underline" : "text-amber-300 hover:underline"}>{chip ? n.textContent : inner}</a>;
    }
    return <span key={k}>{inner}</span>;
  });
}

// The card's "Ability / Effect" box, read live from its Buddyfight Wiki page.
async function load(card: Card): Promise<Text> {
  const page = decodeURIComponent(card.wiki.split("/wiki/")[1] ?? card.name);
  const r = await fetch(`${WIKI}/api.php?action=parse&page=${encodeURIComponent(page)}&prop=text&format=json&formatversion=2&redirects=1&origin=*`);
  const html = (await r.json())?.parse?.text as string | undefined;
  if (!html) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const th = [...doc.querySelectorAll("th")].find((t) => /Ability\s*\/\s*Effect/i.test(t.textContent ?? ""));
  const td = th?.closest("tr")?.nextElementSibling?.querySelector("td");
  // The wiki marks keywords as red chips: [Counter], [Move]…
  // Infobox rows "Power | 7000"; cards without a stat (spells, a 0-defense item…) simply have no row or a "-".
  const stats = [...doc.querySelectorAll("tr")].map((tr) => [...tr.children].map((c) => (c.textContent ?? "").trim()))
    .filter(([k, v]) => k in STAT_COLOR && v && v !== "-")
    .map(([k, v]) => [k, v] as Stat);
  const keys = [...new Set([...(td?.querySelectorAll("a span[style*='background']") ?? [])].map((x) => (x.textContent ?? "").replace(/[[\]]/g, "").trim()).filter(Boolean))];
  return td || stats.length ? { body: td ? nodes(td) : null, keys, stats } : null;
}

// keywords: from the card data when known (the game table); otherwise the chips found in the ability text.
export function CardText({ card, keywords }: { card: Card; keywords?: string[] }) {
  const [text, setText] = useState<{ key: string; body: Text } | null>(null);
  useEffect(() => {
    let live = true;
    const done = (body: Text) => { cache.set(card.wiki, body); if (live) setText({ key: card.wiki, body }); };
    if (cache.has(card.wiki)) Promise.resolve().then(() => live && setText({ key: card.wiki, body: cache.get(card.wiki)! }));
    else load(card).then(done, () => live && setText({ key: card.wiki, body: null }));
    return () => { live = false; };
  }, [card]);
  const body = text?.key === card.wiki ? text.body : undefined;
  const keys = keywords ?? body?.keys ?? [];
  return (
    <div className="space-y-1.5 text-xs">
      {keys.length > 0 && (
        <div className="flex flex-wrap gap-1" aria-label="Keywords">
          {keys.map((k) => (
            <a key={k} href={`${WIKI}/wiki/${encodeURIComponent(k.replace(/ \d+$/, "").replace(/ /g, "_"))}`} target="_blank" rel="noreferrer"
              className="rounded bg-red-700 px-1.5 py-0.5 font-semibold text-white">[{k}]</a>
          ))}
        </div>
      )}
      {body?.stats.length ? (
        <div className="flex flex-wrap gap-x-3 gap-y-1 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-sm font-bold" aria-label="Stats">
          {body.stats.map(([k, v]) => <span key={k} className={STAT_COLOR[k]}><span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">{k}</span> {v}</span>)}
        </div>
      ) : null}
      <div className="rounded border border-zinc-800 bg-zinc-950 p-2 leading-relaxed text-zinc-200">
        <div className="mb-1 font-semibold text-zinc-400">Ability / Effect</div>
        {body === undefined ? <span className="text-zinc-500">Loading from the wiki…</span>
          : !body?.body ? <span className="text-zinc-500">No ability text found. <a href={card.wiki} target="_blank" rel="noreferrer" className="text-amber-300 hover:underline">Open the wiki page</a>.</span>
          : body.body}
      </div>
    </div>
  );
}
