// Finds each card's picture on the Buddyfight Wiki and keeps the largest one (original file, never resized) in src/data/images.json.
// Pictures are linked from the wiki's image server, not copied. Run: node scripts/build-images.mjs
import { readFileSync, writeFileSync } from "node:fs";

const API = "https://buddyfight.fandom.com/api.php";
const PREFIX = "https://static.wikia.nocookie.net/buddyfight/images/";
const get = async (q) => {
  for (let t = 0; t < 4; t++) { const r = await fetch(`${API}?format=json&formatversion=2&${q}`); if (r.ok) return r.json(); await new Promise((res) => setTimeout(res, 2000 * (t + 1))); }
  throw new Error(`failed: ${q.slice(0, 80)}`);
};
// Every |image…= field of the card's CardTable (some cards have several prints).
export const imagesOf = (w) => [...w.matchAll(/\|\s*image\w*\s*=\s*([^\n|}]+)/gi)].map((m) => m[1].trim().replace(/^(File|Image):/i, "")).filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f));

async function main() {
  const cards = [...JSON.parse(readFileSync("src/data/cards.json", "utf8")), ...JSON.parse(readFileSync("src/data/starters.json", "utf8")).flatMap((s) => s.list)];
  const names = [...new Set(cards.map((c) => c.name))];
  const files = {};
  for (let i = 0; i < names.length; i += 50) {
    const batch = names.slice(i, i + 50);
    const j = await get(`action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&titles=${encodeURIComponent(batch.join("|"))}`);
    const alias = new Map(batch.map((n) => [n, n]));
    for (const r of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) for (const [n, cur] of alias) if (cur === r.from) alias.set(n, r.to);
    const pages = new Map(j.query.pages.map((p) => [p.title, p]));
    for (const [n, title] of alias) { const w = pages.get(title)?.revisions?.[0]?.slots?.main?.content; if (w) files[n] = imagesOf(w); }
    process.stdout.write(`\rpages ${Math.min(i + 50, names.length)}/${names.length}`);
  }
  const all = [...new Set(Object.values(files).flat())];
  const info = {};
  for (let i = 0; i < all.length; i += 50) {
    const batch = all.slice(i, i + 50).map((f) => `File:${f}`);
    const j = await get(`action=query&prop=imageinfo&iiprop=url|size&titles=${encodeURIComponent(batch.join("|"))}`);
    const norm = new Map((j.query.normalized ?? []).map((r) => [r.to, r.from]));
    for (const p of j.query.pages) {
      const ii = p.imageinfo?.[0];
      if (ii?.url?.startsWith(PREFIX)) info[(norm.get(p.title) ?? p.title).replace(/^File:/, "")] = { url: ii.url.slice(PREFIX.length), area: ii.width * ii.height };
    }
    process.stdout.write(`\rfiles ${Math.min(i + 50, all.length)}/${all.length}   `);
  }
  const out = {};
  for (const [n, fs] of Object.entries(files)) {
    const best = fs.map((f) => info[f]).filter(Boolean).sort((a, b) => b.area - a.area)[0];
    if (best) out[n] = best.url.replace("/revision/latest?cb=", "@"); // shortened; src/lib/data.ts expands it
  }
  writeFileSync("src/data/images.json", JSON.stringify(out));
  console.log(`\npictures for ${Object.keys(out).length} of ${names.length} cards`);
}
if (import.meta.url === `file://${process.argv[1]}`) main();
