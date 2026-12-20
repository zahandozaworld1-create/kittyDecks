"use client";
import { useMemo, useState } from "react";
import type { Card } from "@/lib/packs";
import { CardFrame } from "@/components/CardFrame";
import { useCollection } from "@/lib/collection";

type SetOpt = { id: string; code: string; name: string };
const PAGE = 120;

// Search and filters over all cards; with ownedOnly it shows the user's collection with copy counts.
export function CardBrowser({ cards, sets, ownedOnly = false }: { cards: Card[]; sets: SetOpt[]; ownedOnly?: boolean }) {
  const { col } = useCollection();
  const [q, setQ] = useState("");
  const [set, setSet] = useState("");
  const [type, setType] = useState("");
  const [rarity, setRarity] = useState("");
  const [world, setWorld] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const opts = useMemo(() => {
    const uniq = (k: keyof Card) => [...new Set(cards.map((c) => String(c[k] ?? "")))].filter(Boolean).sort();
    const worlds = [...new Set(cards.flatMap((c) => c.world.split("/").map((w) => w.trim())))].filter((w) => w && w !== "-").sort();
    return { types: uniq("type"), rarities: uniq("rarity"), worlds };
  }, [cards]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return cards.filter((c) =>
      (!ownedOnly || col[c.number]) && (!set || c.set === set) && (!type || c.type === type) &&
      (!rarity || c.rarity === rarity) && (!world || c.world.includes(world)) &&
      (!s || c.name.toLowerCase().includes(s) || c.number.toLowerCase().includes(s)));
  }, [cards, col, ownedOnly, q, set, type, rarity, world]);

  const sel = "rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm";
  const owned = Object.entries(col).reduce((a, [k, n]) => (k.includes("#") ? a : a + n), 0); // "#SP" keys only unlock art
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="Search name or card number"
          aria-label="Search cards" className={`${sel} min-w-60 flex-1`} />
        <select aria-label="Set" value={set} onChange={(e) => setSet(e.target.value)} className={sel}>
          <option value="">All sets</option>
          {sets.map((s) => <option key={s.id} value={s.id}>{s.code} {s.name}</option>)}
        </select>
        <select aria-label="World" value={world} onChange={(e) => setWorld(e.target.value)} className={sel}>
          <option value="">All worlds</option>{opts.worlds.map((w) => <option key={w}>{w}</option>)}
        </select>
        <select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)} className={sel}>
          <option value="">All types</option>{opts.types.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select aria-label="Rarity" value={rarity} onChange={(e) => setRarity(e.target.value)} className={sel}>
          <option value="">All rarities</option>{opts.rarities.map((r) => <option key={r}>{r}</option>)}
        </select>
      </div>
      <p className="text-sm text-zinc-400">
        {shown.length.toLocaleString()} cards{ownedOnly ? ` · ${owned.toLocaleString()} copies owned` : ""}
      </p>
      {ownedOnly && owned === 0 && <p className="text-zinc-400">No cards yet. Open a box on the Packs page.</p>}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
        {shown.slice(0, limit).map((c) => <CardFrame key={c.set + c.number} card={c} count={ownedOnly ? col[c.number] : undefined} />)}
      </div>
      {shown.length > limit && (
        <button onClick={() => setLimit(limit + PAGE)} className="rounded-lg border border-zinc-700 px-4 py-2 hover:border-zinc-500">Show more</button>
      )}
    </div>
  );
}
