"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "@/lib/supabase";
import { goOnline, inviteStore, useInvite } from "@/lib/friends";

// Signed-in players show as online to their friends, and get their friends' game invites on any page.
export function Online() {
  const { user, username } = useAccount();
  const inv = useInvite();
  const router = useRouter();
  useEffect(() => (user && username ? goOnline({ id: user.id, name: username }) : undefined), [user?.id, username]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!inv) return null;
  return (
    <div role="alertdialog" aria-label="Game invite" className="fixed inset-x-2 bottom-2 z-40 mx-auto flex max-w-md flex-wrap items-center gap-2 rounded-lg border-2 border-amber-400 bg-zinc-900 p-3 text-sm shadow-2xl">
      <span className="flex-1"><b>{inv.name}</b> invites you to a game.</span>
      <button className="rounded-md bg-amber-400 px-3 py-1.5 font-semibold text-black hover:bg-amber-300" onClick={() => { inviteStore.set(null); router.push(`/play/room#${inv.code}`); }}>Join</button>
      <button className="rounded-md border border-zinc-700 px-3 py-1.5 hover:border-zinc-500" onClick={() => inviteStore.set(null)}>Not now</button>
    </div>
  );
}
