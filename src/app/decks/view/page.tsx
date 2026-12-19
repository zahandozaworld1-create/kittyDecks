import type { Metadata } from "next";
import { cards } from "@/lib/data";
import { DeckView } from "./DeckView";

export const metadata: Metadata = { title: "Deck · KittyDecks" };

export default function DeckViewPage() {
  return <DeckView cards={cards} />;
}
