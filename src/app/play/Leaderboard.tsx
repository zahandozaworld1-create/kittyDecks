"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Row = { user_id: string; rating: number; wins: number; losses: number; profiles: { username: string | null } | null };

// One player's ranked rating, or null before their first ranked game.
export function useRating(id: string | null) {
  const [r, setR] = useState<{ id: string; rating: number; wins: number; losses: number } | null>(null);
  useEffect(() => {
    if (!supabase || !id) return;
    void supabase.from("ratings").select("rating, wins, losses").eq("user_id", id).maybeSingle().then(({ data }) => setR(data && { id, ...data }));
  }, [id]);
  return r?.id === id ? r : null;
}

export function Leaderboard() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    if (!supabase) return;
    void supabase.from("ratings").select("user_id, rating, wins, losses, profiles(username)").order("rating", { ascending: false }).limit(50)
      .then(({ data }) => setRows((data ?? []) as unknown as Row[]));
  }, []);
  if (!supabase) return null;
  return (
    <section className="max-w-3xl space-y-2">
      <h2 className="text-xl font-bold">Ranked leaderboard</h2>
      {!rows ? <p className="text-sm text-zinc-500">Loading…</p>
        : !rows.length ? <p className="text-sm text-zinc-400">No ranked games yet. Win one to top the board.</p>
        : (
          <table className="w-full text-sm">
            <thead className="text-left text-zinc-400"><tr><th className="py-1 pr-2">#</th><th className="pr-2">Player</th><th className="pr-2 text-right">Rating</th><th className="text-right">Won / lost</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.user_id} className="border-t border-zinc-800">
                  <td className="py-1 pr-2 text-zinc-500">{i + 1}</td>
                  <td className="pr-2">{r.profiles?.username ?? "Player"}</td>
                  <td className="pr-2 text-right font-semibold text-amber-300">{r.rating}</td>
                  <td className="text-right text-zinc-400">{r.wins} / {r.losses}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
    </section>
  );
}
