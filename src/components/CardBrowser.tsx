"use client";
import { useMemo, useState } from "react";
import type { Card } from "@/lib/packs";
import { CardFrame } from "@/components/CardFrame";
import { useCollection } from "@/lib/collection";
import Link from "next/link";
import { setProgress } from "@/lib/packs";
import { sets as boosters, SERIES } from "@/lib/data";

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
  const [show, setShow] = useState<"owned" | "missing">("owned");
  const missing = ownedOnly && show === "missing";

  const opts = useMemo(() => {
    const uniq = (k: keyof Card) => [...new Set(cards.map((c) => String(c[k] ?? "")))].filter(Boolean).sort();
    const worlds = [...new Set(cards.flatMap((c) => c.world.split("/").map((w) => w.trim())))].filter((w) => w && w !== "-").sort();
    return { types: uniq("type"), rarities: uniq("rarity"), worlds };
  }, [cards]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return cards.filter((c) =>
      (!ownedOnly || (missing ? !col[c.number] : col[c.number])) && (!set || c.set === set) && (!type || c.type === type) &&
      (!rarity || c.rarity === rarity) && (!world || c.world.includes(world)) &&
      (!s || c.name.toLowerCase().includes(s) || c.number.toLowerCase().includes(s)));
  }, [cards, col, ownedOnly, missing, q, set, type, rarity, world]);

  const sel = "max-w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm";
  const owned = Object.entries(col).reduce((a, [k, n]) => (k.includes("#") ? a : a + n), 0); // "#SP" keys only unlock art
  return (
    <div className="space-y-4">
      {ownedOnly && <SetProgress cards={cards} col={col} onMissing={(id) => { setSet(id); setShow("missing"); setLimit(PAGE); document.getElementById("kd-browse")?.scrollIntoView({ behavior: "smooth" }); }} />}
      <div id="kd-browse" className="flex scroll-mt-24 flex-wrap gap-2">
        {ownedOnly && (
          <select aria-label="Show" value={show} onChange={(e) => setShow(e.target.value as "owned" | "missing")} className={sel}>
            <option value="owned">Cards I own</option><option value="missing">Cards I&apos;m missing</option>
          </select>
        )}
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
        {shown.length.toLocaleString()} cards{ownedOnly ? (missing ? " missing" : ` · ${owned.toLocaleString()} copies owned`) : ""}
      </p>
      {ownedOnly && !missing && owned === 0 && <p className="text-zinc-400">No cards yet. Open a box on the Packs page.</p>}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
        {shown.slice(0, limit).map((c) => missing ? (
          <div key={c.set + c.number} className="relative">
            <div className="opacity-50 grayscale"><CardFrame card={c} /></div>
            <Link href={`/packs/${c.set}`} className="absolute inset-x-1 bottom-1 rounded bg-black/80 px-1 py-0.5 text-center text-[10px] font-semibold text-amber-300 hover:bg-black">Find in {c.set}</Link>
          </div>
        ) : <CardFrame key={c.set + c.number} card={c} count={ownedOnly ? col[c.number] : undefined} />)}
      </div>
      {shown.length > limit && (
        <button onClick={() => setLimit(limit + PAGE)} className="rounded-lg border border-zinc-700 px-4 py-2 hover:border-zinc-500">Show more</button>
      )}
    </div>
  );
}

// Each booster set's completion: distinct cards and SP arts owned. Sets you've started come first.
function SetProgress({ cards, col, onMissing }: { cards: Card[]; col: Record<string, number>; onMissing: (set: string) => void }) {
  const [all, setAll] = useState(false);
  const rows = useMemo(() => boosters.map((s) => ({ s, p: setProgress(cards.filter((c) => c.set === s.id), col), series: SERIES.find((x) => x.test(s))?.name }))
    .filter((r) => r.p.total).sort((a, b) => b.p.have / b.p.total - a.p.have / a.p.total), [cards, col]);
  const have = rows.reduce((a, r) => a + r.p.have, 0), total = rows.reduce((a, r) => a + r.p.total, 0);
  const shown = all ? rows : rows.filter((r) => r.p.have).slice(0, 12);
  const pct = (a: number, b: number) => `${Math.floor((a / b) * 100)}%`;
  return (
    <section aria-label="Set progress" className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Set progress</h2>
        <p className="text-sm text-zinc-400">{have.toLocaleString()} of {total.toLocaleString()} booster cards · {((have / total) * 100).toFixed(1)}%</p>
      </div>
      {shown.length === 0 && <p className="text-sm text-zinc-400">No sets started yet.</p>}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map(({ s, p, series }) => (
          <li key={s.id} className="rounded-lg border border-zinc-800 p-2.5">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate"><b>{s.code}</b> <span className="text-zinc-400">{s.name}</span></span>
              <span className="shrink-0 font-semibold text-amber-300">{pct(p.have, p.total)}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label={`${s.code} progress`} aria-valuenow={p.have} aria-valuemax={p.total}>
              <div className="h-full bg-amber-400" style={{ width: pct(p.have, p.total) }} />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
              <span>{p.have}/{p.total} cards{p.spTotal ? ` · ${p.spHave}/${p.spTotal} SP` : ""}{series ? ` · ${series}` : ""}</span>
              {p.have < p.total && <button onClick={() => onMissing(s.id)} className="text-sky-300 hover:underline">Missing</button>}
              <Link href={`/packs/${s.id}`} className="text-sky-300 hover:underline">Open packs</Link>
            </div>
          </li>
        ))}
      </ul>
      <button onClick={() => setAll(!all)} className="text-sm text-sky-300 hover:underline">{all ? "Only sets I've started" : `All ${rows.length} sets`}</button>
    </section>
  );
}
