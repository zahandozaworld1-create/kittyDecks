import Link from "next/link";
import { sets, cards } from "@/lib/data";

export default function Home() {
  return (
    <div className="space-y-8 py-8">
      <section className="space-y-3">
        <h1 className="text-4xl font-bold">Open packs. Build decks. Fight.</h1>
        <p className="max-w-2xl text-zinc-300">
          Every Future Card Buddyfight set from BT01 to S-UB06, with pull rates modelled box by box.
          {" "}{sets.length} sets and {cards.length.toLocaleString()} cards so far.
        </p>
        <div className="flex gap-3">
          <Link href="/packs" className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black hover:bg-amber-300">Open a box</Link>
          <Link href="/collection" className="rounded-lg border border-zinc-700 px-4 py-2 hover:border-zinc-500">My collection</Link>
        </div>
      </section>
      <p className="text-sm text-zinc-500">Coming next: deck builder, public decks and online play.</p>
    </div>
  );
}
