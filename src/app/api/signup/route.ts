import { admin, fail } from "@/lib/server";
import { USERNAME, usernameEmail } from "@/lib/names";

// Makes a username-and-password account. It has no real email, so it's confirmed here instead of by a mailed link.
// shortcut: no captcha or per-IP limit on sign-ups; add Supabase's captcha if bots start making accounts.
export async function POST(req: Request) {
  if (!admin) return fail(503, "Accounts aren't set up on this server.");
  const body = await req.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!USERNAME.test(username)) return fail(400, "Use 3 to 24 letters, numbers or underscores for your username.");
  if (password.length < 8 || password.length > 72) return fail(400, "Use a password of 8 to 72 characters.");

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
