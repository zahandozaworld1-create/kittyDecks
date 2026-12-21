"use client";
import { useEffect, useState } from "react";
import { supabase, useUser } from "@/lib/supabase";
import Player, { methodName } from "./Player";

type Day = { day: string; views: number; visitors: number; signups: number };
type PlayerRow = { id: string; username: string | null; joined: string; seen: string | null; method: string; cards: number; decks: number; rating: number | null };
type Stats = {
  players: PlayerRow[];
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
  const [token, setToken] = useState("");
  // The open player's id lives in the address (#player=<id>), so the phone's back button returns to the list.
  const [player, setPlayer] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setPlayer(location.hash.match(/^#player=([0-9a-f-]{36})$/)?.[1] ?? null);
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  const open = (id: string) => { location.hash = `player=${id}`; scrollTo(0, 0); };

  useEffect(() => {
    if (!user || !supabase) return;
    let live = true;
    supabase.auth.getSession().then(async ({ data }) => {
      const t = data.session?.access_token ?? "";
      const res = await fetch("/api/admin", { headers: { Authorization: `Bearer ${t}` } });
      if (!live) return;
      setToken(t);
      setStats(res.ok ? await res.json() : "denied");
    });
    return () => { live = false; };
  }, [user]);

  // Everyone but the owner sees the same "not found" as any missing page.
  if (!user || stats === "denied") return <p className="py-20 text-center text-zinc-400">This page could not be found.</p>;
  if (!stats) return <p className="py-20 text-center text-zinc-400" role="status">Loading…</p>;
  if (player) return <Player key={player} id={player} token={token} open={open} back={() => history.back()} />;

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

      <Players rows={stats.players} open={open} />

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

function Players({ rows, open }: { rows: PlayerRow[]; open: (id: string) => void }) {
  const [q, setQ] = useState("");
  const shown = rows.filter((r) => !q || (r.username ?? "").toLowerCase().includes(q.toLowerCase()) || r.id.startsWith(q));
  const day = (d: string | null) => (d ? new Date(d).toLocaleDateString("en", { day: "numeric", month: "short" }) : "–");
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
      <h2 className="text-lg font-bold">Players <span className="text-sm font-normal text-zinc-400">· {rows.length}</span></h2>
      <input aria-label="Search players" placeholder="Search by username" value={q} onChange={(e) => setQ(e.target.value)}
        className="my-3 w-full max-w-sm rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-sm">
          <thead><tr className="text-zinc-400">
            <th className="pb-1 text-left">Player</th><th className="pb-1 text-left">Signs in with</th><th className="pb-1 text-right">Cards</th>
            <th className="pb-1 text-right">Decks</th><th className="pb-1 text-right">Rating</th><th className="pb-1 text-right">Joined</th><th className="pb-1 text-right">Last seen</th>
          </tr></thead>
          <tbody>{shown.map((r) => (
            <tr key={r.id} className="border-t border-zinc-800">
              <td className="py-1.5"><button onClick={() => open(r.id)} className="text-left text-amber-300 underline">{r.username ?? <span className="text-zinc-400">No username</span>}</button></td>
              <td>{methodName(r.method)}</td>
              <td className="text-right tabular-nums">{num(r.cards)}</td>
              <td className="text-right tabular-nums">{num(r.decks)}</td>
              <td className="text-right tabular-nums">{r.rating ?? "–"}</td>
              <td className="text-right">{day(r.joined)}</td>
              <td className="text-right">{day(r.seen)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {shown.length === 0 && <p className="text-sm text-zinc-500">No players match.</p>}
    </section>
  );
}
