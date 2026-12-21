"use client";
import { useEffect, useState } from "react";

type CardRow = { number: string; copies: number; name: string; set: string; rarity: string; type: string; img?: string };
type Detail = {
  id: string; username: string | null; joined: string; seen: string | null; method: string; discord: string | null;
  starter: string | null; lastOpen: string | null; rating: { rating: number; wins: number; losses: number } | null;
  collection: CardRow[];
  decks: { id: string; name: string; public: boolean; updated: string; flag: CardRow | null; buddy: CardRow | null; cards: CardRow[] }[];
  friends: { id: string; username: string | null; accepted: boolean }[];
  matches: { id: string; ranked: boolean; result: string; at: string }[];
};

const date = (d: string | null) => (d ? new Date(d).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" }) : "never");
export const methodName = (m: string) => ({ username: "Username", discord: "Discord", google: "Google" })[m] ?? "Email link";
const box = "rounded-xl border border-zinc-800 bg-zinc-900/60 p-4";

export default function Player({ id, token, open, back }: { id: string; token: string; open: (id: string) => void; back: () => void }) {
  const [p, setP] = useState<Detail | "error" | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/admin?player=${id}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (r) => { const body = r.ok ? await r.json() : "error"; if (live) setP(body); });
    return () => { live = false; };
  }, [id, token]);

  const backButton = <button onClick={back} className="text-sm text-amber-300 underline">← All players</button>;
  if (p === "error") return <div className="space-y-3">{backButton}<p className="text-zinc-400">Couldn&apos;t load this player.</p></div>;
  if (!p) return <div className="space-y-3">{backButton}<p role="status" className="text-zinc-400">Loading…</p></div>;

  const total = p.collection.reduce((a, c) => a + c.copies, 0);
  const shown = q ? p.collection.filter((c) => `${c.name} ${c.number}`.toLowerCase().includes(q.toLowerCase())) : p.collection;
  const sets = [...new Set(shown.map((c) => c.set))];
  return (
    <div className="space-y-6">
      {backButton}
      <header className={box}>
        <h2 className="text-2xl font-bold">{p.username ?? <span className="text-zinc-400">No username yet</span>}</h2>
        <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
          <Field k="Signs in with" v={methodName(p.method) + (p.discord ? ` (${p.discord})` : "")} />
          <Field k="Joined" v={date(p.joined)} />
          <Field k="Last signed in" v={date(p.seen)} />
          <Field k="Starter deck" v={p.starter ?? "not taken"} />
          <Field k="Last pack opened" v={date(p.lastOpen)} />
          <Field k="Ranked" v={p.rating ? `${p.rating.rating} rating · ${p.rating.wins} W ${p.rating.losses} L` : "unrated"} />
        </dl>
        <p className="mt-2 text-xs text-zinc-500">Player id {p.id}</p>
      </header>

      <section className={box}>
        <h3 className="text-lg font-bold">Collection <span className="text-sm font-normal text-zinc-400">· {total.toLocaleString("en")} cards, {p.collection.length.toLocaleString("en")} different</span></h3>
        {p.collection.length > 0 && (
          <input aria-label="Search this collection" placeholder="Search cards" value={q} onChange={(e) => setQ(e.target.value)}
            className="my-3 w-full max-w-sm rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
        )}
        {p.collection.length === 0 ? <p className="mt-2 text-sm text-zinc-500">No cards yet.</p> : sets.map((s) => {
          const list = shown.filter((c) => c.set === s);
          return (
            <details key={s} className="border-t border-zinc-800 py-2" open={!!q}>
              <summary className="cursor-pointer font-semibold">{s || "Other"} <span className="text-sm font-normal text-zinc-400">· {list.reduce((a, c) => a + c.copies, 0)} cards</span></summary>
              <CardList cards={list} />
            </details>
          );
        })}
      </section>

      <section className={box}>
        <h3 className="mb-2 text-lg font-bold">Decks <span className="text-sm font-normal text-zinc-400">· {p.decks.length}</span></h3>
        {p.decks.length === 0 ? <p className="text-sm text-zinc-500">No decks yet.</p> : p.decks.map((d) => (
          <details key={d.id} className="border-t border-zinc-800 py-2">
            <summary className="cursor-pointer">
              <span className="font-semibold">{d.name}</span>{" "}
              <span className="text-sm text-zinc-400">· {d.cards.reduce((a, c) => a + c.copies, 0)} cards · {d.public ? "public" : "private"} · edited {date(d.updated)}</span>
            </summary>
            <p className="mt-1 text-sm text-zinc-400">Flag: {d.flag?.name ?? "none"} · Buddy: {d.buddy?.name ?? "none"}</p>
            <CardList cards={d.cards} />
          </details>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={box}>
          <h3 className="mb-2 text-lg font-bold">Friends</h3>
          {p.friends.length === 0 ? <p className="text-sm text-zinc-500">None yet.</p> : (
            <ul className="space-y-1 text-sm">{p.friends.map((f) => (
              <li key={f.id}>
                <button onClick={() => open(f.id)} className="text-amber-300 underline">{f.username ?? "No username"}</button>
                {!f.accepted && <span className="text-zinc-500"> · request pending</span>}
              </li>
            ))}</ul>
          )}
        </section>
        <section className={box}>
          <h3 className="mb-2 text-lg font-bold">Recent online games</h3>
          {p.matches.length === 0 ? <p className="text-sm text-zinc-500">None yet.</p> : (
            <ul className="space-y-1 text-sm">{p.matches.map((m) => (
              <li key={m.id}>{date(m.at)} · {m.ranked ? "Ranked" : "Casual"} · <span className={m.result === "won" ? "text-emerald-300" : m.result === "lost" ? "text-red-300" : "text-zinc-400"}>{m.result}</span></li>
            ))}</ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Field({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-zinc-500">{k}</dt><dd className="text-zinc-100">{v}</dd></div>;
}

function CardList({ cards }: { cards: CardRow[] }) {
  return (
    <ul className="mt-2 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
      {cards.map((c) => (
        <li key={c.number} className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- the wiki's own picture, unchanged */}
          {c.img ? <img src={c.img} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-10 w-7 shrink-0 rounded-sm object-cover" /> : <span className="h-10 w-7 shrink-0 rounded-sm bg-zinc-800" />}
          <span className="min-w-0 flex-1 truncate">{c.name}</span>
          <span className="shrink-0 text-zinc-400">{c.rarity}</span>
          <span className="w-8 shrink-0 text-right tabular-nums">×{c.copies}</span>
        </li>
      ))}
    </ul>
  );
}
