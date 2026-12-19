"use client";
import { useEffect, useState, type ReactNode } from "react";
import type { Card } from "@/lib/packs";

const WIKI = "https://buddyfight.fandom.com";
const cache = new Map<string, ReactNode[] | null>();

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
async function load(card: Card) {
  const page = decodeURIComponent(card.wiki.split("/wiki/")[1] ?? card.name);
  const r = await fetch(`${WIKI}/api.php?action=parse&page=${encodeURIComponent(page)}&prop=text&format=json&formatversion=2&redirects=1&origin=*`);
  const html = (await r.json())?.parse?.text as string | undefined;
  if (!html) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const th = [...doc.querySelectorAll("th")].find((t) => /Ability\s*\/\s*Effect/i.test(t.textContent ?? ""));
  const td = th?.closest("tr")?.nextElementSibling?.querySelector("td");
  return td ? nodes(td) : null;
}

export function CardText({ card, keywords }: { card: Card; keywords: string[] }) {
  const [text, setText] = useState<{ key: string; body: ReactNode[] | null } | null>(null);
  useEffect(() => {
    let live = true;
    const done = (body: ReactNode[] | null) => { cache.set(card.wiki, body); if (live) setText({ key: card.wiki, body }); };
    if (cache.has(card.wiki)) Promise.resolve().then(() => live && setText({ key: card.wiki, body: cache.get(card.wiki)! }));
    else load(card).then(done, () => live && setText({ key: card.wiki, body: null }));
    return () => { live = false; };
  }, [card]);
  const body = text?.key === card.wiki ? text.body : undefined;
  return (
    <div className="space-y-1.5 text-xs">
      {keywords.length > 0 && (
        <div className="flex flex-wrap gap-1" aria-label="Keywords">
          {keywords.map((k) => (
            <a key={k} href={`${WIKI}/wiki/${encodeURIComponent(k.replace(/ \d+$/, "").replace(/ /g, "_"))}`} target="_blank" rel="noreferrer"
              className="rounded bg-red-700 px-1.5 py-0.5 font-semibold text-white">[{k}]</a>
          ))}
        </div>
      )}
      <div className="rounded border border-zinc-800 bg-zinc-950 p-2 leading-relaxed text-zinc-200">
        <div className="mb-1 font-semibold text-zinc-400">Ability / Effect</div>
        {body === undefined ? <span className="text-zinc-500">Loading from the wiki…</span>
          : body === null ? <span className="text-zinc-500">No ability text found. <a href={card.wiki} target="_blank" rel="noreferrer" className="text-amber-300 hover:underline">Open the wiki page</a>.</span>
          : body}
      </div>
    </div>
  );
}
