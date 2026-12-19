"use client";
import { useSyncExternalStore } from "react";
import { useAccount } from "@/lib/supabase";

// Players without an account get a guest id kept in this browser.
let guest = "";
const guestId = () => {
  if (!guest) {
    try { guest = localStorage.getItem("kittydecks.guest") ?? ""; } catch { /* storage blocked */ }
    if (!guest) { guest = crypto.randomUUID().slice(0, 8); try { localStorage.setItem("kittydecks.guest", guest); } catch { /* storage blocked */ } }
  }
  return guest;
};
const never = () => () => {};

export function useMe() {
  const { user, username } = useAccount();
  const g = useSyncExternalStore(never, guestId, () => "");
  if (user) return { id: user.id, name: username ?? "Player" };
  return g ? { id: `g-${g}`, name: `Guest-${g.slice(0, 4)}` } : null;
}
