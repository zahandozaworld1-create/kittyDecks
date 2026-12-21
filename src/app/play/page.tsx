import type { Metadata } from "next";
import { Lobby } from "./Lobby";
import { Leaderboard } from "./Leaderboard";

export const metadata: Metadata = { title: "Play · KittyDecks" };

export default function PlayPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Play online</h1>
      <p className="max-w-2xl text-sm text-zinc-400">
        Each card only offers what the rulebook allows, your opponent can answer with counters, and the game ends when a fighter runs out of life.
        Practise against the computer, find a random opponent, or make a room and send a friend the link. You&apos;ll need a deck with a flag and a buddy.
      </p>
      <Lobby />
      <Leaderboard />
    </div>
  );
}
