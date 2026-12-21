import { admin, fail, userOf } from "@/lib/server";
import { cards } from "@/lib/data";

const byNumber = new Map(cards.map((c) => [c.number, c]));
const card = (number: string, copies: number) => {
  const c = byNumber.get(number);
  return { number, copies, name: c?.name ?? number, set: c?.set ?? "", rarity: c?.rarity ?? "", type: c?.type ?? "", img: c?.img };
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The owner's dashboard. Only accounts listed in ADMIN_IDS (comma-separated user ids) get anything back;
// ?player=<id> gives one player's profile, collection, decks, friends and games.
export async function GET(req: Request) {
  const user = await userOf(req);
  const owners = (process.env.ADMIN_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!admin || !user || !owners.includes(user.id)) return fail(404, "Not found.");
  const headers = { "Cache-Control": "no-store" };

  const player = new URL(req.url).searchParams.get("player");
  if (player) {
    if (!UUID.test(player)) return fail(400, "Bad player id.");
    const [{ data: auth }, profile, collection, decks, claim, rating, friends, matches] = await Promise.all([
      admin.auth.admin.getUserById(player),
      admin.from("profiles").select("username").eq("id", player).maybeSingle(),
      admin.from("collections").select("card_number, copies").eq("user_id", player).gt("copies", 0),
      admin.from("decks").select("id, name, flag, buddy, cards, public, updated_at").eq("user_id", player).order("updated_at", { ascending: false }),
      admin.from("claims").select("starter, last_open").eq("user_id", player).maybeSingle(),
      admin.from("ratings").select("rating, wins, losses").eq("user_id", player).maybeSingle(),
      admin.from("friends").select("user_id, friend_id, accepted").or(`user_id.eq.${player},friend_id.eq.${player}`),
      admin.from("matches").select("id, ranked, winner, created_at").contains("players", [player]).order("created_at", { ascending: false }).limit(20),
    ]);
    const u = auth?.user;
    if (!u) return fail(404, "No such player.");
    const friendIds = (friends.data ?? []).map((f) => (f.user_id === player ? f.friend_id : f.user_id));
    const names = friendIds.length ? (await admin.from("profiles").select("id, username").in("id", friendIds)).data ?? [] : [];
    const nameOf = new Map(names.map((n) => [n.id, n.username]));
    return Response.json({
      id: u.id, username: profile.data?.username ?? null, joined: u.created_at, seen: u.last_sign_in_at ?? null,
      method: u.email?.endsWith("@users.kittydecks.vercel.app") ? "username" : (u.app_metadata?.provider ?? "email"),
      discord: u.app_metadata?.provider === "discord" ? (u.user_metadata?.full_name ?? u.user_metadata?.name ?? null) : null,
      starter: claim.data?.starter ?? null, lastOpen: claim.data?.last_open ?? null, rating: rating.data ?? null,
      collection: (collection.data ?? []).map((c) => card(c.card_number, c.copies)).sort((a, b) => a.set.localeCompare(b.set) || a.number.localeCompare(b.number)),
      decks: (decks.data ?? []).map((d) => ({
        id: d.id, name: d.name, public: d.public, updated: d.updated_at,
        flag: d.flag ? card(d.flag, 1) : null, buddy: d.buddy ? card(d.buddy, 1) : null,
        cards: Object.entries((d.cards ?? {}) as Record<string, number>).map(([n, k]) => card(n, k)),
      })),
      friends: (friends.data ?? []).map((f) => { const id = f.user_id === player ? f.friend_id : f.user_id; return { id, username: nameOf.get(id) ?? null, accepted: f.accepted }; }),
      matches: (matches.data ?? []).map((m) => ({ id: m.id, ranked: m.ranked, result: m.winner === null ? "unfinished" : m.winner === player ? "won" : "lost", at: m.created_at })),
    }, { headers });
  }

  const [{ data, error }, players] = await Promise.all([admin.rpc("admin_stats"), admin.rpc("admin_players")]);
  if (error) return fail(500, "Couldn't load the numbers.");
  let discord: number | null = null;
  const token = process.env.DISCORD_BOT_TOKEN;
  if (token) {
    const auth = { headers: { Authorization: `Bot ${token}` } };
    const guilds = await fetch("https://discord.com/api/v10/users/@me/guilds?with_counts=true", auth).then((r) => r.json()).catch(() => null);
    discord = Array.isArray(guilds) ? guilds[0]?.approximate_member_count ?? null : null;
  }
  return Response.json({ ...data, players: players.data ?? [], discord }, { headers });
}
