import Link from "next/link";
import { sets, cards, bannerOf } from "@/lib/data";
import SplitText from "@/components/bits/SplitText";
import AnimatedContent from "@/components/bits/AnimatedContent";
import SpotlightCard from "@/components/bits/SpotlightCard";
import GradientText from "@/components/bits/GradientText";

// A strip of set logos drifting across the home page.
const STRIP = sets.filter((s) => !s.id.endsWith("-JP")).map((s) => ({ id: s.id, b: bannerOf(s.id) })).filter((x) => x.b);

export default function Home() {
  return (
    <div className="space-y-8 py-8">
      <section className="space-y-3">
        <SplitText text="Open packs. Build decks. Fight." tag="h1" className="text-4xl font-bold sm:text-5xl" splitType="words, chars" delay={25} duration={0.7}
          from={{ opacity: 0, y: 40, rotateX: -60 }} to={{ opacity: 1, y: 0, rotateX: 0 }} textAlign="left" />
        <p className="max-w-2xl text-zinc-300">
          Every Future Card Buddyfight set from BT01 to S-UB06, with pull rates modelled box by box.
          {" "}<GradientText colors={["#fcd34d", "#fb923c", "#fde68a", "#fcd34d"]} animationSpeed={6} className="font-display font-bold">{sets.length} sets and {cards.length.toLocaleString()} cards</GradientText> so far.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/start" className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black hover:bg-amber-300">New? Get a free starter deck</Link>
          <Link href="/packs" className="rounded-lg border border-zinc-700 px-4 py-2 hover:border-zinc-500">Open a box</Link>
          <Link href="/collection" className="rounded-lg border border-zinc-700 px-4 py-2 hover:border-zinc-500">My collection</Link>
        </div>
      </section>
      <div className="kd-marquee relative -mx-4 overflow-hidden py-2" aria-hidden="true">
        <div className="kd-marquee-track flex w-max gap-10">
          {[...STRIP, ...STRIP].map((x, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- the wiki's own file, unchanged
            <img key={i} src={x.b!.url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-14 w-auto opacity-70 transition hover:opacity-100" />
          ))}
        </div>
      </div>
      <AnimatedContent stagger={0.08} distance={50} tilt={12} className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {[["/start", "Start here", "Take a free Trial Deck and learn the basics."], ["/packs", "Open packs", "Real pull rates, box by box. Every pull goes into your collection."],
          ["/decks/build", "Build decks", "Search, filter and check the deck rules as you go."], ["/play", "Play online", "Quick match or a private room with a friend."]].map(([href, t, d]) => (
          <Link key={href} href={href} className="group block h-full">
            <SpotlightCard spotlightColor="#fcd34d" intensity={0.3} borderGlow={0.8} className="h-full !p-4 transition duration-300 group-hover:-translate-y-1">
              <h2 className="text-base font-semibold transition group-hover:text-amber-300">{t}</h2><div className="text-zinc-400">{d}</div>
            </SpotlightCard>
          </Link>
        ))}
      </AnimatedContent>
    </div>
  );
}
