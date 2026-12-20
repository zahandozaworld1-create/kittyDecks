import { notFound } from "next/navigation";
import { sets, setById, cardsOf, bannerOf } from "@/lib/data";
import { PROFILES, boxStats } from "@/lib/packs";
import { CardFrame } from "@/components/CardFrame";
import { BoxOpener } from "./BoxOpener";

// What the wiki says about Secret Packs (5 different Secret cards of one variant), in words.
function secretNote(chance?: number, extra?: number) {
  if (!chance) return null;
  if (chance === 1) return ` One Secret Pack per box${extra ? `, about 1 box in ${Math.round(1 / extra)} has two` : ""}.`;
  return ` A Secret Pack in about 1 box in ${Math.round(1 / chance)}.`;
}

export function generateStaticParams() {
  return sets.map((s) => ({ id: s.id }));
}

export default async function SetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const set = setById(id);
  if (!set) notFound();
  const p = PROFILES[set.kind];
  const hasSecret = cardsOf(set.id).some((c) => c.rarity === "SECRET");
  const stats = boxStats(cardsOf(set.id), set.kind);
  const pct = (x: number) => (x >= 0.995 ? "100%" : x < 0.001 ? "<0.1%" : `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`);
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        {/* eslint-disable-next-line @next/next/no-img-element -- the wiki's own file, unchanged */}
        {bannerOf(set.id) && <img src={bannerOf(set.id)!.url} alt={`${set.name} logo`} referrerPolicy="no-referrer" className="kd-rise mb-2 max-h-20 w-auto sm:max-h-32 drop-shadow-[0_8px_24px_rgba(0,0,0,.6)]" />}
        <p className="text-sm text-zinc-400">{set.code}{set.lang === "JP" ? " · Japanese-exclusive set" : ""}</p>
        <h1 className="text-2xl font-bold">{set.name}</h1>
        <p className="text-sm text-zinc-400">
          {p.packs} packs per box, {p.fill.length + 1} cards per pack.
          Best card per box: {Object.entries(p.top).map(([r, n]) => `${n} ${r}`).join(", ")}.
          {hasSecret && secretNote(p.secretPack, p.extraSecret)}
          {" "}<span className="text-amber-300/80">Estimated: {p.estimates}.</span>{" "}
          <a href={set.wiki} target="_blank" rel="noreferrer" className="underline">Set on the wiki</a>
        </p>
      </div>
      <BoxOpener setId={set.id} cards={cardsOf(set.id)} kind={set.kind} banner={bannerOf(set.id)?.url} code={set.code} name={set.name}
        avg={Object.fromEntries(stats.rows.map((r) => [r.rarity, r.perBox]))} />
      <section aria-labelledby="rates" className="space-y-4 border-t border-zinc-800 pt-6">
        <div>
          <h2 id="rates" className="text-xl font-bold">Pull rates</h2>
          <p className="text-sm text-zinc-400">From {stats.boxes.toLocaleString()} boxes opened with this site&apos;s odds for {set.code}.{stats.secretPacks > 0 && ` Secret Packs: ${stats.secretPacks.toFixed(2)} per box on average.`}</p>
        </div>
        <table className="w-full max-w-lg text-sm">
          <thead><tr className="border-b border-zinc-800 text-left text-zinc-400"><th className="py-1 font-medium">Rarity</th><th className="py-1 text-right font-medium">Per box</th><th className="py-1 text-right font-medium">Boxes with at least one</th></tr></thead>
          <tbody>
            {stats.rows.map((r) => (
              <tr key={r.rarity} className="border-b border-zinc-900">
                <td className="py-1 font-semibold">{r.rarity}</td>
                <td className="py-1 text-right tabular-nums">{r.perBox.toFixed(r.perBox < 10 ? 2 : 1)}</td>
                <td className="py-1 text-right tabular-nums">{pct(r.chance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div>
          <h3 className="mb-1 font-semibold">Hardest to pull</h3>
          <p className="mb-2 text-sm text-zinc-400">The share of boxes holding at least one copy of each card.</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-10">
            {stats.chase.map((x) => (
              <figure key={`${x.card.number}${x.sp ? "-sp" : ""}`} className="space-y-1 text-center">
                <CardFrame card={{ ...x.card, sp: x.sp }} />
                <figcaption className="text-xs"><span className="font-bold text-amber-300">{pct(x.chance)}</span> <span className="text-zinc-400">{x.sp ? "SP" : x.card.rarity}</span></figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
