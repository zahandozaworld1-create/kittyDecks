// Fetches each card's game facts from the Buddyfight Wiki into src/data/meta.json: size, power, critical, defense,
// attributes, its own keywords and simple costs. Only these facts are kept, never the card text.
// Run: node scripts/build-meta.mjs (after build-cards and build-starters).
import { readFileSync, writeFileSync } from "node:fs";

const API = "https://buddyfight.fandom.com/api.php";
const field = (w, k) => (w.match(new RegExp(`\\|\\s*${k}\\s*=([^\\n]*)`)) || [, ""])[1].trim();
const num = (s) => (/^-?\d+$/.test(s) ? Number(s) : undefined);

// The card's ability box ends at the closing }} of the CardTable or at the next |field=.
export function abilityOf(w) {
  const m = w.match(/\|\s*ability\s*=([\s\S]*?)(?:\n\|\s*[\w ]+\s*=|\n\}\})/);
  return m ? m[1] : "";
}

// Tags that are the card's own keywords. {{KW|X}} is not: it names a keyword in running text ("gains [Move]").
const KEYWORDS = {
  Move: "Move", DoubleAttack: "Double Attack", "Double Attack": "Double Attack", TripleAttack: "Triple Attack", "Triple Attack": "Triple Attack",
  QuadrupleAttack: "Quadruple Attack", "Quadruple Attack": "Quadruple Attack", HextupleAttack: "Hextuple Attack", "Hextuple Attack": "Hextuple Attack",
  Penetrate: "Penetrate", Soulguard: "Soulguard", Counterattack: "Counterattack", "Equipment Change": "Equipment Change", EquipmentChange: "Equipment Change",
  Lifelink: "Lifelink", Transform: "Transform", Ride: "Ride", Station: "Station", Dragonify: "Dragonify", Set: "Set", Crossnize: "Crossnize",
  "Impact Transform": "Impact Transform", ImpactTransform: "Impact Transform", Ambush: "Ambush", Purge: "Purge", "Weaponry Link": "Weaponry Link",
  WeaponryLink: "Weaponry Link", "CHAOS Territory": "CHAOS Territory", "Chaos Territory": "CHAOS Territory", ChaosTerritory: "CHAOS Territory",
  "D-Share": "D-Share", "D Share": "D-Share", Counter: "Counter",
};

