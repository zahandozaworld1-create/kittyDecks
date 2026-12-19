import { notFound } from "next/navigation";
import { sets, setById, cardsOf } from "@/lib/data";
import { PROFILES } from "@/lib/packs";
import { BoxOpener } from "./BoxOpener";

export function generateStaticParams() {
  return sets.map((s) => ({ id: s.id }));
}

export default async function SetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const set = setById(id);
  if (!set) notFound();
  const p = PROFILES[set.kind];
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-zinc-400">{set.code}{set.lang === "JP" ? " · Japanese-exclusive set" : ""}</p>
        <h1 className="text-2xl font-bold">{set.name}</h1>
        <p className="text-sm text-zinc-400">
          {p.packs} packs per box, {p.fill.length + 1} cards per pack.
          Best card per box: {Object.entries(p.top).map(([r, n]) => `${n} ${r}`).join(", ")}.
          {" "}<span className="text-amber-300/80">Estimated: {p.estimates}.</span>{" "}
          <a href={set.wiki} target="_blank" rel="noreferrer" className="underline">Set on the wiki</a>
        </p>
      </div>
      <BoxOpener setId={set.id} cards={cardsOf(set.id)} kind={set.kind} />
    </div>
  );
}
