// The rulebook's limits on what a clicked card may do: timing (phase and whose turn), costs, size, and keyword abilities.
// Card text itself is not modelled; the table keeps a separate, logged "card effect" menu for that.
import { SLOTS, move, type Inst, type Side, type Zone } from "./game.ts";

export type Phase = "start" | "main" | "attack" | "final";
export const PHASES: Phase[] = ["start", "main", "attack", "final"];
// Shared by both players. n counts turns from 1 (the first player's first turn); atk counts attacks declared this turn.
export type Turn = { id: string; phase: Phase; n: number; atk: number };
export type Cost = { gauge: number; life: number; other?: boolean };
export type Info = {
  name: string; type: string; size?: number; power?: number; critical?: number; defense?: number;
  attrs?: string[]; k?: string[]; lifelink?: number; call?: Cost; cast?: Cost; equip?: Cost;
  when?: string[]; // "You may only cast this card ..." limits, from scripts/build-meta.mjs whenOf()
  fx?: import("./ai.ts").Fx[]; // simple effects the computer carries out itself, from fxOf()
};
// What this player has used up this turn (reset when the turn number changes).
export type Used = { n: number; drew?: boolean; charged?: boolean; eqc?: boolean; attacks: number; restood: Record<number, number> };
// counter: usable at counter timing, so it can answer the opponent; react: an answer to being attacked or destroyed, never a play of its own.
// link: picks this card for a link attack (the table remembers it; nothing changes yet).
type Flags = { attack?: boolean; counter?: boolean; react?: boolean; link?: boolean };
// An attack on its way to the defender, whose own browser resolves it on their side.
// from: the attacker's areas that attacked, so a [Counterattack] can destroy them.
export type Hit = { target: "fighter" | "left" | "center" | "right"; name: string; power: number; critical: number; penetrate?: boolean; from: Zone[] };
export type Action = Flags & { label: string; text: string; next: Side; why?: string; hit?: Hit };
// foe: the opponent's visible field, for picking an attack target.
// link: this player's areas already picked for a link attack. attack: an attack on this player that hasn't been resolved yet.
type Ctx = { side: Side; zone: Zone; i: number; info: (no: string) => Info; turn: Turn | null; me: string; foe?: Partial<Record<Zone, Inst[]>>; link?: Zone[]; attack?: Hit | null };

const AREAS = ["left", "center", "right"] as const;
const LANE: Record<string, string> = { left: "Left", center: "Center", right: "Right", item: "Item" };
const EXTRA: [string, number][] = [["Hextuple Attack", 5], ["Quadruple Attack", 3], ["Triple Attack", 2], ["Double Attack", 1]];
const has = (x: Info, k: string) => !!x.k?.includes(k);

export const usedOf = (s: Side, n: number): Used => (s.used?.n === n ? s.used : { n, attacks: 0, restood: {} });
const withUsed = (s: Side, n: number, u: Partial<Used>): Side => ({ ...s, used: { ...usedOf(s, n), ...u } });

// Size on the field: the top card of each monster area.
export const fieldSize = (s: Side, info: Ctx["info"], skip?: Zone) =>
  AREAS.filter((a) => a !== skip).reduce((t, a) => t + (s.zones[a][0] ? info(s.zones[a][0].no).size ?? 0 : 0), 0);

// Pays a printed cost from the top of the gauge and from life; null when the gauge is short.
export function pay(s: Side, c?: Cost): Side | null {
  if (!c) return s;
  if (s.zones.gauge.length < c.gauge) return null;
  let t = s;
  for (let k = 0; k < c.gauge; k++) t = move(t, "gauge", 0, "drop");
  return { ...t, life: t.life - c.life };
}
const costText = (c?: Cost) => (!c ? "" : [c.gauge && `${c.gauge} gauge`, c.life && `${c.life} life`].filter(Boolean).join(" and ") + (c.other ? " (plus its other costs)" : ""));

