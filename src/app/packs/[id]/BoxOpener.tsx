"use client";
import { useRef, useState } from "react";
import { openBox, pulledKeys, isSecretPack, rarityOf, RARITY_ORDER, type Card, type Kind, type Pulled } from "@/lib/packs";
import { openBoxOnServer, useCollection } from "@/lib/collection";
import { useUser } from "@/lib/supabase";
import { CardFrame } from "@/components/CardFrame";
import { worldColor } from "@/lib/worlds";
import { PackOpening } from "./PackOpening";


export function BoxOpener({ setId, cards, kind, banner, code, name, avg }: { setId: string; cards: Card[]; kind: Kind; banner?: string; code: string; name: string; avg: Record<string, number> }) {
  const { add } = useCollection();
  const user = useUser();
  const [box, setBox] = useState<Pulled[][] | null>(null);
  const [shown, setShown] = useState(0); // packs opened so far
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stage = useRef<HTMLDivElement>(null);
  // On a phone the pack sits below the fold, so bring it into view once the box is rolled.
  const showStage = () => setTimeout(() => stage.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);

  // Signed in: the server rolls the box and saves every card to the account at once; packs are then revealed here.
  // Signed out: the box is rolled in this browser and cards are saved here as each pack is opened.
  const newBox = async () => {
    setError("");
    if (!user) { setBox(openBox(cards, kind)); setShown(0); showStage(); return; }
    setBusy(true);
    try { setBox(await openBoxOnServer(setId)); setShown(0); showStage(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const openNext = (n: number) => {
    if (!box) return;
    const upto = Math.min(box.length, shown + n);
    if (!user) add(pulledKeys(box.slice(shown, upto).flat()));
    setShown(upto);
  };

  const opened = box ? box.slice(0, shown).flat() : [];
  const summary = RARITY_ORDER.map((r) => [r, opened.filter((c) => rarityOf(c) === r).length] as const).filter(([, n]) => n);
  const whole = !!box && shown === box.length; // compare with an average box once the whole box is open

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={newBox} disabled={busy} className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black hover:bg-amber-300 disabled:opacity-50">
          {busy ? "Opening…" : box ? "New box" : "Open a box"}
        </button>
        {box && shown < box.length && (
          <>
            <button onClick={() => openNext(1)} className="rounded-lg border border-zinc-700 px-3 py-2 hover:border-zinc-500">Skip animation</button>
            <button onClick={() => openNext(box.length)} className="rounded-lg border border-zinc-700 px-3 py-2 hover:border-zinc-500">Open all</button>
          </>
        )}
        {box && <span className="text-sm text-zinc-400">{shown} / {box.length} packs opened · {user ? "whole box saved to your account" : "saved in this browser"}</span>}
      </div>
      {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
      {!user && !box && <p className="text-sm text-zinc-500">Not signed in: pulls are kept in this browser only and don&apos;t carry over when you sign in.</p>}
      <div ref={stage}>
        {box && shown < box.length && (
          <PackOpening key={shown} pack={box[shown]} banner={banner} code={code} name={name} color={worldColor(box[shown][0]?.world ?? "")} onDone={() => openNext(1)} />
        )}
      </div>
      {summary.length > 0 && (
        <p className="text-sm text-zinc-300" aria-live="polite">
          {box && box.slice(0, shown).some(isSecretPack) && <>Secret Packs: {box.slice(0, shown).filter(isSecretPack).length}. </>}Pulled: {summary.map(([r, n]) => `${n} ${r}${whole && avg[r] !== undefined ? ` (avg ${avg[r].toFixed(1)})` : ""}`).join(", ")}{whole && " · averages from the pull rates below"}
        </p>
      )}
      {box?.slice(0, shown).map((pack, i) => (
        <div key={i}>
          <h3 className="mb-1 text-xs text-zinc-500">Pack {i + 1}{isSecretPack(pack) && <span className="ml-2 font-semibold text-amber-300">★ Secret Pack</span>}</h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
            {pack.map((c, j) => (
              <div key={j} className="kd-flip" style={{ animationDelay: `${j * 60}ms` }}><CardFrame card={c} /></div>
            ))}
          </div>
        </div>
      )).reverse()}
    </div>
  );
}
