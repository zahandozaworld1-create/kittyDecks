// Each set's banner (its logo on the Buddyfight Wiki, as on the Booster Sets page), linked unchanged, into src/data/banners.json.
// Run: node scripts/build-banners.mjs
import { readFileSync, writeFileSync } from "node:fs";

const sets = JSON.parse(readFileSync("src/data/sets.json", "utf8"));
const title = (s) => decodeURIComponent(s.wiki.split("/wiki/")[1]).replace(/_/g, " ");
const out = {};
for (let i = 0; i < sets.length; i += 50) {
  const batch = sets.slice(i, i + 50);
  const r = await fetch(`https://buddyfight.fandom.com/api.php?action=query&prop=pageimages&piprop=original&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(batch.map(title).join("|"))}`);
  const j = await r.json();
  const alias = new Map(batch.map((s) => [title(s), s.id]));
  for (const x of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) if (alias.has(x.from)) alias.set(x.to, alias.get(x.from));
  for (const p of j.query.pages) if (p.original?.source && alias.has(p.title)) out[alias.get(p.title)] = { url: p.original.source, w: p.original.width, h: p.original.height };
}
writeFileSync("src/data/banners.json", JSON.stringify(out, null, 0));
console.log(`banners for ${Object.keys(out).length} of ${sets.length} sets; missing: ${sets.filter((s) => !out[s.id]).map((s) => s.id).join(", ")}`);
