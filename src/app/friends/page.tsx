import type { Metadata } from "next";
import { FriendsList } from "./FriendsList";

export const metadata: Metadata = { title: "Friends · KittyDecks" };

export default function FriendsPage() {
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">Friends</h1>
      <p className="text-sm text-zinc-400">Add players by username, see who&apos;s online, and invite them to a game.</p>
      <FriendsList />
    </div>
  );
}
