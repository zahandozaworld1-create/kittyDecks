"use client";
import { useEffect, useState } from "react";
import { supabase, useUser } from "@/lib/supabase";

type Day = { day: string; views: number; visitors: number; signups: number };
type Stats = {
  accounts: number; new7: number; active7: number; providers: Record<string, number>; mobile: number | null; discord: number | null;
  daily: Day[]; pages: { path: string; views: number; visitors: number }[]; countries: { country: string; visitors: number }[];
  game: Record<"collectors" | "cards" | "starters" | "decks" | "publicDecks" | "matches" | "ranked" | "matches30" | "rated" | "friendships" | "cpuPlays", number>;
};

const num = (n: number | null | undefined) => (n ?? 0).toLocaleString("en");
const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" });
const region = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const countryName = (c: string) => { try { return c === "??" ? "Unknown" : region?.of(c) ?? c; } catch { return c; } };

export default function Dashboard() {
  const user = useUser();
  const [stats, setStats] = useState<Stats | "denied" | null>(null);

  useEffect(() => {
    if (!user || !supabase) return;
    let live = true;
    supabase.auth.getSession().then(async ({ data }) => {
      const res = await fetch("/api/admin", { headers: { Authorization: `Bearer ${data.session?.access_token}` } });
      if (live) setStats(res.ok ? await res.json() : "denied");
    });
    return () => { live = false; };
  }, [user]);

  // Everyone but the owner sees the same "not found" as any missing page.
  if (!user || stats === "denied") return <p className="py-20 text-center text-zinc-400">This page could not be found.</p>;
  if (!stats) return <p className="py-20 text-center text-zinc-400" role="status">Loading…</p>;

  const today = stats.daily.at(-1);
  const sum = (k: keyof Omit<Day, "day">, last = 30) => stats.daily.slice(-last).reduce((a, d) => a + Number(d[k]), 0);
  const g = stats.game;
  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-sm text-zinc-400">Only you can see this page. Page views are counted without cookies; days are in UTC.</p>
      </header>

      <section aria-label="Visitors" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Visitors today" value={num(today?.visitors)} />
        <Tile label="Page views, 7 days" value={num(sum("views", 7))} />
        <Tile label="Page views, 30 days" value={num(sum("views"))} />
        <Tile label="On phones" value={stats.mobile === null ? "–" : `${stats.mobile}%`} />
      </section>

      <Chart title="Page views per day" data={stats.daily} k="views" unit="views" />
      <Chart title="Visitors per day" data={stats.daily} k="visitors" unit="visitors" />

      <section aria-label="Accounts" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Accounts" value={num(stats.accounts)} />
        <Tile label="New this week" value={num(stats.new7)} />
        <Tile label="Signed in this week" value={num(stats.active7)} />
        <Tile label="Discord members" value={stats.discord === null ? "–" : num(stats.discord)} />
      </section>
      <p className="-mt-5 text-sm text-zinc-400">
        Sign-in methods: {Object.entries(stats.providers).map(([p, n]) => `${p === "username" ? "Username" : p === "discord" ? "Discord" : p === "google" ? "Google" : "Email link"} ${n}`).join(" · ") || "none yet"}
      </p>
      <Chart title="New accounts per day" data={stats.daily} k="signups" unit="new accounts" />

      <div className="grid gap-6 lg:grid-cols-2">
        <Table title="Top pages, 30 days" head={["Page", "Views", "Visitors"]} rows={stats.pages.map((p) => [p.path, num(p.views), num(p.visitors)])} />
        <Table title="Countries, 30 days" head={["Country", "Visitors"]} rows={stats.countries.map((c) => [countryName(c.country), num(c.visitors)])} />
      </div>

      <section aria-label="Playing" className="space-y-3">
        <h2 className="text-xl font-bold">Playing</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile label="Collectors" value={num(g.collectors)} />
          <Tile label="Cards pulled" value={num(g.cards)} />
          <Tile label="Starter decks taken" value={num(g.starters)} />
          <Tile label="Decks built" value={`${num(g.decks)}`} note={`${num(g.publicDecks)} public`} />
          <Tile label="Online games" value={num(g.matches)} note={`${num(g.matches30)} in 30 days`} />
          <Tile label="Ranked games" value={num(g.ranked)} note={`${num(g.rated)} rated players`} />
          <Tile label="Friendships" value={num(g.friendships)} />
          <Tile label="Cards played vs computer" value={num(g.cpuPlays)} />
        </div>
      </section>
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <p className="text-sm text-zinc-400">{label}</p>
      <p className="font-display text-3xl font-bold text-white">{value}</p>
      {note && <p className="text-xs text-zinc-500">{note}</p>}
    </div>
  );
}

// One measure per chart: daily bars, hover or focus a day for its number, and the same data as a table.
function Chart({ title, data, k, unit }: { title: string; data: Day[]; k: "views" | "visitors" | "signups"; unit: string }) {
  const values = data.map((d) => Number(d[k]));
  const max = Math.max(1, ...values);
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <h2 className="mb-3 text-lg font-bold">{title} <span className="text-sm font-normal text-zinc-400">· last 30 days</span></h2>
      <div className="relative">
        <span className="absolute -top-1 left-0 text-xs text-zinc-500">{num(max)}</span>
        <div className="ml-8 flex h-40 items-end gap-[2px] border-b border-zinc-700 border-t border-t-zinc-800/80">
          {data.map((d, i) => (
            <div key={d.day} tabIndex={0} role="img" aria-label={`${short(d.day)}: ${num(values[i])} ${unit}`} className="group relative flex h-full flex-1 items-end outline-none">
              <div className="w-full rounded-t bg-amber-400 group-hover:bg-amber-300 group-focus:bg-amber-300" style={{ height: `${(values[i] / max) * 100}%`, minHeight: values[i] ? 2 : 0 }} />
              <div aria-hidden className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white shadow-lg group-hover:block group-focus:block ${i > data.length / 2 ? "right-0" : "left-0"}`}>
                {short(d.day)}: <strong>{num(values[i])}</strong> {unit}
              </div>
            </div>
          ))}
        </div>
        <div className="ml-8 mt-1 flex justify-between text-xs text-zinc-500">
          <span>{short(data[0].day)}</span><span>{short(data[15].day)}</span><span>Today</span>
        </div>
      </div>
      <details className="mt-3 text-sm text-zinc-400">
        <summary className="cursor-pointer">Show as a table</summary>
        <table className="mt-2 w-full max-w-xs">
          <thead><tr><th className="text-left">Day</th><th className="text-right">{unit}</th></tr></thead>
          <tbody>{data.map((d, i) => <tr key={d.day}><td>{short(d.day)}</td><td className="text-right">{num(values[i])}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
  );
}

function Table({ title, head, rows }: { title: string; head: string[]; rows: string[][] }) {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <h2 className="mb-2 text-lg font-bold">{title}</h2>
      {rows.length === 0 ? <p className="text-sm text-zinc-500">No visits yet.</p> : (
        <table className="w-full text-sm">
          <thead><tr>{head.map((h, i) => <th key={h} className={`pb-1 text-zinc-400 ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-zinc-800">{r.map((c, i) => <td key={i} className={`py-1.5 ${i ? "text-right tabular-nums" : "break-all"}`}>{c}</td>)}</tr>)}</tbody>
        </table>
      )}
    </section>
  );
}
