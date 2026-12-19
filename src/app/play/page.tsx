import type { Metadata } from "next";
import { Lobby } from "./Lobby";

export const metadata: Metadata = { title: "Play · KittyDecks" };

export default function PlayPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Play online</h1>
      <p className="max-w-2xl text-sm text-zinc-400">
        A free-play table like a real one: you move your own cards, and the site doesn&apos;t enforce the rules.
        Find a random opponent or make a room and send a friend the link. You&apos;ll need a deck with a flag and a buddy.
      </p>
      <Lobby />
    </div>
  );
}
