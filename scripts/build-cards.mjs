// Builds src/data/sets.json and src/data/cards.json from the Buddyfight Wiki.
// Keeps card facts only (number, name, type, world, rarity). No images, no effect text.
import { writeFileSync, mkdirSync } from "node:fs";

const API = "https://buddyfight.fandom.com/api.php";
const TITLES = [
  "Booster Set 1: Dragon Chief", "Booster Set 2: Cyber Ninja Squad", "Booster Set 3: Drum's Adventures",
  "Booster Set 4: Darkness Fable", "Booster Set 5: Break to the Future",
  "Extra Booster 1: Immortal Entities", "Extra Booster 2: Great Clash!! Dragon VS Danger", "Character Pack 1: Burning Valor",
  "H Booster Set 1: Neo Enforcer ver.E", "H Booster Set 1: Giga Future", "H Booster Set 2: Galaxy Burst",
  "H Booster Set 3: Assault of the Omni Lords", "H Booster Set 4: Mikado Evolution",
  "H Extra Booster 1: Miracle Impack!", "H Extra Booster 2: Shadow VS Hero", "H Extra Booster 3: Lord of Hundred Thunders",
  "H Extra Booster 4: Buddy Allstars+",
  "D Booster Set 1: Unleash! Impact Dragon!!", "D Booster Set 2: Roar! Invincible Dragon!!",
  "D Booster Set 3: Annihilate! Great Demonic Dragon!!", "D Booster Set 4: Shine! Super Sun Dragon!!",
  "D Booster Set Alternative 1: Buddy Rave", "D Booster Set Alternative 2: Four Dimensions",
  "D Extra Booster 1: Buddyfight Collection", "D Extra Booster 2: Super Hero's Great War Z", "D Extra Booster 3: Heaven & Hell",
  "D Climax Booster: Dragon Fighters",
  "X Booster Set 1: The Dark Lord's Rebirth", "X Booster Set 2: Chaos Control Crisis", "X Booster Set 3: Overturn! Thunder Empire!",
  "X Booster Set 4: Rainbow Striker", "X Booster Set Alternative 1: Crossing Generations",
  "X Booster Set Alternative 2: Evolution & Mutation", "X Booster Set Alternative 3: LVL Up! Heroes & Adventurers!",
  "X Booster Set Alternative 4: New World Chaos", "X Character Pack 1: Extreme!! 100 Yen Dragon",
  "X Character Pack 2: Excessive!! 100 Yen Star Dragon", "X Character Pack 3: Alright!! 100 Yen Darkness Dragon",
  "X Climax Booster 1: Strongest Batzz Awakened ~Red Thunder Emperor~", "X Climax Booster 2: Worst Batzz Awakened ~Black Autodeity~",
  "X Climax Booster: Driven to Disorder", "X Ultimate Booster 1: Buddy Quest ～Adventurer VS Demon Lord～",
  "X Ultimate Booster 2: Hero's Great War NEW GENERATIONS", "X Ultimate Booster 3: Complete Chaos",
  "X2 Booster Set 1: Buddy Legends", "X2 Booster Set Alternative 1: Solar Strife",
  "S Booster Set 1: Gargantua Awakened", "S Booster Set 2: Dimension Destroyer", "S Booster Set 3: True Awakening of Deities",
  "S Booster Set 4: Drago Knight", "S Booster Set 5: War of Dragods", "S Booster Set 6: Soaring Superior Deity Dragon",
  "S Booster Set 7: Perfected Time Ruler", "S Booster Set Alternative 1: Buddy Lineage", "S Booster Set Alternative 2: Blazing Overclash",
  "S Character Pack 1: Deity 100 Yen Dragon", "S Climax Booster 1: Golden Garga", "S Climax Booster 2: Violence Vanity",
  "S Climax Booster 3: Ultimate Unite", "S Ultimate Booster 1: Superhero Wars Ω -Advent of Cosmoman!-",
  "S Ultimate Booster 2: Miracle Fighters ～Miko & Mel～", "S Ultimate Booster 3: Buddy Chronicle",
  "S Ultimate Booster 4: Buddy Again Vol.1 ～Welcome Back Heisei Fighters～", "S Ultimate Booster 5: Buddy Again Vol.2 Super Buddy Wars EX",
  "S Ultimate Booster 6: Buddy Again Vol.3 Beyond the Ages",
  "S Special Series 1 Alternative: Buddy Ragnarok",
  "S Ultimate Booster Cross 1: Detective Conan", "S Ultimate Booster Cross 2: BanG Dream! Girls Band Party!☆PICO",
  "S Ultimate Booster Cross 3: THE IDOLM@STER CINDERELLA GIRLS Theater", "S Ultimate Booster Cross 4: GeGeGe no Kitaro",
  "S Ultimate Booster Cross 5: SSSS.Gridman", "S Ultimate Booster Cross 6: Sword Art Online", "S Ultimate Booster Cross 7: Medabots",
];
// From the research: sets the wiki lists with a Japanese release only.
const JP_ONLY = new Set(["H-BT01 Giga Future", "D-EB03", "X-CP01", "X-CP02", "X-CP03", "X-CBT01", "X-CBT02", "X-UB01", "X-UB02", "X-UB03",
  "S-CP01", "S-UB03", "S-UB04", "S-UB-C04", "S-UB-C06", "S-UB-C07"]);

