import { admin } from "@/lib/server";

// Counts one page view. Stores the page, the country Vercel reports, phone or not, and a hash that changes daily
// (so a visitor counts once a day but can't be followed across days). No cookies, no addresses.
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse/i;

export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  const body = await req.json().catch(() => null);
  const path = typeof body?.path === "string" ? body.path : "";
  if (!admin || BOT.test(ua) || !/^\/[\w\-/.%]{0,119}$/.test(path) || path.startsWith("/admin")) return new Response(null, { status: 204 });

  const day = new Date().toISOString().slice(0, 10);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  // The server's secret makes the hash impossible to rebuild from an address; the day makes it change daily.
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${process.env.SUPABASE_SECRET_KEY}:${day}:${ip}:${ua}`));
  await admin.rpc("record_view", {
    p_day: day, p_path: path, p_visitor: Buffer.from(digest).toString("hex").slice(0, 32),
    p_country: req.headers.get("x-vercel-ip-country")?.slice(0, 2) ?? null, p_mobile: /Mobi|Android|iPhone/i.test(ua),
  });
  return new Response(null, { status: 204 });
}
