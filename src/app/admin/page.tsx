import type { Metadata } from "next";
import Dashboard from "./Dashboard";

export const metadata: Metadata = { title: "Dashboard · KittyDecks", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <Dashboard />;
}
