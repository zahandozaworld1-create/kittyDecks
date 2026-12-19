import type { Metadata } from "next";
import { PublicDecks } from "./PublicDecks";

export const metadata: Metadata = { title: "Public decks · KittyDecks" };

export default function PublicDecksPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Public decks</h1>
      <p className="text-sm text-zinc-400">Decks players have shared. Open one to see its cards, copy it into your own decks or export it.</p>
      <PublicDecks />
    </div>
  );
}
