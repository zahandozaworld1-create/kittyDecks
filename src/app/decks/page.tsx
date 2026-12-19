import Link from "next/link";
import { DeckList } from "./DeckList";

export default function DecksPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">My decks</h1>
      <p className="text-sm text-zinc-400">Saved in this browser, and to your account when you&apos;re signed in. <Link href="/decks/public" className="text-amber-300 hover:underline">Browse public decks</Link>.</p>
      <DeckList />
    </div>
  );
}