const unlink = (s) => s.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").replace(/<[^>]+>/g, " ").replace(/'''?/g, "").replace(/\s+/g, " ").trim();

export function kindOf(code) {
  if (/-SS\d+A$/.test(code)) return "none"; // cards only: no pack opening for this set
  if (/^BT0[12]$/.test(code)) return "booster-early";
  if (/-UB-C\d/.test(code) || /-UB\d/.test(code)) return "ultimate";
  if (/BT\d+A$/.test(code) || code === "X-CBT") return "compilation";
  if (/CBT/.test(code)) return "climax";
  if (/EB\d/.test(code)) return /^EB/.test(code) ? "extra-early" : "extra";
  if (/CP\d/.test(code)) return "character";
  if (/^H-BT/.test(code)) return "booster-hundred";
  if (/^BT0/.test(code)) return "booster";
  if (/^D-BT/.test(code)) return "booster-d";
  return "booster-secret"; // X, X2, S main boosters
}

// Parses both the {{CardList|...}} template rows and the older wikitable rows.
export function parseCards(w) {
  const out = [];
  for (const m of w.matchAll(/\{\{CardList\|([^}]*)\}\}/g)) {
    const p = m[1].split("|").map(unlink);
    if (p.length >= 6) out.push({ number: p[1], name: p[2], type: p[3], world: p[4], rarity: p[5] });
  }
  if (out.length) return out;
  for (const row of w.split(/\n\|-/)) {
    const cells = row.split("\n").filter((l) => l.startsWith("|") && !l.startsWith("|}"))
      .map((l) => unlink(l.replace(/^\|\s*(style="[^"]*"\s*\|)?/, "")));
    if (cells.length >= 6 && /\/\d/.test(cells[1])) out.push({ number: cells[1], name: cells[2], type: cells[3], world: cells[4], rarity: cells[5] });
  }
  return out;
}

// "RRR+SP" means an RRR card that also has an SP version; "Secret"/"SECRET" are the same rarity.
export function normRarity(c) {
  const parts = c.rarity.toUpperCase().split("+").map((x) => x.trim());
  const base = parts[0] === "SECRET" ? "SECRET" : parts[0] === "????" ? "?" : parts[0];
  return { ...c, rarity: base, ...(parts.length > 1 ? { alt: parts.slice(1) } : {}) };
}

async function page(title) {
  const u = `${API}?action=parse&prop=wikitext&format=json&redirects=1&page=${encodeURIComponent(title)}`;
  for (let i = 0; i < 4; i++) {
    const r = await fetch(u);
    if (r.ok) return (await r.json()).parse;
    await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
  }
  throw new Error(`fetch failed: ${title}`);
}

async function main() {
  const sets = [], cards = [];
  for (const title of TITLES) {
    const p = await page(title);
    const w = p.wikitext["*"];
    const code = unlink((w.match(/\|\s*Box title\s*=\s*([^:\n]*)/) || [, title])[1]).replace(/^S Booster Set 7$/, "S-BT07").replace(/^S Special Series 1 Alternative$/, "S-SS01A");
    const name = title.split(": ").slice(1).join(": ");
    const id = code === "H-BT01" ? (name.startsWith("Giga") ? "H-BT01-JP" : "H-BT01") : code;
    const lang0 = JP_ONLY.has(code) || JP_ONLY.has(`${code} ${name.split(" ").slice(0, 2).join(" ")}`) ? "JP" : "EN";
    const lang = lang0;
    // Newer pages keep the card table on SetList:BFE-<code> (English) and SetList:BF-<code> (Japanese) subpages.
    const tabs = [...w.matchAll(/SetList:(BFE?-[^|\n]+)\|/g)].map((m) => m[1]);
    const pick = tabs.find((t) => t.startsWith(lang === "EN" ? "BFE-" : "BF-")) || tabs[0];
    const src = pick ? (await page(`SetList:${pick}`)).wikitext["*"] : w;
    const seen = new Set();
    let rows = parseCards(src).filter((c) => !/TH$/.test(c.number));
    // Some pages list English and Japanese prints together; English sets keep the EN-numbered rows.
    if (lang === "EN" && rows.some((c) => /EN$/.test(c.number))) rows = rows.filter((c) => /EN$/.test(c.number));
    const list = rows.filter((c) => !seen.has(c.number) && seen.add(c.number)).map(normRarity);
    sets.push({ id, code, name, kind: kindOf(code), lang, wiki: `https://buddyfight.fandom.com/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`, cardCount: list.length });
    for (const c of list) cards.push({ set: id, ...c, wiki: `https://buddyfight.fandom.com/wiki/${encodeURIComponent(c.name.replace(/ /g, "_"))}` });
    console.log(id.padEnd(10), String(list.length).padStart(4), name);
  }
  mkdirSync("src/data", { recursive: true });
  writeFileSync("src/data/sets.json", JSON.stringify(sets, null, 1));
  writeFileSync("src/data/cards.json", JSON.stringify(cards));
  console.log(`sets ${sets.length}, cards ${cards.length}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
