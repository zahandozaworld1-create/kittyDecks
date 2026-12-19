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
          <Link href="/start" className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black hover:bg-amber-300">New? Get a free starter deck</Link>
          <Link href="/packs" className="rounded-lg border border-zinc-700 px-4 py-2 hover:border-zinc-500">Open a box</Link>
          <Link href="/collection" className="rounded-lg border border-zinc-700 px-4 py-2 hover:border-zinc-500">My collection</Link>
        </div>
      </section>
      <ul className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {[["/start", "Start here", "Take a free Trial Deck and learn the basics."], ["/packs", "Open packs", "Real pull rates, box by box. Every pull goes into your collection."],
          ["/decks/build", "Build decks", "Search, filter and check the deck rules as you go."], ["/play", "Play online", "Quick match or a private room with a friend."]].map(([href, t, d]) => (
          <li key={href}><Link href={href} className="block h-full rounded-lg border border-zinc-800 bg-zinc-900 p-3 hover:border-amber-400"><div className="font-semibold">{t}</div><div className="text-zinc-400">{d}</div></Link></li>
        ))}
      </ul>
    </div>
  );
}
