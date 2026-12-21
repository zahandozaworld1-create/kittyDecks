"use client";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { localStore, useStore } from "@/lib/store";
import { supabase, currentUser } from "@/lib/supabase";

export type Friend = { id: string; name: string; accepted: boolean; asked: boolean }; // asked: this player sent the request
export type Invite = { from: string; name: string; code: string };

// Who is signed in and has the site open, and invites to this player: both over one shared Realtime channel.
export const onlineStore = localStore<string[]>("kittydecks.online.v1", []);
export const inviteStore = localStore<Invite | null>("kittydecks.invite.v1", null);
let channel: RealtimeChannel | null = null;

export function goOnline(me: { id: string; name: string }) {
  if (!supabase) return () => {};
  onlineStore.set([]); // stored only so every component shares it; a fresh visit starts empty
  const ch = supabase.channel("kd-online", { config: { presence: { key: me.id } } });
  ch.on("presence", { event: "sync" }, () => onlineStore.set(Object.keys(ch.presenceState())))
    .on("broadcast", { event: "invite" }, ({ payload }) => { if (payload.to === me.id) inviteStore.set({ from: payload.from, name: payload.name, code: payload.code }); })
    .subscribe((s) => { if (s === "SUBSCRIBED") void ch.track({ name: me.name }); });
  channel = ch;
  return () => { channel = null; void supabase!.removeChannel(ch); };
}

// Sends a friend an invite to a new room and returns the room code to go to.
export function invite(to: string, me: { id: string; name: string }) {
  const code = crypto.randomUUID().slice(0, 8);
  void channel?.send({ type: "broadcast", event: "invite", payload: { to, from: me.id, name: me.name, code } });
  return code;
}

export async function loadFriends(): Promise<Friend[]> {
  const me = currentUser();
  if (!supabase || !me) return [];
  const { data, error } = await supabase.from("friends").select("user_id, friend_id, accepted");
  if (error) throw new Error(error.message);
  const ids = data.map((r) => (r.user_id === me.id ? r.friend_id : r.user_id));
  const { data: names } = ids.length ? await supabase.from("profiles").select("id, username").in("id", ids) : { data: [] };
  const nameOf = new Map((names ?? []).map((p) => [p.id, p.username ?? "Player"]));
  return data.map((r) => {
    const id = r.user_id === me.id ? r.friend_id : r.user_id;
    return { id, name: nameOf.get(id) ?? "Player", accepted: r.accepted, asked: r.user_id === me.id };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

// Asks a player by username; if they already asked this player, accepts theirs instead. Returns an error message or null.
export async function addFriend(username: string, list: Friend[]): Promise<string | null> {
  const me = currentUser();
  if (!supabase || !me) return "Sign in first.";
  const { data } = await supabase.from("profiles").select("id").ilike("username", username.trim()).maybeSingle();
  if (!data) return "No player has that username.";
  if (data.id === me.id) return "That's you.";
  const known = list.find((f) => f.id === data.id);
  if (known?.accepted) return "You're already friends.";
  if (known && !known.asked) return acceptFriend(data.id);
  if (known) return "Request already sent.";
  const { error } = await supabase.from("friends").insert({ user_id: me.id, friend_id: data.id });
  return error ? error.message : null;
}

export async function acceptFriend(from: string) {
  const { error } = await supabase!.from("friends").update({ accepted: true }).eq("user_id", from).eq("friend_id", currentUser()!.id);
  return error ? error.message : null;
}

export async function removeFriend(id: string) {
  const me = currentUser()!.id;
  const { error } = await supabase!.from("friends").delete().or(`and(user_id.eq.${me},friend_id.eq.${id}),and(user_id.eq.${id},friend_id.eq.${me})`);
  return error ? error.message : null;
}

export const useOnline = () => useStore(onlineStore);
export const useInvite = () => useStore(inviteStore);
