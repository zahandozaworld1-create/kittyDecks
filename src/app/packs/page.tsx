import Link from "next/link";
import { sets, SERIES } from "@/lib/data";
import { PROFILES } from "@/lib/packs";

export default function Packs() {
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Packs</h1>
      {SERIES.map((series) => (
        <section key={series.name} className="space-y-2">
          <h2 className="text-lg font-semibold text-zinc-200">{series.name}</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sets.filter(series.test).map((s) => (
              <Link key={s.id} href={`/packs/${s.id}`}
                className="rounded-lg border border-zinc-800 bg-zinc-900 p-3 hover:border-amber-400">
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>{s.code}{s.lang === "JP" ? " · Japan only" : ""}</span>
                  <span>{PROFILES[s.kind].packs} packs / box</span>
                </div>
                <div className="font-medium">{s.name}</div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
