// Fetches the original Trial Decks (the real game's starter decks) from the Buddyfight Wiki into src/data/starters.json.
// Run: node scripts/build-starters.mjs. Like build-cards, it keeps only card facts and copy counts, no text or images.
import { writeFileSync } from "node:fs";

const API = "https://buddyfight.fandom.com/api.php";
const TITLES = ["Trial Deck 1: Dominant Dragons", "Trial Deck 2: Savage Steel", "Trial Deck 3: Dragonic Force", "Trial Deck 4: Braves Explosion",
  "Trial Deck 5: Ninja Onslaught", "Trial Deck 6: Dark Pulse", "Trial Deck 7: Tomorrow! Asmodai"];
const unlink = (s) => s.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").replace(/&nbsp;/g, " ").trim();
const wiki = (name) => `https://buddyfight.fandom.com/wiki/${encodeURIComponent(name.replace(/ /g, "_"))}`;

// {{CardList/built|image|number|name|type|world|copies|rarity}}; rarity can read "3 C/1 RR" when copies differ.
export function parseBuilt(w) {
  return [...w.matchAll(/\{\{CardList\/built\|([^\n]*)\}\}/g)].map((m) => {
    const f = m[1].split(/\|(?![^[]*\]\])/).map(unlink);
    return { number: f[1], name: f[2], type: f[3], world: f[4], copies: Number(f[5]), rarity: f[6] };
  });
}

export function toStarter(id, name, url, rows) {
  const flag = rows.find((r) => r.type === "Flag");
  const main = rows.filter((r) => r.type !== "Flag" && r.name !== "My Buddy!");
  // Suggested buddy: the deck's RR monster (its featured card), else its most-copied monster. The buddy is a 5th copy outside the 50.
  const monsters = main.filter((r) => r.type === "Monster");
  const buddy = monsters.find((r) => /RR/.test(r.rarity)) ?? [...monsters].sort((a, b) => b.copies - a.copies)[0];
  const cards = Object.fromEntries(main.map((r) => [r.number, r.copies]));
  const total = Object.values(cards).reduce((a, b) => a + b, 0);
  if (!flag || !buddy || total < 50) throw new Error(`${id}: flag ${!!flag}, buddy ${!!buddy}, ${total} cards`);
  const list = rows.filter((r) => r.name !== "My Buddy!").map((r) => ({
    set: id, number: r.number, name: r.name, type: r.type, world: r.world, rarity: r.rarity.split("/").pop().replace(/^\d+\s*/, ""), wiki: wiki(r.name),
  }));
  return { id, name, wiki: url, world: flag.name.replace(/ \(card\)$/, ""), flag: flag.number, buddy: buddy.number, cards, list };
}

async function main() {
  const out = [];
  for (const title of TITLES) {
    const r = await fetch(`${API}?action=parse&page=${encodeURIComponent(title)}&prop=wikitext&format=json&redirects=1`);
    const w = (await r.json()).parse.wikitext["*"];
    const id = title.match(/Trial Deck (\d+)/)[1].padStart(2, "0");
    const s = toStarter(`TD${id}`, title.split(": ")[1], wiki(title), parseBuilt(w));
    out.push(s);
    console.log(s.id, s.name, s.world, Object.values(s.cards).reduce((a, b) => a + b, 0), "cards, buddy", s.list.find((c) => c.number === s.buddy).name);
  }
  writeFileSync("src/data/starters.json", JSON.stringify(out, null, 1));
}

if (import.meta.url === `file://${process.argv[1]}`) main();
