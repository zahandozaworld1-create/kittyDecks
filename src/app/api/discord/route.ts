import { cards } from "@/lib/data";
import meta from "@/data/meta.json";

// The KittyDecks Discord bot. Discord sends its button clicks and slash commands here (the app's
// "Interactions Endpoint URL"), so the bot needs no server of its own running.
const SITE = "https://kittydecks.vercel.app";
const API = "https://discord.com/api/v10";
const EPHEMERAL = 64;

const hex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (b) => parseInt(b, 16));
async function signed(req: Request, body: string) {
  const key = process.env.DISCORD_PUBLIC_KEY;
  const sig = req.headers.get("x-signature-ed25519");
  const time = req.headers.get("x-signature-timestamp");
  if (!key || !sig || !time) return false;
  const pub = await crypto.subtle.importKey("raw", hex(key), { name: "Ed25519" }, false, ["verify"]);
  return crypto.subtle.verify("Ed25519", pub, hex(sig), new TextEncoder().encode(time + body));
}

const reply = (content: string, extra: object = {}) => Response.json({ type: 4, data: { content, flags: EPHEMERAL, ...extra } });

type Interaction = {
  type: number; guild_id?: string;
  member?: { user: { id: string }; roles: string[] };
  data?: { name?: string; custom_id?: string; options?: { name: string; value: string }[] };
};

// Buttons carry the role they give in their id ("verify:<role>" or "toggle:<role>"). Only the bot posts buttons,
// and Discord signs every click, so a member can't make one that hands out another role.
async function giveRole(i: Interaction, kind: string, role: string) {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!i.member || !i.guild_id || !token) return reply("This button isn't switched on yet. Ask a moderator.");
  const has = i.member.roles.includes(role);
  if (kind === "verify" && has) return reply("You're already verified. Have fun!");
  const res = await fetch(`${API}/guilds/${i.guild_id}/members/${i.member.user.id}/roles/${role}`, {
    method: has ? "DELETE" : "PUT", headers: { Authorization: `Bot ${token}`, "X-Audit-Log-Reason": `Pressed ${kind}` },
  });
  if (!res.ok) return reply("That didn't work. Try again in a minute, or ask a moderator.");
  if (kind === "verify") return reply(`You're in! Say hi in #general, and read #how-to-use-the-site to get started on ${SITE}.`);
  return reply(has ? "Done: you won't be pinged for games any more." : "Done: you'll be pinged when someone is looking for a game.");
}

const META = meta as Record<string, { size?: number; power?: number; critical?: number; defense?: number }>;
function card(query: string) {
  const q = query.toLowerCase().trim();
  const found = cards.find((c) => c.name.toLowerCase() === q) ?? cards.find((c) => c.name.toLowerCase().includes(q));
  if (!found) return reply(`No card called "${query}". Try part of its name.`);
  const m = META[found.name] ?? {};
  const stats = [m.size !== undefined && `Size ${m.size}`, m.power && `Power ${m.power}`, m.critical && `Critical ${m.critical}`, m.defense && `Defense ${m.defense}`].filter(Boolean).join(" · ");
  return Response.json({ type: 4, data: { embeds: [{
    title: found.name, url: found.wiki, color: 0xfbbf24,
    description: [`${found.type} · ${found.world} · ${found.number}`, stats].filter(Boolean).join("\n"),
    image: found.img ? { url: found.img } : undefined,
    footer: { text: "Card picture and text: Buddyfight Wiki" },
  }] } });
}

const HELP = [
  `**KittyDecks** is a free fan site for Future Card Buddyfight: ${SITE}`,
  `• Open packs and see the pull rates: ${SITE}/packs`,
  `• Look up any card: ${SITE}/cards`,
  `• Build and share decks: ${SITE}/decks`,
  `• Play the computer, a friend, or ranked: ${SITE}/play`,
  "Bot commands: `/play` makes a game room to share, `/card` shows a card, `/help` shows this.",
].join("\n");

export async function POST(req: Request) {
  const body = await req.text();
  if (!(await signed(req, body))) return new Response("Bad signature", { status: 401 });
  const i = JSON.parse(body) as Interaction;
  if (i.type === 1) return Response.json({ type: 1 });
  const button = i.type === 3 && i.data?.custom_id?.match(/^(verify|toggle):(\d+)$/);
  if (button) return giveRole(i, button[1], button[2]);
  if (i.type === 2) {
    if (i.data?.name === "play") {
      const code = crypto.randomUUID().slice(0, 8);
      return Response.json({ type: 4, data: { content: `<@${i.member?.user.id}> opened a game room. Join here: ${SITE}/play/room#${code}` } });
    }
    if (i.data?.name === "card") return card(i.data.options?.find((o) => o.name === "name")?.value ?? "");
    if (i.data?.name === "help") return reply(HELP);
  }
  return reply("I don't know that one. Try /help.");
}
