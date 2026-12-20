import { setById, cardsOf } from "@/lib/data";
import { openBox, pulledKeys, seeded } from "@/lib/packs";
import { admin, fail, userOf } from "@/lib/server";

// Opens one box for the signed-in player: rolled here, saved here, so pulls can't be faked from the browser.
export async function POST(req: Request) {
  if (!admin) return fail(503, "Pack opening isn't set up on this server.");
  const user = await userOf(req);
  if (!user) return fail(401, "Sign in to open packs to your account.");
  const body = await req.json().catch(() => null);
  const set = typeof body?.set === "string" ? setById(body.set) : undefined;
  if (!set) return fail(400, "Unknown set.");

  const { data: allowed, error: limitError } = await admin.rpc("try_open", { p_user: user.id });
  if (limitError) return fail(500, "Couldn't open a box right now. Try again.");
  if (!allowed) return fail(429, "Slow down: one box every 2 seconds.");

  const box = openBox(cardsOf(set.id), set.kind, seeded(crypto.getRandomValues(new Uint32Array(1))[0]));
  const { error } = await admin.rpc("add_cards", { p_user: user.id, p_numbers: pulledKeys(box.flat()) });
  if (error) return fail(500, "Couldn't save your pulls. Nothing was added; try again.");
  return Response.json({ box });
}