// A whole pile leaves a field area: the card goes to `to`, its soul to the drop, and Lifelink takes its life.
export function clearArea(s: Side, area: Zone, info: Ctx["info"], to: Zone = "drop"): Side {
  const [top, ...soul] = s.zones[area];
  if (!top) return s;
  const zones = { ...s.zones, [area]: [], drop: [...soul.map((c) => ({ ...c, rest: false })), ...s.zones.drop] };
  zones[to] = [{ ...top, rest: false }, ...zones[to]];
  return { ...s, zones, life: s.life - (info(top.no).lifelink ?? 0) };
}
const moveArea = (s: Side, from: Zone, to: Zone): Side => ({ ...s, zones: { ...s.zones, [to]: s.zones[from], [from]: [] } });

// Takes card i out of `zone` and puts it on top of `area`, sending whatever was there to `old`.
function place(s: Side, zone: Zone, i: number, area: Zone, info: Ctx["info"], old: Zone = "drop"): Side {
  const card = s.zones[zone][i];
  const t = { ...s, zones: { ...s.zones, [zone]: s.zones[zone].filter((_, k) => k !== i) } };
  const cleared = clearArea(t, area, info, old);
  return { ...cleared, zones: { ...cleared.zones, [area]: [{ ...card, rest: false }] } };
}

// Why a card's own "You may only cast this card ..." limit isn't met right now, or undefined when it is.
function unmet(when: string[] | undefined, { side, turn, me, info, attack }: Ctx): string | undefined {
  const mine = turn?.id === me;
  const tops = SLOTS.flatMap((a) => (side.zones[a][0] ? [info(side.zones[a][0].no)] : []));
  const hasAttr = (x: Info, a: string) => a.split("&").every((p) => x.attrs?.some((t) => t.toLowerCase().includes(p.toLowerCase())));
  for (const w of when ?? []) {
    const [k, v] = w.split(/:|<=/);
    const bad =
      k === "attacked" ? !(attack && !mine) && "Only during an attack on you"
      : k === "fighterAttacked" ? attack?.target !== "fighter" && "Only while you (your fighter) are being attacked"
      : k === "monsterAttacked" ? !(attack && attack.target !== "fighter") && "Only while one of your monsters is being attacked"
      : k === "oppTurn" ? mine && "Only on your opponent's turn"
      : k === "myTurn" ? !mine && "Only on your turn"
      : k === "myFinal" ? !(mine && turn?.phase === "final") && "Only in your Final phase"
      : k === "attackPhase" ? turn?.phase !== "attack" && "Only in an Attack phase"
      : k === "centerEmpty" ? side.zones.center.length > 0 && "Only while your center is empty"
      : k === "noMonsters" ? AREAS.some((a) => side.zones[a].length) && "Only while you have no monsters on your field"
      : k === "atk3" ? !(mine && usedOf(side, turn!.n).attacks >= 3) && "Only after your cards attacked 3 times this turn"
      : k === "life" ? side.life > Number(v) && `Only at ${v} life or less`
      : k === "field" ? !tops.some((x) => hasAttr(x, v)) && `Only with a ${v.replace("&", " and ")} card on your field`
      : k === "item" ? !(side.zones.item[0] && hasAttr(info(side.zones.item[0].no), v)) && `Only with a ${v} item equipped`
      : k === "name" ? !tops.some((x) => x.name.toLowerCase().includes(v.toLowerCase())) && `Only with a "${v}" monster on your field`
      : false;
    if (bad) return bad;
  }
}

