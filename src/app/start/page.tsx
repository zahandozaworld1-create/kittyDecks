import type { Metadata } from "next";
import Link from "next/link";
import { starters } from "@/lib/data";
import { StarterPicker } from "./StarterPicker";

export const metadata: Metadata = { title: "Start here · KittyDecks", description: "Pick a free starter deck and learn to play Buddyfight." };

const h2 = "text-xl font-bold text-amber-300";
const card = "space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-4 text-sm leading-relaxed text-zinc-300";

export default function StartPage() {
  const picks = starters.map(({ list, ...s }) => ({
    ...s, buddyName: list.find((c) => c.number === s.buddy)?.name ?? s.buddy, flagName: list.find((c) => c.number === s.flag)?.name ?? "",
  }));
  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h1 className="text-3xl font-bold">Start here</h1>
        <p className="max-w-3xl text-zinc-300">
          KittyDecks is a free fan site for Future Card Buddyfight. Take a free starter deck, open virtual packs at real pull rates,
          build decks from the cards you pull, and play other people online.
        </p>
        <ol className="flex flex-wrap gap-2 text-sm">
          {["Take a starter deck", "Learn the basics below", "Play a game", "Open packs to grow your collection", "Build better decks"].map((t, i) => (
            <li key={t} className="rounded-full border border-zinc-700 px-3 py-1"><span className="font-bold text-amber-300">{i + 1}.</span> {t}</li>
          ))}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>1. Take a free starter deck</h2>
        <p className="max-w-3xl text-sm text-zinc-400">
          These are the game&apos;s original Trial Decks, ready to play: 50 or more cards, a flag and a buddy. Pick one: its cards go into
          your collection and the deck appears in My decks. Booster packs from the first sets have no flags, so this is also where your first flag comes from.
        </p>
        <StarterPicker starters={picks} />
      </section>

      <section className="space-y-3">
        <h2 className={h2}>2. How to play</h2>
        <p className="max-w-3xl text-sm text-zinc-400">
          A short guide in our own words. For full rulings see the <a className="text-amber-300 hover:underline" href="https://buddyfight.fandom.com/wiki/Gameplay" target="_blank" rel="noreferrer">Buddyfight Wiki&apos;s gameplay page</a>. Card effects beat these rules when they disagree.
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <div className={card}>
            <h3 className="font-semibold text-white">Goal</h3>
            <p>Both fighters start with <b>10 life</b>. Bring your opponent to 0. You also lose if you need to draw and your deck is empty.</p>
            <h3 className="font-semibold text-white">Your deck</h3>
            <ul className="list-disc space-y-1 pl-5">
              <li><b>1 flag</b>: your world, such as Dragon World. You can only use cards of that world, plus Generic cards.</li>
              <li><b>1 buddy</b>: a monster set aside in the buddy zone (a few spells and items say they can be your buddy too). It is an extra copy, outside the deck.</li>
              <li><b>50 or more</b> other cards, at most <b>4</b> copies of any card name.</li>
            </ul>
          </div>
          <div className={card}>
            <h3 className="font-semibold text-white">Setting up</h3>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Shuffle and draw <b>6</b> cards.</li>
              <li>Put the top <b>2</b> cards of your deck into your <b>gauge</b> face down. Gauge is what you pay costs with.</li>
              <li>Decide who goes first at random, then reveal flags and buddies.</li>
            </ol>
            <p>On KittyDecks all of this happens when you pick your deck in a game room. Then press <b>Roll for first turn</b>.</p>
          </div>
          <div className={card}>
            <h3 className="font-semibold text-white">A turn, step by step</h3>
            <ol className="list-decimal space-y-1 pl-5">
              <li><b>Start</b>: stand your rested cards and draw 1. Then you may <b>charge and draw</b>: put a card from your hand into the gauge and draw another.</li>
              <li><b>Main</b>: call monsters to the left, center or right, equip one item, cast spells. Your monsters&apos; total <b>size</b> can&apos;t go over 3.</li>
              <li><b>Attack</b>: rest monsters (or your item, if your center is empty) to attack a monster or the fighter. You can only hit the fighter when their <b>center is empty</b>.</li>
              <li><b>Final</b>: cast an <b>impact</b> card if you can afford it, a big finishing move. Then your turn ends.</li>
            </ol>
          </div>
          <div className={card}>
            <h3 className="font-semibold text-white">Fighting</h3>
            <ul className="list-disc space-y-1 pl-5">
              <li>An attack destroys a monster if its <b>power</b> is at least the monster&apos;s <b>defense</b>.</li>
              <li>An attack on the fighter deals damage equal to its <b>critical</b>.</li>
              <li><b>Link attack</b>: attack with several cards at once and add up their power and critical.</li>
              <li>The player going first may attack only <b>once</b> on their first turn, and can&apos;t link attack.</li>
              <li><b>Buddy call</b>: once per game, when you call a card with your buddy&apos;s name, call the buddy from the buddy zone instead and <b>gain 1 life</b>.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>3. Using the KittyDecks table</h2>
        <div className={card}>
          <p>Like a real table, the site doesn&apos;t enforce the rules: you move your own cards, and you and your opponent keep each other honest.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><b>Tap a card</b> in your hand or on your field, then choose where it goes: Left, Center, Right, Item, Set spells, Gauge, Drop, under another card as soul, or back to the deck.</li>
            <li><b>Draw</b> in your start phase. To <b>charge and draw</b>, tap a hand card, choose Gauge, then press Draw.</li>
            <li><b>Pay costs</b> with Pay 1 gauge. Change life with − and +.</li>
            <li><b>Rest</b> a card when it attacks: tap it on the field and choose Rest. Stand them again at the start of your turn.</li>
            <li><b>Buddy call</b>: move the buddy from the buddy zone to the field, the copy from your hand to the buddy zone, then press + for the life.</li>
            <li>Press <b>End turn</b> when you&apos;re done. Use the chat to say what you&apos;re attacking.</li>
          </ul>
          <p><Link href="/play" className="font-semibold text-amber-300 hover:underline">Find a game →</Link></p>
        </div>
      </section>
    </div>
  );
}