// "You may only cast this card ..." limits, as codes the rules engine checks (see rules.ts unmet()).
// Wording it can't follow (e.g. "when your opponent casts a spell") is left out: the players judge those.
const plain = (t) => t.replace(/\{\{\s*(?:AT|AR|KW)\s*\|([^|}]+)[^}]*\}\}/g, "<$1>").replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").replace(/[’‘]/g, "'");
export function whenOf(ability) {
  const out = [];
  for (const m of plain(ability).matchAll(/You may only (?:cast|use|call|equip) this card([^.]*)\./gi)) {
    const t = m[1].toLowerCase();
    if (/during an attack on your opponent's turn|during an attack by your opponent|during your opponent's attack/.test(t)) out.push("attacked");
    if (/(if|when) you are being attacked/.test(t)) out.push("fighterAttacked");
    if (/(if|when) (a|your) monster(s)?( on your field)? (is|are) being attacked/.test(t)) out.push("monsterAttacked");
    if (/during your opponent's turn/.test(t) && !out.includes("attacked")) out.push("oppTurn");
    if (/during your turn/.test(t)) out.push("myTurn");
    if (/during your final phase/.test(t)) out.push("myFinal");
    if (/during (each|either|any) player's attack phase|during the attack phase/.test(t)) out.push("attackPhase");
    if (/no monsters? (on|in) (your|the) center|(do not|don't) have a monster (on|in) (your|the) center|your center is empty/.test(t)) out.push("centerEmpty");
    if (/no monsters on your field|(do not|don't) have (a monster|monsters) on your field/.test(t)) out.push("noMonsters");
    if (/attacked three (times or more|or more times)/.test(t)) out.push("atk3");
    const life = t.match(/your life is (\d+) or less|you have (\d+) life or less/);
    if (life) out.push(`life<=${life[1] ?? life[2]}`);
    const src = plain(m[1]);
    for (const a of src.matchAll(/<([^>]+)> item equipped/gi)) out.push(`item:${a[1].trim()}`);
    for (const a of src.matchAll(/(?:have an?|if an?|when an?) <([^>]+)> (?:monster |card )?(?:is )?on your field/gi)) out.push(`field:${a[1].trim()}`);
    for (const a of src.matchAll(/a card with <([^>]+)> is on your field/gi)) out.push(`field:${a[1].trim()}`);
    for (const a of src.matchAll(/a card with both <([^>]+)> and <([^>]+)> is on your field/gi)) out.push(`field:${a[1].trim()}&${a[2].trim()}`);
    for (const a of src.matchAll(/a monster with <([^>]+)> in its card name on your field/gi)) out.push(`name:${a[1].trim()}`);
  }
  return [...new Set(out)];
}

export function metaOf(w) {
  const ab = abilityOf(w);
  const k = [];
  let lifelink;
  for (const m of ab.matchAll(/\{\{\s*([^|}]+?)\s*(\|[^}]*)?\}\}/g)) {
    const kw = KEYWORDS[m[1]];
    if (!kw) continue;
    if (kw === "Lifelink") lifelink = Math.max(lifelink ?? 0, num((m[2] ?? "").slice(1).trim()) ?? 1);
    if (!k.includes(kw)) k.push(kw);
  }
  // Costs: only "pay N gauge" and "pay N life" are understood; anything else is left to the players.
  const cost = (name) => {
    const c = (ab.match(new RegExp(`\\{\\{\\s*${name}\\s*\\|([^}]*)\\}\\}`, "i")) || [, ""])[1];
    if (!c) return undefined;
    const g = c.match(/pay (\d+) \[?\[?gauge/i), l = c.match(/pay (\d+) \[?\[?life/i);
    const other = c.replace(/pay \d+ \[?\[?(gauge|life)\]?\]?/gi, "").replace(/[\s,.&]|and/gi, "");
    return { gauge: g ? Number(g[1]) : 0, life: l ? Number(l[1]) : 0, ...(other ? { other: true } : {}) };
  };
  const attrs = [...w.matchAll(/\|\s*attribute\d*\s*=([^\n]*)/g)].map((m) => m[1].replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").trim()).filter(Boolean);
  const out = { size: num(field(w, "size")), power: num(field(w, "power")), critical: num(field(w, "critical")), defense: num(field(w, "defense")), attrs, k };
  if (lifelink) out.lifelink = lifelink;
  const when = whenOf(ab);
  if (when.length) out.when = when;
  for (const [key, name] of [["call", "Call Cost"], ["cast", "Cast Cost"], ["equip", "Equip Cost"]]) { const c = cost(name); if (c) out[key] = c; }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));
}

async function main() {
  const cards = [...JSON.parse(readFileSync("src/data/cards.json", "utf8")), ...JSON.parse(readFileSync("src/data/starters.json", "utf8")).flatMap((s) => s.list)];
  const names = [...new Set(cards.map((c) => c.name))];
  const meta = {}, missing = [], tags = {};
  for (let i = 0; i < names.length; i += 50) {
    const batch = names.slice(i, i + 50);
    const url = `${API}?action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(batch.join("|"))}`;
    let j;
    for (let t = 0; t < 4 && !j; t++) { const r = await fetch(url); if (r.ok) j = await r.json(); else await new Promise((res) => setTimeout(res, 2000 * (t + 1))); }
    if (!j) throw new Error(`batch ${i} failed`);
    // Map each requested name through normalisation and redirects to its page.
    const alias = new Map(batch.map((n) => [n, n]));
    for (const r of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) for (const [n, cur] of alias) if (cur === r.from) alias.set(n, r.to);
    const pages = new Map(j.query.pages.map((p) => [p.title, p]));
    for (const [n, title] of alias) {
      const w = pages.get(title)?.revisions?.[0]?.slots?.main?.content;
      if (!w) { missing.push(n); continue; }
      meta[n] = metaOf(w);
      for (const m of abilityOf(w).matchAll(/\{\{\s*([^|}]+)/g)) tags[m[1].trim()] = (tags[m[1].trim()] ?? 0) + 1;
    }
    process.stdout.write(`\r${Math.min(i + 50, names.length)}/${names.length}`);
    await new Promise((res) => setTimeout(res, 300));
  }
  writeFileSync("src/data/meta.json", JSON.stringify(meta));
  console.log(`\nmeta for ${Object.keys(meta).length}, missing ${missing.length}: ${missing.slice(0, 15).join("; ")}`);
  writeFileSync(process.env.TAGS_OUT ?? "/dev/null", JSON.stringify(Object.entries(tags).sort((a, b) => b[1] - a[1])));
}

if (import.meta.url === `file://${process.argv[1]}`) main();
