"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useMe } from "./me";
import { useRating } from "./Leaderboard";

type Waiting = { id: string; name: string; since: number; seen: number };
export const roomCode = (a: string, b: string) => [a, b].sort().map((s) => s.replace(/[^a-z0-9]/gi, "").slice(-6)).join("");

export function Lobby() {
  const me = useMe();
  const router = useRouter();
  const [searching, setSearching] = useState<false | "casual" | "ranked">(false);
  const [waiting, setWaiting] = useState(0);
  const [join, setJoin] = useState("");

  useEffect(() => {
    if (!searching || !supabase || !me) return;
    const ch = supabase.channel(searching === "ranked" ? "kd-lobby-ranked" : "kd-lobby", { config: { presence: { key: me.id } } });
    // A dropped player can stay listed for a minute, so only count players seen checking in (their beat changing) lately.
    const lastBeat = new Map<string, { seen: number; at: number }>();
    let invited: { to: string; code: string; at: number } | null = null;
    let done = false;
    const go = (code: string) => { done = true; router.push(`/play/room#${code}`); };
    const pair = () => {
      if (done) return;
      const now = Date.now();
      const list = Object.values(ch.presenceState<Waiting>()).map((p) => p[0]).filter((p) => {
        if (p.id === me.id) return true;
        const prev = lastBeat.get(p.id);
        if (!prev || prev.seen !== p.seen) lastBeat.set(p.id, { seen: p.seen, at: prev ? now : 0 });
        return now - (lastBeat.get(p.id)?.at ?? 0) < 12000;
      }).sort((a, b) => a.since - b.since || a.id.localeCompare(b.id));
      setWaiting(list.length);
      // The longest-waiting player invites the next one; both move only once the invite is accepted.
      if (list[0]?.id !== me.id || !list[1] || (invited && now - invited.at < 5000)) return;
      // A ranked game's code also carries the time: the server keeps finished games, and the same two can meet again.
      invited = { to: list[1].id, code: searching === "ranked" ? `r-${roomCode(me.id, list[1].id)}${now.toString(36)}` : roomCode(me.id, list[1].id), at: now };
      void ch.send({ type: "broadcast", event: "invite", payload: { from: me.id, ...invited } });
    };
    ch.on("presence", { event: "sync" }, pair)
      .on("broadcast", { event: "invite" }, ({ payload }) => {
        if (payload.to !== me.id || done) return;
        void ch.send({ type: "broadcast", event: "accept", payload: { to: payload.from, code: payload.code } });
        go(payload.code);
      })
      .on("broadcast", { event: "accept" }, ({ payload }) => { if (payload.to === me.id && payload.code === invited?.code && !done) go(payload.code); });
    const since = Date.now();
    const beat = () => void ch.track({ id: me.id, name: me.name, since, seen: Date.now() });
    const timer = setInterval(beat, 4000);
    ch.subscribe((status) => { if (status === "SUBSCRIBED") beat(); });
    return () => { clearInterval(timer); void supabase!.removeChannel(ch); };
  }, [searching, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const signedIn = !!me && !me.id.startsWith("g-");
  const mine = useRating(signedIn ? me!.id : null);

  if (!supabase) return <p className="text-zinc-400">Online play isn&apos;t set up on this copy of the site.</p>;
  if (!me) return null;
  const btn = "rounded-lg px-4 py-2 font-semibold";

  return (
    <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <section className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-4">
        <h2 className="font-semibold">Quick match</h2>
        <p className="text-sm text-zinc-400">Playing as {me.name}. {me.id.startsWith("g-") && <><Link href="/login" className="text-amber-300 hover:underline">Sign in</Link> to use your username.</>}</p>
        <p className="text-sm text-zinc-400">A casual game against whoever is looking.</p>
        {searching === "casual" ? <Searching waiting={waiting} cancel={() => setSearching(false)} />
          : <button className={`${btn} bg-amber-400 text-black hover:bg-amber-300`} disabled={!!searching} onClick={() => setSearching("casual")}>Find a match</button>}
      </section>
      <section className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-4">
        <h2 className="font-semibold">Ranked match</h2>
        <p className="text-sm text-zinc-400">The server checks every move and keeps your hand hidden. Wins and losses change your rating.</p>
        {!signedIn ? <p className="text-sm"><Link href="/login" className="text-amber-300 hover:underline">Sign in</Link> to play ranked.</p> : <>
          <p className="text-sm">Your rating: <b className="text-amber-300">{mine?.rating ?? 1000}</b>{mine && <span className="text-zinc-400"> · {mine.wins} won, {mine.losses} lost</span>}</p>
          {searching === "ranked" ? <Searching waiting={waiting} cancel={() => setSearching(false)} />
            : <button className={`${btn} bg-amber-400 text-black hover:bg-amber-300`} disabled={!!searching} onClick={() => setSearching("ranked")}>Find a ranked match</button>}
        </>}
      </section>
      <section className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-4">
        <h2 className="font-semibold">Practice</h2>
        <p className="text-sm text-zinc-400">Play the computer any time, right here in your browser.</p>
        <button className={`${btn} bg-amber-400 text-black hover:bg-amber-300`} onClick={() => router.push(`/play/room#cpu-${crypto.randomUUID().slice(0, 8)}`)}>Play the computer</button>
      </section>
      <section className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-4">
        <h2 className="font-semibold">Play a friend</h2>
        <button className={`${btn} border border-zinc-700 hover:border-zinc-500`} onClick={() => router.push(`/play/room#${crypto.randomUUID().slice(0, 8)}`)}>Make a room</button>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const c = join.trim().split("#").pop(); if (c) router.push(`/play/room#${c}`); }}>
          <input aria-label="Room code or link" placeholder="Room code or link" value={join} onChange={(e) => setJoin(e.target.value)}
            className="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-sm" />
          <button className={`${btn} border border-zinc-700 py-1.5 text-sm`}>Join</button>
        </form>
      </section>
    </div>
  );
}

function Searching({ waiting, cancel }: { waiting: number; cancel: () => void }) {
  return (
    <>
      <p role="status" className="text-sm text-emerald-300">Looking for an opponent… {waiting > 1 ? `${waiting} players waiting` : "you're the only one waiting"}</p>
      <button className="rounded-lg border border-zinc-700 px-4 py-2 font-semibold" onClick={cancel}>Cancel</button>
    </>
  );
}
