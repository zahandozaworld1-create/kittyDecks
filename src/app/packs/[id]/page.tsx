import { notFound } from "next/navigation";
import { sets, setById, cardsOf, bannerOf } from "@/lib/data";
import { PROFILES } from "@/lib/packs";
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
      <BoxOpener setId={set.id} cards={cardsOf(set.id)} kind={set.kind} banner={bannerOf(set.id)?.url} code={set.code} name={set.name} />
    </div>
  );
}
