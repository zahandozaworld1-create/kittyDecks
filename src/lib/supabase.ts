"use client";
import { createClient, type User } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
// Without the two public settings (e.g. a fresh clone) the site still works, saving only in this browser.
export const supabase = url && key ? createClient(url, key) : null;

// The signed-in user and their username (undefined while loading, null when not set yet).
let state: { user: User | null; username?: string | null } = { user: null, username: null };
const listeners = new Set<() => void>();
const emit = (next: typeof state) => { state = next; listeners.forEach((l) => l()); };

async function loadUsername(user: User) {
  const { data } = await supabase!.from("profiles").select("username").eq("id", user.id).maybeSingle();
  if (state.user?.id === user.id) emit({ user, username: data?.username ?? null });
}
supabase?.auth.onAuthStateChange((_e, s) => {
  const user = s?.user ?? null;
  if (user?.id === state.user?.id) return;
  emit({ user, username: user ? undefined : null });
  // Supabase asks not to call it from inside this callback, so load the username on the next tick.
  if (user) setTimeout(() => void loadUsername(user));
});

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const SERVER = { user: null, username: null };
export const currentUser = () => state.user;
export const useAccount = () => useSyncExternalStore(subscribe, () => state, () => SERVER);
export const useUser = () => useAccount().user;

export { USERNAME, usernameEmail, isUsernameEmail } from "./names.ts";
export async function setUsername(username: string) {
  const user = state.user;
  if (!supabase || !user) return "Sign in first.";
  const { error } = await supabase.from("profiles").update({ username }).eq("id", user.id);
  if (error) return error.code === "23505" ? "That username is taken." : error.message;
  emit({ user, username });
  return null;
}
