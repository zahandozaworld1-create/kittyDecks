import { DeckList } from "./DeckList";

export default function DecksPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">My decks</h1>
      <p className="text-sm text-zinc-400">Saved in this browser for now. Public decks come with accounts.</p>
      <DeckList />
    </div>
  );
}
