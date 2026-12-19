import { cards, setOptions } from "@/lib/data";
import { CardBrowser } from "@/components/CardBrowser";

export default function CardList() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Card list</h1>
      <CardBrowser cards={cards} sets={setOptions} />
    </div>
  );
}
