import { starters } from "@/lib/data";
import { admin, fail, userOf } from "@/lib/server";

// Gives the signed-in player their one free starter deck's cards.
export async function POST(req: Request) {
  if (!admin) return fail(503, "Starter decks aren't set up on this server.");
  const user = await userOf(req);
  if (!user) return fail(401, "Sign in first.");
  const body = await req.json().catch(() => null);
  const s = starters.find((x) => x.id === body?.id);
  if (!s) return fail(400, "Unknown starter deck.");

  const { data: ok, error } = await admin.rpc("claim_starter", { p_user: user.id, p_starter: s.id });
  if (error) return fail(500, "Couldn't claim the deck right now. Try again.");
  if (!ok) return fail(409, "This account already took its free starter deck.");
  const numbers = [s.flag, s.buddy, ...Object.entries(s.cards).flatMap(([n, k]) => Array<string>(k).fill(n))];
  const { error: addError } = await admin.rpc("add_cards", { p_user: user.id, p_numbers: numbers });
  if (addError) {
    // Undo the claim so the player can try again rather than lose their starter.
    await admin.from("claims").update({ starter: null }).eq("user_id", user.id);
    return fail(500, "Couldn't add the cards. Try again.");
  }
  return Response.json({ ok: true });
}
