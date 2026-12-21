"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";

const KEY = "kittydecks.cookies.v1";
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const seen = () => localStorage.getItem(KEY) === "ok";

// KittyDecks only stores what it needs to work (sign-in, your cards, games), so this informs rather than asks.
export default function CookieNotice() {
  const ok = useSyncExternalStore(subscribe, seen, () => true);
  if (ok) return null;
  const close = () => { localStorage.setItem(KEY, "ok"); listeners.forEach((l) => l()); };
  return (
    <div role="region" aria-label="Cookies and storage" className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl flex-col gap-3 rounded-xl border border-zinc-700 bg-zinc-900/95 p-4 text-sm text-zinc-300 shadow-2xl backdrop-blur sm:flex-row sm:items-center">
      <p className="flex-1">
        🍪 KittyDecks only uses your browser&apos;s storage for what the site needs: keeping you signed in and saving your cards, decks and games.
        No ads, no tracking. <Link href="/legal#cookies" className="text-amber-300 underline">Learn more</Link>
      </p>
      <button onClick={close} className="shrink-0 rounded bg-amber-400 px-4 py-2 font-semibold text-zinc-950 hover:bg-amber-300">Got it</button>
    </div>
  );
}
