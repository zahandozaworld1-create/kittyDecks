import { cards, setOptions } from "@/lib/data";
import { CardBrowser } from "@/components/CardBrowser";

export default function CollectionPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">My collection</h1>
      <p className="text-sm text-zinc-400">Signed in, your collection follows your account; otherwise it stays in this browser.</p>
      <CardBrowser cards={cards} sets={setOptions} ownedOnly />
    </div>
  );
}