export function actionsFor(ctx: Ctx): Action[] {
  const { side, zone, i, info, turn, me, foe = {}, link = [] } = ctx;
  const card: Inst | undefined = side.zones[zone][i];
  if (!card || !turn) return [];
  const x = info(card.no);
  const mine = turn.id === me;
  const n = turn.n;
  const u = usedOf(side, n);
  const main = mine && turn.phase === "main";
  const final = mine && turn.phase === "final";
  const out: Action[] = [];
  const add = (label: string, text: string, next: Side | null, why?: string, f: Flags & { hit?: Hit } = {}) =>
    out.push({ label, text, next: next ?? side, why: next ? why : why ?? "Not enough gauge", ...f });
  const limit = unmet(x.when, ctx); // the card's own cast/call/equip limit

  // Calls a monster from `zone` to each monster area, paying its call cost.
  const calls = (via = "") => {
    const buddy = side.zones.buddy[0];
    const canBuddy = !side.buddied && zone === "hand" && buddy && !buddy.rest && info(buddy.no).name === x.name;
    for (const a of AREAS) {
      const paid = pay(side, x.call);
      const over = fieldSize(side, info, a) + (x.size ?? 0) > 3;
      const note = `${costText(x.call) ? `, paying ${costText(x.call)}` : ""}${side.zones[a].length ? `; ${info(side.zones[a][0].no).name} went to the drop` : ""}`;
      add(`Call to ${LANE[a]}${via}${over ? " (over size 3)" : ""}`, `called ${x.name} to ${LANE[a]}${via}${note}`, paid && place(paid, zone, i, a, info), limit);
      if (canBuddy && paid) {
        const t = place(paid, zone, i, a, info);
        add(`Buddy call to ${LANE[a]}`, `buddy called ${x.name} to ${LANE[a]}${note}, and gained 1 life`,
          { ...t, life: t.life + 1, buddied: true, zones: { ...t.zones, buddy: t.zones.buddy.map((c, k) => (k ? c : { ...c, rest: true })) } }, limit);
      }
    }
  };
  const equip = (cost?: Cost, via = "") => {
    const paid = pay(side, cost);
    const old = side.zones.item[0];
    add(`Equip${via}`, `equipped ${x.name}${via}${costText(cost) ? `, paying ${costText(cost)}` : ""}${old ? `; ${info(old.no).name} went to the drop` : ""}`, paid && place(paid, zone, i, "item", info), limit, { counter: has(x, "Counter") });
    if (old && has(x, "Equipment Change") && !u.eqc && paid)
      add("Equip (Equipment Change)", `equipped ${x.name} with Equipment Change; ${info(old.no).name} went back to the hand`, withUsed(place(paid, zone, i, "item", info, "hand"), n, { eqc: true }), limit, { counter: has(x, "Counter") });
  };
  const cast = () => {
    const paid = pay(side, x.cast);
    const to: Zone = has(x, "Set") ? "set" : "drop";
    add(to === "set" ? "Cast and set" : "Cast", `cast ${x.name}${to === "set" ? " and set it" : ""}${costText(x.cast) ? `, paying ${costText(x.cast)}` : ""}`,
      paid && move(paid, zone, i, to), limit, { counter: has(x, "Counter") });
  };

  if (zone === "hand") {
    const counter = has(x, "Counter");
    if (x.type === "Monster" && main) calls();
    if (x.type === "Impact Monster" && final) calls();
    if (x.type === "Item" && (main || (counter && mine))) equip(x.equip);
    if (x.type === "Spell" && (main || counter)) cast();
    if (x.type === "Impact" && (final || counter)) cast();
    if (x.type === "Monster") {
      for (const k of ["Transform", "Ride", "Station", "Dragonify"]) if (has(x, k) && main) equip(undefined, ` (${k})`);
      if (has(x, "Impact Transform") && final) equip(undefined, " (Impact Transform)");
      if (has(x, "Crossnize") && main)
        for (const a of AREAS) {
          const host = side.zones[a][0];
          if (host && info(host.no).attrs?.includes("Neodragon"))
            add(`Crossnize into ${info(host.no).name}`, `crossnized ${x.name} into the soul of ${info(host.no).name}`, move(side, "hand", i, a, "bottom"));
        }
    }
    if (mine && turn.phase === "start" && !u.charged) {
      const t = withUsed(move(side, "hand", i, "gauge"), n, { charged: true });
      add("Charge & draw", "charged a card and drew", t.zones.deck.length ? move(t, "deck", 0, "hand", "bottom") : t);
    }
  }

  if ((SLOTS as readonly string[]).includes(zone) && i === 0) {
    const area = zone;
    const items = area === "item";
    const extra = EXTRA.find(([k]) => has(x, k));
    const soul = side.zones[area].length - 1;
    if (mine && turn.phase === "attack" && !card.rest && !link.includes(area)) {
      // One card attacks, or (with a link) every picked card attacks together: power and critical add up, and it counts as one attack.
      const areas = [...link, area];
      const tops = areas.map((a) => info(side.zones[a][0].no));
      const why = areas.includes("item") && side.zones.center.length ? "Your item can attack only while your center is empty"
        : n === 1 && u.attacks >= 1 ? "The first player attacks only once on the first turn" : undefined;
      const rested = { ...side, zones: { ...side.zones, ...Object.fromEntries(areas.map((a) => [a, side.zones[a].map((c, k) => (k ? c : { ...c, rest: true }))])) } };
      const power = tops.reduce((t, y) => t + (y.power ?? 0), 0), critical = tops.reduce((t, y) => t + (y.critical ?? 0), 0);
      const name = tops.map((y) => y.name).join(" + ");
      const pen = tops.some((y) => has(y, "Penetrate"));
      const with_ = `with ${name} (${power} power, ${critical} critical)${pen ? " [Penetrate]" : ""}`;
      const next = withUsed(rested, n, { attacks: u.attacks + 1 });
      const hit = (target: Hit["target"]): Hit => ({ target, name, power, critical, penetrate: pen || undefined, from: areas });
      const pre = link.length ? "Link attack" : "Attack", verb = link.length ? "link attacked" : "attacked";
      for (const a of AREAS) if (foe[a]?.length) add(`${pre} ${LANE[a]}: ${info(foe[a]![0].no).name}`, `${verb} ${info(foe[a]![0].no).name} in the ${LANE[a]} ${with_}`, next, why, { attack: true, hit: hit(a) });
      // A monster in the opponent's center guards the fighter.
      add(`${pre} fighter`, `${verb} the fighter ${with_}`, next, why ?? (foe.center?.length ? "A monster in the opponent's center guards the fighter" : undefined), { attack: true, hit: hit("fighter") });
      // Another standing card that could join: offer to pick this one for a link attack.
      const more = [...AREAS, "item"].some((a) => a !== area && !link.includes(a as Zone) && side.zones[a as Zone][0] && !side.zones[a as Zone][0].rest);
      if (more) add(link.length ? "Add to the link attack" : "Start a link attack", `picked ${x.name} for a link attack`, side, why, { link: true });
    }
    if (mine && turn.phase === "attack" && card.rest && extra && (u.restood[card.id] ?? 0) < extra[1])
      add(`Stand (${extra[0]})`, `stood ${x.name} with ${extra[0]}`, withUsed({ ...side, zones: { ...side.zones, [area]: side.zones[area].map((c, k) => (k ? c : { ...c, rest: false })) } }, n,
        { restood: { ...u.restood, [card.id]: (u.restood[card.id] ?? 0) + 1 } }));
    if (has(x, "Move") && !items && turn.phase === "attack" && turn.atk === 0)
      for (const a of AREAS) if (a !== area && !side.zones[a].length) add(`Move to ${LANE[a]}`, `moved ${x.name} to ${LANE[a]} [Move]`, moveArea(side, area, a), undefined, { counter: true });
    if (main && !items) for (const k of ["Transform", "Ride"]) if (has(x, k)) {
      const t = clearArea(side, "item", info);
      const [, ...soulCards] = t.zones[area];
      add(`Equip (${k})`, `equipped ${x.name} as an item (${k}); its soul went to the drop`,
        { ...t, zones: { ...t.zones, item: [{ ...card, rest: false }], [area]: [], drop: [...soulCards, ...t.zones.drop] } });
    }
    if (has(x, "Soulguard") && soul > 0)
      add("Soulguard", `used Soulguard: ${x.name} stays, 1 soul went to the drop`, move(side, area, soul, "drop"), undefined, { react: true });
    add(items ? "Destroyed / to drop" : "Destroyed → drop", `${x.name} went to the drop${x.lifelink ? ` [Lifelink ${x.lifelink}]` : ""}`, clearArea(side, area, info), undefined, { react: true });
  }

  // A card in a soul (index 1+ of a field area).
  if ((SLOTS as readonly string[]).includes(zone) && i > 0 && has(x, "Purge")) {
    const host = info(side.zones[zone][0].no);
    if (x.attrs?.includes("Weaponry") && host.attrs?.includes("Mobile Aerial Team"))
      add("Purge → gauge", `purged ${x.name} from the soul of ${host.name} into the gauge`, move(side, zone, i, "gauge"), undefined, { counter: true });
  }
  if (zone === "set") add("Destroyed → drop", `${x.name} left the set zone`, move(side, "set", i, "drop"), undefined, { react: true });
  if (zone === "drop" && has(x, "Ambush") && main && x.type === "Monster") calls(" (Ambush)");
  return out;
}

