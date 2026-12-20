// An in-browser stand-in for a Supabase Realtime room, for games against the computer.
// It does only what the game table uses: broadcast to the others (never to oneself), presence, subscribe.
type Handler = (msg: { payload: unknown }) => void;
type Peer = { key: string; on: Record<string, Handler[]>; sync: (() => void)[] };
const rooms = new Map<string, { peers: Set<Peer>; presence: Record<string, object[]> }>();

export function localChannel(topic: string, key: string) {
  const room = rooms.get(topic) ?? { peers: new Set<Peer>(), presence: {} };
  rooms.set(topic, room);
  const me: Peer = { key, on: {}, sync: [] };
  room.peers.add(me);
  const later = (f: () => void) => setTimeout(f, 0); // like a network: never inside the sender's call
  const synced = () => room.peers.forEach((p) => p.sync.forEach((f) => later(f)));
  const ch = {
    on(type: string, filter: { event: string }, cb: Handler) {
      if (type === "presence") me.sync.push(() => cb({ payload: {} }));
      else (me.on[filter.event] ??= []).push(cb);
      return ch;
    },
    send({ event, payload }: { type: string; event: string; payload: unknown }) {
      room.peers.forEach((p) => { if (p !== me) (p.on[event] ?? []).forEach((cb) => later(() => cb({ payload }))); });
      return Promise.resolve("ok");
    },
    track(state: object) { room.presence[key] = [state]; synced(); return Promise.resolve("ok"); },
    presenceState: () => ({ ...room.presence }),
    subscribe(cb?: (status: string) => void) { later(() => cb?.("SUBSCRIBED")); return ch; },
    unsubscribe() {
      room.peers.delete(me); delete room.presence[key]; synced();
      if (!room.peers.size) rooms.delete(topic);
      return Promise.resolve("ok");
    },
  };
  return ch;
}
export type LocalChannel = ReturnType<typeof localChannel>;
