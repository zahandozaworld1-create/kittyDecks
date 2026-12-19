import type { Metadata } from "next";
import { cards } from "@/lib/data";
import { Table } from "./Table";

export const metadata: Metadata = { title: "Game room · KittyDecks" };

export default function RoomPage() {
  return <Table cards={cards} />;
}
