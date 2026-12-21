"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, useAccount } from "@/lib/supabase";
import { acceptFriend, addFriend, invite, loadFriends, removeFriend, useOnline, type Friend } from "@/lib/friends";

export function FriendsList() {
  const { user, username } = useAccount();
  const online = useOnline();
  const router = useRouter();
  const [list, setList] = useState<Friend[] | null>(null);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const reload = () => loadFriends().then(setList, (e: Error) => setMsg({ ok: false, text: e.message }));
  useEffect(() => { if (user) void reload(); }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // A request someone sends while this page is open shows up without a reload.
  useEffect(() => {
    if (!supabase || !user) return;
    const t = setInterval(() => void reload(), 20000);
    return () => clearInterval(t);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!supabase) return <p className="text-zinc-400">Accounts aren&apos;t set up on this copy of the site.</p>;
  if (!user) return <p className="text-zinc-400"><Link href="/login" className="text-amber-300 hover:underline">Sign in</Link> to add friends.</p>;
  if (!username) return <p className="text-zinc-400"><Link href="/login" className="text-amber-300 hover:underline">Pick a username</Link> so friends can find you.</p>;
  const run = async (p: Promise<string | null>, ok: string) => { const err = await p; setMsg(err ? { ok: false, text: err } : { ok: true, text: ok }); void reload(); };
  const btn = "rounded-md border border-zinc-700 px-3 py-1 text-sm hover:border-zinc-500";
  const friends = list?.filter((f) => f.accepted).sort((a, b) => Number(online.includes(b.id)) - Number(online.includes(a.id))) ?? [];
  const incoming = list?.filter((f) => !f.accepted && !f.asked) ?? [];
  const sent = list?.filter((f) => !f.accepted && f.asked) ?? [];

  return (
    <div className="space-y-5">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void run(addFriend(name, list ?? []), `Request sent to ${name.trim()}.`).then(() => setName("")); }}>
        <input aria-label="Username" placeholder="Their username" value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-sm" />
        <button className="rounded-md bg-amber-400 px-3 py-1.5 text-sm font-semibold text-black hover:bg-amber-300">Add friend</button>
      </form>
      <p className="text-xs text-zinc-500">Your username is <b className="text-zinc-300">{username}</b>.</p>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-400" : "text-rose-400"}`}>{msg.text}</p>}

      {incoming.length > 0 && (
        <section aria-label="Friend requests" className="space-y-2">
          <h2 className="font-semibold">Requests</h2>
          {incoming.map((f) => (
            <div key={f.id} className="flex items-center gap-2 rounded-lg border border-amber-500/50 p-2 text-sm">
              <span className="flex-1">{f.name}</span>
              <button className={`${btn} border-amber-400 text-amber-300`} onClick={() => void run(acceptFriend(f.id), `You and ${f.name} are friends.`)}>Accept</button>
              <button className={btn} onClick={() => void run(removeFriend(f.id), "Request declined.")}>Decline</button>
            </div>
          ))}
        </section>
      )}

      <section aria-label="Your friends" className="space-y-2">
        <h2 className="font-semibold">Your friends {list && `(${friends.length})`}</h2>
        {list === null && <p className="text-sm text-zinc-400">Loading…</p>}
        {list && friends.length === 0 && <p className="text-sm text-zinc-400">No friends yet. Add someone by their username.</p>}
        {friends.map((f) => {
          const on = online.includes(f.id);
          return (
            <div key={f.id} className="flex items-center gap-2 rounded-lg border border-zinc-800 p-2 text-sm">
              <span className={`h-2.5 w-2.5 rounded-full ${on ? "bg-emerald-400" : "bg-zinc-600"}`} aria-hidden />
              <span className="flex-1">{f.name} <span className="text-xs text-zinc-500">{on ? "online" : "offline"}</span></span>
              <button className={`${btn} ${on ? "border-amber-400 text-amber-300" : ""}`} disabled={!on} title={on ? undefined : "They need to have KittyDecks open"}
                onClick={() => router.push(`/play/room#${invite(f.id, { id: user.id, name: username })}`)}>Invite to play</button>
              <button className={btn} aria-label={`Remove ${f.name}`} onClick={() => { if (confirm(`Remove ${f.name} from your friends?`)) void run(removeFriend(f.id), `Removed ${f.name}.`); }}>Remove</button>
            </div>
          );
        })}
      </section>

      {sent.length > 0 && (
        <section aria-label="Sent requests" className="space-y-1 text-sm text-zinc-400">
          <h2 className="font-semibold text-zinc-300">Waiting for an answer</h2>
          {sent.map((f) => <div key={f.id} className="flex items-center gap-2">{f.name}<button className="text-xs text-zinc-500 underline" onClick={() => void run(removeFriend(f.id), "Request cancelled.")}>Cancel</button></div>)}
        </section>
      )}
    </div>
  );
}
