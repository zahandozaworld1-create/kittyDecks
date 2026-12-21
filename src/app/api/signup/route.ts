import { admin, fail } from "@/lib/server";
import { USERNAME, usernameEmail } from "@/lib/names";

// Makes a username-and-password account. It has no real email, so it's confirmed here instead of by a mailed link.
// shortcut: a per-address limit, no captcha; add Supabase's captcha if bots get around it.
const PER_HOUR = 5;
export async function POST(req: Request) {
  if (!admin) return fail(503, "Accounts aren't set up on this server.");
  const body = await req.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!USERNAME.test(username)) return fail(400, "Use 3 to 24 letters, numbers or underscores for your username.");
  if (password.length < 8 || password.length > 72) return fail(400, "Use a password of 8 to 72 characters.");

  // Vercel sets x-forwarded-for to the visitor's real address. Only a hash is kept.
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`kittydecks:${ip}`));
  const ip_hash = Buffer.from(digest).toString("hex");
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from("signup_attempts").select("*", { count: "exact", head: true }).eq("ip_hash", ip_hash).gte("at", since);
  if ((count ?? 0) >= PER_HOUR) return fail(429, "Too many new accounts from your network. Try again in an hour.");
  await admin.from("signup_attempts").insert({ ip_hash });
  await admin.from("signup_attempts").delete().lt("at", since); // old attempts aren't needed

  const { data, error } = await admin.auth.admin.createUser({ email: usernameEmail(username), password, email_confirm: true });
  if (error || !data.user) {
    return /already|exists|registered/i.test(error?.message ?? "") ? fail(409, "That username is taken.") : fail(500, "Couldn't make the account. Try again.");
  }
  // The sign-up trigger made the profile row; claim the username, or undo the account if someone already has it.
  const { error: nameError } = await admin.from("profiles").upsert({ id: data.user.id, username });
  if (nameError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return nameError.code === "23505" ? fail(409, "That username is taken.") : fail(500, "Couldn't make the account. Try again.");
  }
  return Response.json({ ok: true });
}
