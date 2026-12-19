"use client";
import { createClient, type User } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
// Without the two public settings (e.g. a fresh clone) the site still works, saving only in this browser.
export const supabase = url && key ? createClient(url, key) : null;

let user: User | null = null;
const listeners = new Set<() => void>();
supabase?.auth.onAuthStateChange((_e, s) => {
  user = s?.user ?? null;
  listeners.forEach((l) => l());
});
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const currentUser = () => user;
export const onUserChange = subscribe;
export const useUser = () => useSyncExternalStore(subscribe, currentUser, () => null);