export type Found = Action & { zone: Zone; i: number };
// Every action the player could take right now, across all their cards.
export function everyAction(side: Side, turn: Turn | null, me: string, info: Ctx["info"], foe?: Ctx["foe"], attack?: Hit | null, link?: Zone[]): Found[] {
  const zones: Zone[] = ["hand", ...SLOTS, "set", "drop"];
  return zones.flatMap((zone) => side.zones[zone].flatMap((_, i) => actionsFor({ side, zone, i, info, turn, me, foe, attack, link }).map((a) => ({ ...a, zone, i }))));
}
// Something the turn player can still do on their own, so their phase should not move on by itself.
// Counter-timing plays don't count: they stay usable in later phases (and on the opponent's turn), so they must not hold up the turn.
export const canPlay = (all: Action[]) => all.some((a) => !a.why && !a.react && !a.counter);
// Answers to what the opponent just did. Being attacked also opens the react abilities (Counterattack, Soulguard).
// Soulguard is left out: resolveHit uses it by itself.
export const responses = (all: Found[], attacked: boolean) =>
  all.filter((a) => !a.why && (a.counter || (attacked && a.react && !a.label.startsWith("Destroyed") && a.label !== "Soulguard")));

// The defender's side after an attack lands: a monster with defense <= power is destroyed (Soulguard keeps it by dropping a soul),
// the fighter takes damage equal to critical, and Penetrate deals damage when it destroys the center.
// counterattack: the attacked monster has [Counterattack] and is still on the field, so the cards that attacked it are destroyed.
export function resolveHit(s: Side, h: Hit, info: Ctx["info"]): { next: Side; text: string; counterattack?: boolean } {
  if (h.target === "fighter") return { next: { ...s, life: s.life - h.critical }, text: `took ${h.critical} damage from ${h.name}` };
  const top = s.zones[h.target][0];
  if (!top) return { next: s, text: `had no monster left in the ${LANE[h.target]}, so ${h.name}'s attack missed` };
  const x = info(top.no);
  const ca = has(x, "Counterattack") || undefined;
  if ((x.defense ?? 0) > h.power) return { next: s, text: `kept ${x.name} (${x.defense} defense) against ${h.name} (${h.power} power)${ca ? " [Counterattack]" : ""}`, counterattack: ca };
  const soul = s.zones[h.target].length - 1;
  let next = has(x, "Soulguard") && soul > 0 ? move(s, h.target, soul, "drop") : clearArea(s, h.target, info);
  let text = soul > 0 && has(x, "Soulguard") ? `kept ${x.name} with Soulguard (1 soul to the drop)` : `lost ${x.name} to ${h.name}${x.lifelink ? ` [Lifelink ${x.lifelink}]` : ""}`;
  if (h.penetrate && h.target === "center") { next = { ...next, life: next.life - h.critical }; text += `, and took ${h.critical} damage [Penetrate]`; }
  const stays = ca && next.zones[h.target][0]?.id === top.id;
  return { next, text: stays ? `${text} [Counterattack]` : text, counterattack: stays || undefined };
}
// Win and loss: no life left, or no cards left in the deck.
export const lost = (p: { life: number; deck: number }) => p.life <= 0 || p.deck <= 0;

// The attacker's side when the monster it attacked answers with [Counterattack]: every card that attacked is destroyed.
export function counterattacked(s: Side, from: Zone[], info: Ctx["info"]): { next: Side; text: string } {
  const names = from.flatMap((a) => (s.zones[a][0] ? [info(s.zones[a][0].no).name] : []));
  return { next: from.reduce((t, a) => clearArea(t, a, info), s), text: `lost ${names.join(" and ")} to Counterattack` };
}
