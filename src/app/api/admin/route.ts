import { admin, fail, userOf } from "@/lib/server";

// The owner's dashboard numbers. Only accounts listed in ADMIN_IDS (comma-separated user ids) get them.
export async function GET(req: Request) {
  const user = await userOf(req);
  const owners = (process.env.ADMIN_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!admin || !user || !owners.includes(user.id)) return fail(404, "Not found.");

  const { data, error } = await admin.rpc("admin_stats");
  if (error) return fail(500, "Couldn't load the numbers.");
  let discord: number | null = null;
  const token = process.env.DISCORD_BOT_TOKEN;
  if (token) {
    const auth = { headers: { Authorization: `Bot ${token}` } };
    const guilds = await fetch("https://discord.com/api/v10/users/@me/guilds?with_counts=true", auth).then((r) => r.json()).catch(() => null);
    discord = Array.isArray(guilds) ? guilds[0]?.approximate_member_count ?? null : null;
  }
  return Response.json({ ...data, discord }, { headers: { "Cache-Control": "no-store" } });
}
