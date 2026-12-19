"use client";
import { useSyncExternalStore } from "react";

// A value kept in localStorage that React components can subscribe to; tabs stay in sync through the storage event.
export function localStore<T>(key: string, fallback: T) {
  const listeners = new Set<() => void>();
  let cache: { raw: string | null; val: T } | null = null;
  const get = () => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(key); } catch { /* storage blocked: use the fallback */ }
    if (!cache || cache.raw !== raw) {
      let val = fallback;
      try { if (raw) val = JSON.parse(raw); } catch { /* corrupt value: start fresh */ }
      cache = { raw, val };
    }
    return cache.val;
  };
  const set = (val: T) => {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* storage full or blocked */ }
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    const onStorage = (e: StorageEvent) => { if (e.key === key) l(); };
    addEventListener("storage", onStorage);
    return () => { listeners.delete(l); removeEventListener("storage", onStorage); };
  };
  return { get, set, subscribe, server: () => fallback };
}

export const useStore = <T,>(s: ReturnType<typeof localStore<T>>) => useSyncExternalStore(s.subscribe, s.get, s.server);
