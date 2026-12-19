// Finds card pictures on the Buddyfight Wiki for src/data/images.json, linked from the wiki's image server and never copied or resized:
//   no:   the picture of each printing by its card code (BT01/0001 → BT01-0001EN.png), so reprints show their own set's art;
//   sp:   the SP printing of a card in the same set, for SP pulls;
//   name: the card page's main picture, used when a printing has none.
// Run: node scripts/build-images.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { filesFor, printingsOf } from "../src/lib/printings.ts";

const API = "https://buddyfight.fandom.com/api.php";
const PREFIX = "https://static.wikia.nocookie.net/buddyfight/images/";
const short = (url) => url.slice(PREFIX.length).replace("/revision/latest?cb=", "@"); // src/lib/data.ts expands it
const get = async (q) => {
  for (let t = 0; t < 4; t++) { const r = await fetch(`${API}?format=json&formatversion=2&${q}`); if (r.ok) return r.json(); await new Promise((res) => setTimeout(res, 2000 * (t + 1))); }
  throw new Error(`failed: ${q.slice(0, 80)}`);
};
const setOf = (no) => no.split("/")[0];

async function urls(files) {
  const out = {};
  for (let i = 0; i < files.length; i += 50) {
    const j = await get(`action=query&prop=imageinfo&iiprop=url&titles=${encodeURIComponent(files.slice(i, i + 50).map((f) => `File:${f}`).join("|"))}`);
    const norm = new Map((j.query.normalized ?? []).map((r) => [r.to, r.from]));
    for (const p of j.query.pages) { const u = p.imageinfo?.[0]?.url; if (u?.startsWith(PREFIX)) out[(norm.get(p.title) ?? p.title).replace(/^File:/, "")] = short(u); }
    process.stdout.write(`\rfiles ${Math.min(i + 50, files.length)}/${files.length}   `);
  }
  return out;
}

// The pages that use each file.
async function usage(files) {
  const out = {};
  for (let i = 0; i < files.length; i += 20) {
    let cont = "";
    do {
      const j = await get(`action=query&prop=fileusage&fulimit=500&titles=${encodeURIComponent(files.slice(i, i + 20).map((f) => `File:${f}`).join("|"))}${cont}`);
      const norm = new Map((j.query.normalized ?? []).map((r) => [r.to, r.from]));
      for (const p of j.query.pages) (out[(norm.get(p.title) ?? p.title).replace(/^File:/, "")] ??= []).push(...(p.fileusage ?? []).map((u) => u.title));
      cont = j.continue?.fucontinue ? `&fucontinue=${encodeURIComponent(j.continue.fucontinue)}` : "";
    } while (cont);
    process.stdout.write(`\rusage ${Math.min(i + 20, files.length)}/${files.length}   `);
  }
  return out;
}

async function main() {
  const cards = [...JSON.parse(readFileSync("src/data/cards.json", "utf8")), ...JSON.parse(readFileSync("src/data/starters.json", "utf8")).flatMap((s) => s.list)];
  const names = [...new Set(cards.map((c) => c.name))];
  const pageImage = {}, prints = {}, titleOf = {};
  for (let i = 0; i < names.length; i += 50) {
    const batch = names.slice(i, i + 50);
    const j = await get(`action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&titles=${encodeURIComponent(batch.join("|"))}`);
    const alias = new Map(batch.map((n) => [n, n]));
    for (const r of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) for (const [n, cur] of alias) if (cur === r.from) alias.set(n, r.to);
    const pages = new Map(j.query.pages.map((p) => [p.title, p]));
    for (const [n, title] of alias) {
      const w = pages.get(title)?.revisions?.[0]?.slots?.main?.content;
      if (!w) continue;
      titleOf[n] = title;
      const img = w.match(/\|\s*image\s*=\s*([^\n|}]+)/i)?.[1]?.trim().replace(/^(File|Image):/i, "");
      if (img) pageImage[n] = img;
      prints[n] = printingsOf(w);
    }
    process.stdout.write(`\rpages ${Math.min(i + 50, names.length)}/${names.length}`);
  }
  // The SP printing of each card that has one, in the same set.
  const spNo = {};
  for (const c of cards) if (c.alt?.includes("SP")) { const p = prints[c.name]?.find((x) => /SP/.test(x.rarity) && setOf(x.no) === setOf(c.number) && x.no !== c.number); if (p) spNo[c.number] = p.no; }
  const nos = [...new Set([...cards.map((c) => c.number), ...Object.values(spNo)])];
  console.log();
  // First the likeliest name for each printing, then the rest for those still missing.
  const found = await urls(nos.map((n) => filesFor(n)[0]));
  const rest = nos.filter((n) => !found[filesFor(n)[0]]).flatMap((n) => filesFor(n).slice(1));
  Object.assign(found, await urls([...rest, ...new Set(Object.values(pageImage))]));
  // Promo codes repeat between cards (PR/0023 is a different card in each series), so keep a printing's picture only
  // if the wiki uses it on this card's own page or gallery.
  const byNo = new Map(cards.map((c) => [c.number, c.name]));
  for (const [n, s] of Object.entries(spNo)) byNo.set(s, byNo.get(n));
  const users = await usage(Object.keys(found));
  const ok = (f, no) => { const t = titleOf[byNo.get(no)]; return !!t && (users[f] ?? []).some((u) => u === t || u === `${t}/Gallery`); };
  const pick = (no) => { const f = filesFor(no).find((x) => found[x] && ok(x, no)); return f && found[f]; };
  const out = { no: {}, sp: {}, name: {} };
  for (const n of nos) { const u = pick(n); if (u) out.no[n] = u; }
  for (const [n, s] of Object.entries(spNo)) if (out.no[s]) out.sp[n] = out.no[s];
  for (const [n, f] of Object.entries(pageImage)) if (found[f]) out.name[n] = found[f];
  writeFileSync("src/data/images.json", JSON.stringify(out));
  console.log(`\nprintings with their own picture ${Object.keys(out.no).length}/${cards.length}, SP ${Object.keys(out.sp).length}/${Object.keys(spNo).length}, page pictures ${Object.keys(out.name).length}`);
}
if (import.meta.url === `file://${process.argv[1]}`) main();
