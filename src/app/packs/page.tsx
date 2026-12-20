import Link from "next/link";
import { sets, SERIES, bannerOf } from "@/lib/data";
import { PROFILES } from "@/lib/packs";
import SpotlightCard from "@/components/bits/SpotlightCard";
import AnimatedContent from "@/components/bits/AnimatedContent";
import SplitText from "@/components/bits/SplitText";

export default function Packs() {
  return (
    <div className="space-y-10">
      <SplitText text="Packs" tag="h1" className="text-3xl font-bold" splitType="chars" delay={40} duration={0.6} from={{ opacity: 0, y: 30 }} to={{ opacity: 1, y: 0 }} textAlign="left" />
      {SERIES.map((series) => (
        <section key={series.name} className="space-y-3">
          <h2 className="text-lg font-semibold text-zinc-200">{series.name}</h2>
          <AnimatedContent stagger={0.05} distance={40} duration={0.6} threshold={0.05} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sets.filter(series.test).map((s) => {
              const b = bannerOf(s.id);
              return (
                <Link key={s.id} href={`/packs/${s.id}`} className="group block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">
                  <SpotlightCard spotlightColor="#fcd34d" intensity={0.35} borderGlow={0.8} className="h-full !p-0 transition duration-300 group-hover:-translate-y-1">
                    <div className="flex h-28 items-center justify-center overflow-hidden rounded-t-[inherit] bg-gradient-to-b from-zinc-800/60 to-zinc-950 p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element -- the wiki's own file, unchanged */}
                      {b ? <img src={b.url} alt={`${s.name} logo`} loading="lazy" referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain drop-shadow-lg transition duration-500 group-hover:scale-110" />
                        : <span className="text-2xl font-black text-zinc-600">{s.code}</span>}
                    </div>
                    <div className="p-3">
                      <div className="flex justify-between text-xs text-zinc-400">
                        <span>{s.code}{s.lang === "JP" ? " · Japan only" : ""}</span>
                        <span>{PROFILES[s.kind].packs} packs / box</span>
                      </div>
                      <div className="font-medium transition group-hover:text-amber-300">{s.name}</div>
                    </div>
                  </SpotlightCard>
                </Link>
              );
            })}
          </AnimatedContent>
        </section>
      ))}
    </div>
  );
}
