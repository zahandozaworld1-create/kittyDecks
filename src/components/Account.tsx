"use client";
import Link from "next/link";
import { useEffect } from "react";
import { supabase, useAccount, isUsernameEmail } from "@/lib/supabase";
import { collectionStore, syncCollection } from "@/lib/collection";
import { decksStore, syncDecks } from "@/lib/decks";

export default function Account() {
  const { user, username } = useAccount();
  useEffect(() => {
    if (user) void syncCollection().then(syncDecks);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!supabase) return null;
  if (!user) return <Link href="/login" className="ml-auto text-sm text-amber-300 hover:text-amber-200">Sign in</Link>;
  const signOut = async () => {
    await supabase!.auth.signOut();
    // The account's cards and decks are saved online; clear them here so the next person on this browser starts empty.
    collectionStore.set({});
    decksStore.set([]);
  };
  return (
    <span className="ml-auto flex items-center gap-3 text-sm text-zinc-400">
      <Link href="/login" className="hidden hover:text-white sm:inline">{username ?? (isUsernameEmail(user.email) ? "Account" : user.email)}</Link>
      <button onClick={signOut} className="text-zinc-300 hover:text-white">Sign out</button>
    </span>
  );
}
