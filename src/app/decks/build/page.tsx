import { cards } from "@/lib/data";
import { DeckBuilder } from "./DeckBuilder";

export default function BuildPage() {
  return <DeckBuilder cards={cards} />;
}
