import { cards } from "@/lib/data";
import { checkDeck, type Deck } from "@/lib/deck";
import { newMatch, step, view, type Match, type Move } from "@/lib/match";
import type { Info } from "@/lib/rules";
import { admin, fail, userOf } from "@/lib/server";
import meta from "@/data/meta.json";

const byNumber = new Map(cards.map((c) => [c.number, c]));
const META = meta as Record<string, Omit<Info, "name" | "type">>;
const info = (no: string): Info => { const c = byNumber.get(no); return { name: c?.name ?? no, type: c?.type ?? "", ...META[c?.name ?? ""] }; };
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
// Ranked decks must pass every deck rule.
const deckOk = (d: Deck) => {
  if (!d || typeof d !== "object" || typeof d.cards !== "object") return "Pick a deck.";
  const bad = checkDeck(d, byNumber).filter((c) => !c.ok);
  return bad.length ? `This deck breaks a rule: ${bad.map((c) => c.text).join("; ")}` : null;
};
const ID = /^r-[a-z0-9]{4,24}$/;
const room = (id: string) => admin!.channel(`kd-room-${id}`);

async function load(id: string) {
  const { data, error } = await admin!.from("matches").select("state, seq").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as { state: Match; seq: number } | null;
}

// Your view of a game: your own cards, the opponent's public side, the turn, the log.
export async function GET(req: Request) {
  if (!admin) return fail(503, "Ranked play isn't set up on this server.");
  const user = await userOf(req);
  if (!user) return fail(401, "Sign in to play ranked.");
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!ID.test(id)) return fail(400, "Unknown game.");
  const row = await load(id);
  return Response.json({ seq: row?.seq ?? 0, ...view(row?.state ?? newMatch(), user.id) });
}

// One move: checked by the rulebook here, then saved, then both players are told to refresh.
export async function POST(req: Request) {
  if (!admin) return fail(503, "Ranked play isn't set up on this server.");
  const user = await userOf(req);
  if (!user) return fail(401, "Sign in to play ranked.");
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  const mv = body?.move as Move | undefined;
  if (!ID.test(id) || !mv || typeof mv.t !== "string") return fail(400, "Bad move.");
  if (mv.t === "ready") {
    const { data } = await admin.from("profiles").select("username").eq("id", user.id).maybeSingle();
    if (!data?.username) return fail(400, "Pick a username before playing ranked.");
    mv.name = data.username;
  }

  // Two moves at once: the second sees the version changed and retries on the fresh state.
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await load(id);
    const r = step(row?.state ?? newMatch(), user.id, mv, { info, rnd, deckOk });
    if ("error" in r) return fail(409, r.error);
    const seq = (row?.seq ?? 0) + 1;
    const fields = { state: r.m, seq, players: Object.keys(r.m.players), winner: r.m.winner, updated_at: new Date().toISOString() };
    const { data, error } = row
      ? await admin.from("matches").update(fields).eq("id", id).eq("seq", row.seq).select("id")
      : await admin.from("matches").insert({ id, ...fields }).select("id");
    if (error && error.code !== "23505") return fail(500, "Couldn't save the move. Try again.");
    if (!data?.length) continue; // someone else moved first
    // This move ended the game: only this write saw it end, so the result is counted once.
    const ids = Object.keys(r.m.players);
    if (r.m.winner && !row?.state.winner && ids.length === 2 && r.m.turn) {
      const { error: e } = await admin.rpc("record_result", { winner: r.m.winner, loser: ids.find((p) => p !== r.m.winner) });
      if (e) console.error("record_result", e.message);
    }
    await room(id).httpSend("sync", { seq }).catch(() => {}); // players also refetch on their own after each move
    return Response.json({ seq, ...view(r.m, user.id) });
  }
  return fail(409, "The game changed while you moved. Try again.");
}
