// Builds the KittyDecks Discord server: roles, channels, permissions, AutoMod, guide posts, bot commands.
// Safe to run again: it reuses what already exists by name and only posts a guide into a channel the bot hasn't posted in.
// Run: DISCORD_BOT_TOKEN=... node scripts/discord-setup.mjs [--endpoint]
//   --endpoint also points the app's Interactions Endpoint URL at the live site (do this once /api/discord is deployed).
import { readFileSync } from "node:fs";

const SITE = "https://kittydecks.vercel.app";
const API = "https://discord.com/api/v10";
const TOKEN = process.env.DISCORD_BOT_TOKEN ?? "placeholder"; // in the cloud session the proxy fills the real token in

async function call(method, path, body, reason = "KittyDecks setup") {
  for (;;) {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bot ${TOKEN}`, "Content-Type": "application/json", "X-Audit-Log-Reason": reason },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 429) {
      const wait = ((await res.json()).retry_after ?? 1) * 1000 + 100;
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
    return text ? JSON.parse(text) : null;
  }
}

// Permission bits.
const P = {
  view: 1n << 10n, send: 1n << 11n, history: 1n << 16n, react: 1n << 6n, embed: 1n << 14n, attach: 1n << 15n,
  commands: 1n << 31n, threads: 1n << 35n, threadSend: 1n << 38n, connect: 1n << 20n, speak: 1n << 21n,
  vad: 1n << 25n, stream: 1n << 9n, nick: 1n << 26n,
  kick: 1n << 1n, ban: 1n << 2n, audit: 1n << 7n, manageMessages: 1n << 13n, mute: 1n << 22n, deafen: 1n << 23n,
  move: 1n << 24n, manageNicks: 1n << 27n, manageThreads: 1n << 34n, timeout: 1n << 40n,
};
const bits = (...k) => String(k.reduce((a, x) => a | P[x], 0n));
const MEMBER = bits("view", "send", "history", "react", "embed", "attach", "commands", "threads", "threadSend", "connect", "speak", "vad", "stream", "nick");
const MOD = bits("kick", "ban", "audit", "manageMessages", "mute", "deafen", "move", "manageNicks", "manageThreads", "timeout");

const app = await call("GET", "/applications/@me");
const guilds = await call("GET", "/users/@me/guilds");
if (guilds.length !== 1) throw new Error(`The bot should be in exactly one server, found ${guilds.length}.`);
const G = guilds[0].id;
const guild = await call("GET", `/guilds/${G}`);
console.log(`Setting up "${guild.name}" (${G}) as ${app.name}`);

// Roles.
const roles = await call("GET", `/guilds/${G}/roles`);
async function role(name, body) {
  const found = roles.find((r) => r.name === name);
  if (found) return call("PATCH", `/guilds/${G}/roles/${found.id}`, body);
  return call("POST", `/guilds/${G}/roles`, { name, ...body });
}
const mod = await role("Moderator", { permissions: String(BigInt(MEMBER) | BigInt(MOD)), color: 0xef4444, hoist: true, mentionable: true });
const member = await role("Member", { permissions: MEMBER, color: 0xfbbf24 });
const lfg = await role("Looking to play", { permissions: "0", color: 0x34d399, mentionable: true });
// Everyone, verified or not, can only read the Start Here channels until they press Verify.
await call("PATCH", `/guilds/${G}/roles/${G}`, { permissions: bits("view", "history", "react") });

// Channels.
const channels = await call("GET", `/guilds/${G}/channels`);
const TEXT = 0, VOICE = 2, CATEGORY = 4;
const allow = (id, p, deny = "0") => ({ id, type: 0, allow: p, deny });
const deny = (id, p) => ({ id, type: 0, allow: "0", deny: p });
const order = []; // channels in the order this script lists them, to set their positions at the end
async function channel(name, type, parent, extra = {}) {
  const found = channels.find((c) => c.name === name && c.type === type);
  const body = { name, type, parent_id: parent?.id, ...extra, position: order.length };
  const made = found ? await call("PATCH", `/channels/${found.id}`, body) : await call("POST", `/guilds/${G}/channels`, body);
  if (!found) channels.push(made);
  order.push(made.id);
  return made;
}
// Start Here: everyone reads, only moderators post. Guide: members read, moderators post.
const membersOnly = [deny(G, bits("view")), allow(member.id, bits("view")), allow(mod.id, bits("view"))];
const modPosts = allow(mod.id, bits("view", "send"));
const readOnly = [allow(G, bits("view"), bits("send", "threads")), deny(member.id, bits("send", "threads")), modPosts];

const start = await channel("📌 Start Here", CATEGORY, null, { permission_overwrites: readOnly });
const welcome = await channel("welcome", TEXT, start, { topic: "Welcome to KittyDecks!", permission_overwrites: readOnly });
const rules = await channel("rules", TEXT, start, { topic: "Read these before you verify.", permission_overwrites: readOnly });
const verify = await channel("verify", TEXT, start, { topic: "Press the button to unlock the server.", permission_overwrites: [allow(G, bits("view"), bits("send", "threads")), deny(member.id, bits("view", "send", "threads")), modPosts] });
const news = await channel("announcements", TEXT, start, { topic: "Site updates and server news.", permission_overwrites: readOnly });

const guideOverwrites = [deny(G, bits("view")), allow(member.id, bits("view"), bits("send", "threads")), modPosts];
const guide = await channel("📖 KittyDecks Guide", CATEGORY, null, { permission_overwrites: guideOverwrites });
const howto = await channel("how-to-use-the-site", TEXT, guide, { topic: `Everything you can do on ${SITE}`, permission_overwrites: guideOverwrites });
const howplay = await channel("how-to-play", TEXT, guide, { topic: "The basics of a Buddyfight game.", permission_overwrites: guideOverwrites });

const community = await channel("💬 Community", CATEGORY, null, { permission_overwrites: membersOnly });
const general = await channel("general", TEXT, community, { topic: "Chat about anything Buddyfight.", permission_overwrites: membersOnly });
await channel("introductions", TEXT, community, { topic: "Say who you are and which world you play.", permission_overwrites: membersOnly });
await channel("deck-sharing", TEXT, community, { topic: "Share your deck links from the site and ask for advice.", permission_overwrites: membersOnly });
await channel("pack-pulls", TEXT, community, { topic: "Show off what you pulled.", permission_overwrites: membersOnly });
await channel("card-talk", TEXT, community, { topic: "Rulings, combos and card questions. Try /card <name>.", permission_overwrites: membersOnly });
await channel("off-topic", TEXT, community, { topic: "Anything that isn't Buddyfight.", permission_overwrites: membersOnly });
const ideas = await channel("ideas-and-bugs", TEXT, community, { topic: "Tell us what to add to the site, or what's broken.", permission_overwrites: membersOnly });

const play = await channel("🎮 Play", CATEGORY, null, { permission_overwrites: membersOnly });
const lfgChannel = await channel("looking-for-game", TEXT, play, { topic: "Use /play for a room link, then hop into a table.", permission_overwrites: membersOnly });
await channel("match-results", TEXT, play, { topic: "Post your wins (and losses).", permission_overwrites: membersOnly });
await channel("bot-commands", TEXT, play, { topic: "/play, /card and /help live here.", permission_overwrites: membersOnly });
await channel("Lounge", VOICE, play, { permission_overwrites: membersOnly });
for (let n = 1; n <= 4; n++) await channel(`Table ${n}`, VOICE, play, { user_limit: 4, permission_overwrites: membersOnly });

const staffOverwrites = [deny(G, bits("view")), deny(member.id, bits("view")), allow(mod.id, bits("view"))];
const staff = await channel("🛡️ Staff", CATEGORY, null, { permission_overwrites: staffOverwrites });
await channel("mod-chat", TEXT, staff, { permission_overwrites: staffOverwrites });
const modlog = await channel("mod-log", TEXT, staff, { topic: "AutoMod reports land here.", permission_overwrites: staffOverwrites });
await call("PATCH", `/guilds/${G}/channels`, order.map((id, position) => ({ id, position })));

// Server settings: verified email to chat, scan every image, only ping on mentions, join messages in #welcome.
let icon;
try { icon = `data:image/png;base64,${readFileSync(new URL("../src/app/apple-icon.png", import.meta.url)).toString("base64")}`; } catch { /* keep the current icon */ }
await call("PATCH", `/guilds/${G}`, {
  verification_level: 1, explicit_content_filter: 2, default_message_notifications: 1,
  system_channel_id: welcome.id, system_channel_flags: 0, ...(guild.icon ? {} : { icon }),
});

// AutoMod: Discord's own filters, so they work even if the site is down. Moderators are exempt.
const rulesNow = await call("GET", `/guilds/${G}/auto-moderation/rules`);
const alert = { type: 2, metadata: { channel_id: modlog.id } };
const block = (msg) => ({ type: 1, metadata: { custom_message: msg } });
async function automod(name, body) {
  const found = rulesNow.find((r) => r.name === name);
  const full = { name, event_type: 1, enabled: true, exempt_roles: [mod.id], ...body };
  return found ? call("PATCH", `/guilds/${G}/auto-moderation/rules/${found.id}`, full) : call("POST", `/guilds/${G}/auto-moderation/rules`, full);
}
await automod("Slurs, swearing and NSFW", { trigger_type: 4, trigger_metadata: { presets: [1, 2, 3] }, actions: [block("Please keep it friendly."), alert] });
await automod("Spam", { trigger_type: 3, actions: [block("That looked like spam."), alert] });
await automod("Mass mentions", {
  trigger_type: 5, trigger_metadata: { mention_total_limit: 5, mention_raid_protection_enabled: true },
  actions: [block("Too many pings at once."), { type: 3, metadata: { duration_seconds: 600 } }, alert],
});
await automod("Other server invites", {
  trigger_type: 1, trigger_metadata: { regex_patterns: ["discord(?:\\.gg|(?:app)?\\.com/invite)/\\S+"] },
  actions: [block("Invites to other servers aren't allowed."), alert],
});

// Guide posts.
const posted = async (ch) => (await call("GET", `/channels/${ch.id}/messages?limit=50`)).some((m) => m.author.id === app.id && m.type === 0); // type 0: a real post, not a join notice
async function post(ch, msg, pin = false) {
  if (await posted(ch)) return console.log(`  #${ch.name}: already posted`);
  const m = await call("POST", `/channels/${ch.id}/messages`, msg);
  if (pin) await call("PUT", `/channels/${ch.id}/pins/${m.id}`);
  console.log(`  #${ch.name}: posted`);
}
const AMBER = 0xfbbf24;
const button = (label, custom_id, style = 1, emoji) => ({ type: 2, style, label, custom_id, emoji });
const link = (label, url) => ({ type: 2, style: 5, label, url });

await post(welcome, { embeds: [{
  color: AMBER, title: "Welcome to KittyDecks! 🐾",
  description: [
    `KittyDecks is a free fan site for **Future Card Buddyfight**: open packs, collect cards, build decks and play online at ${SITE}`,
    "",
    `**1.** Read <#${rules.id}>`,
    `**2.** Press the button in <#${verify.id}> to unlock the server`,
    `**3.** Learn the site in <#${howto.id}>, then find a game in <#${lfgChannel.id}>`,
    "",
    "KittyDecks isn't made by or linked to Bushiroad. Card pictures and text come from the Buddyfight Wiki.",
  ].join("\n"),
}], components: [{ type: 1, components: [link("Open KittyDecks", SITE)] }] }, true);

await post(rules, { embeds: [{
  color: AMBER, title: "Server rules",
  description: [
    "**1. Be kind.** No harassment, hate, slurs or personal attacks. Disagree about cards, not people.",
    "**2. Keep it safe for everyone.** No NSFW, gore or shock content. Many players are young.",
    "**3. No spam or ads.** No invite links to other servers, mass pings or self-promotion without a moderator's OK.",
    "**4. Play fair.** No cheating, exploiting bugs in ranked, or using alt accounts to farm rating. Report bugs in ideas-and-bugs instead.",
    "**5. No selling or scams.** Don't trade for real money and never share your password. Staff will never ask for it.",
    "**6. Use the right channel**, and keep voice tables for playing and chatting.",
    "**7. Follow Discord's Terms of Service and Community Guidelines.**",
    "",
    "Moderators have the final say. Breaking the rules can get you a warning, a timeout, a kick or a ban.",
    `Need help? Ping <@&${mod.id}>.`,
  ].join("\n"),
}] }, true);

await post(verify, {
  embeds: [{ color: AMBER, title: "Verify to join in", description: `Press **Verify** to say you've read <#${rules.id}> and unlock the rest of the server.` }],
  components: [{ type: 1, components: [button("Verify", `verify:${member.id}`, 3, { name: "✅" })] }],
});

await post(news, { embeds: [{ color: AMBER, title: "The KittyDecks server is open!", description: `Site news and updates will be posted here. Play now at ${SITE}` }] });

await post(howto, { embeds: [
  { color: AMBER, title: "How to use KittyDecks", description: `Everything happens at ${SITE}, on phone or computer. Here's a tour.` },
  { color: AMBER, title: "1. Make an account", url: `${SITE}/login`, description: "Press **Sign in**. Make an account with a username and password, sign in with Discord, or use an email link. Your cards and decks then follow you to any device." },
  { color: AMBER, title: "2. Get your first deck", url: `${SITE}/start`, description: "Pick one free starter deck (a real Trial Deck) to start your collection." },
  { color: AMBER, title: "3. Open packs", url: `${SITE}/packs`, description: "Open any booster. Each set page shows its real pull rates. Cards you pull go into your collection." },
  { color: AMBER, title: "4. Browse cards and your collection", url: `${SITE}/cards`, description: `Search every card with its art and ability text. **Collection** shows how much of each set you own. In Discord, type \`/card <name>\` to look one up.` },
  { color: AMBER, title: "5. Build and share decks", url: `${SITE}/decks`, description: `Build decks from your cards, see their stats, and make them public to share the link in <#${channels.find((c) => c.name === "deck-sharing").id}>.` },
  { color: AMBER, title: "6. Play", url: `${SITE}/play`, description: [
    "• **Computer:** practise against a bot that learns how players use each deck.",
    `• **Friend:** make a room and send the link. In Discord, \`/play\` makes one for you; then join a voice **Table** to talk while you play.`,
    "• **Casual or Ranked:** join the queue to be matched. Ranked wins and losses move your rating on the leaderboard.",
  ].join("\n") },
  { color: AMBER, title: "7. Friends", url: `${SITE}/friends`, description: "Add friends by username and invite them straight to a game." },
] }, true);

await post(howplay, { embeds: [{
  color: AMBER, title: "Buddyfight in one minute",
  description: [
    "• You start with **10 life**, a **flag** that says which world you play, and a **buddy** monster.",
    "• Each turn: **draw**, **charge & draw** (put a hand card into your gauge, draw one), then the **main phase**: call monsters, equip an item and cast spells, paying with gauge and life.",
    "• You have three zones: **left, center and right**. Monsters' sizes on the field can't add up to more than 3.",
    "• In the **attack phase**, attack monsters or the fighter. Link attacks add up power. Hits on the fighter deal **critical** damage.",
    "• Counters (marked ⚡) can be cast on the other player's turn, like shields that nullify an attack.",
    "• Bring your opponent to 0 life to win.",
    "",
    `The site's tutorial walks you through a real game: ${SITE}/start`,
  ].join("\n"),
}] }, true);

await post(lfgChannel, {
  embeds: [{ color: AMBER, title: "Find a game", description: `Type \`/play\` to get a room link, post it here and ping <@&${lfg.id}>. Then join a **Table** voice channel to talk while you play.\nWant a ping when someone's looking? Press the button. Press it again to stop.` }],
  components: [{ type: 1, components: [button("Ping me for games", `toggle:${lfg.id}`, 2, { name: "🔔" })] }],
}, true);

await post(ideas, { content: "Got an idea for the site, or found a bug? Post it here with a screenshot if you can. Thanks for helping make KittyDecks better!" });
await post(general, { content: `Welcome in! 👋 New here? Start with <#${howto.id}>.` });

// Slash commands, then the endpoint they're sent to.
await call("PUT", `/applications/${app.id}/commands`, [
  { name: "play", description: "Make a KittyDecks game room to share", type: 1 },
  { name: "card", description: "Look up a Buddyfight card", type: 1, options: [{ type: 3, name: "name", description: "Card name, or part of it", required: true }] },
  { name: "help", description: "How to use KittyDecks", type: 1 },
]);
await call("PATCH", "/applications/@me", {
  description: `The KittyDecks helper: verify, game rooms and card lookups. ${SITE}`,
  ...(process.argv.includes("--endpoint") ? { interactions_endpoint_url: `${SITE}/api/discord` } : {}),
});

const invites = await call("GET", `/guilds/${G}/invites`);
const invite = invites.find((i) => i.max_age === 0 && i.max_uses === 0 && i.inviter?.id === app.id)
  ?? await call("POST", `/channels/${welcome.id}/invites`, { max_age: 0, max_uses: 0, unique: false });
console.log(`Done. Invite link: https://discord.gg/${invite.code}`);
console.log(`Public key for DISCORD_PUBLIC_KEY: ${app.verify_key}`);
