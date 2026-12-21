// The computer opponent: a player in a local room (localRoom.ts) that speaks the same messages as a person's table
// and only makes moves the rulebook allows (rules.ts). What to play comes from its game plan (ai.ts), which learns
// from how people play the same deck (habits.ts).
import { draw, newSide, publicSide, standAll, type PublicSide, type Side, type Zone } from "./game.ts";
import { counterattacked, everyAction, lost, resolveHit, responses, usedOf, type Hit, type Info, type Phase, type Turn } from "./rules.ts";
import { applyFx, choose, defend, makePlan, type Plan } from "./ai.ts";
import { deckKey, flagKey, type Habit } from "./habits.ts";
import type { LocalChannel } from "./localRoom.ts";
import type { Deck } from "./deck.ts";

export const BOT_ID = "cpu";
export const BOT_NAME = "Computer";
const PHASE: Record<Phase, string> = { start: "Start phase", main: "Main phase", attack: "Attack phase", final: "Final phase" };
type Chain = { by: string; text: string; attack: boolean; hit?: Hit };
// Everything needed to pick the game up again after the page reloads.
export type BotSave = { side: Side; turn: Turn | null };
type Opts = { delay?: number; saved?: BotSave | null; save?: (s: BotSave) => void; habits?: Promise<Habit[]>; rnd?: () => number };

export function startBot(ch: LocalChannel, deck: Deck, info: (no: string) => Info, { delay = 900, saved, save, habits, rnd = Math.random }: Opts = {}) {
  let side: Side = saved?.side ?? newSide(deck, rnd);
  let turn: Turn | null = saved?.turn ?? null;
  let foe: PublicSide | null = null;
  let waiting = false, hitOut = false, stopped = false;
  let link: Zone[] = []; // cards picked for a link attack
  let countered: Hit | null = null; // an attack on the computer it answered with a counter: nullify it once the counter stands
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Plays on paper at first, then the way people play this deck once their games have loaded.
  let plan: Plan = makePlan([], "", "");
  void habits?.then((h) => { plan = makePlan(h, deckKey(side), flagKey(side)); }).catch(() => {});

  const send = (event: string, payload: object) => void ch.send({ type: "broadcast", event, payload });
  const log = (text: string) => send("log", { text: `${BOT_NAME} ${text}` });
  const keep = () => save?.({ side, turn });
  const apply = (next: Side, text?: string) => { side = next; keep(); send("state", publicSide(side, BOT_ID, BOT_NAME)); if (text) log(text); };
  const setTurn = (t: Turn, text?: string) => { turn = t; keep(); send("turn", t); if (text) log(text); };
  const offer = (text: string, attack = false, hit?: Hit) => { send("chain", { by: BOT_NAME, text, attack, hit }); waiting = true; };
  const over = () => lost(publicSide(side, BOT_ID, BOT_NAME)) || (!!foe && lost(foe));
  const later = () => { clearTimeout(timer); if (!stopped) timer = setTimeout(step, delay); };
  // A card's own simple effects (draw, charge, life, search), once it's cast or enters the field.
  const effects = (no: string, on: "cast" | "enter") => {
    const fx = (info(no).fx ?? []).filter((f) => f.on === on);
    const r = fx.length ? applyFx(side, fx, info, plan.value, rnd) : null;
    if (r) apply(r.next, `used ${info(no).name}: ${r.text}`);
  };

  function step() {
    if (stopped || waiting || !turn || turn.id !== BOT_ID || !foe || over()) return;
    const t: Turn = turn;
    if (t.phase === "start" && !usedOf(side, t.n).drew) {
      const st = standAll(side);
      apply({ ...(st.zones.deck.length ? draw(st) : st), used: { ...usedOf(st, t.n), drew: true } }, "stood their cards and drew");
      return later();
    }
    if (t.phase !== "attack") link = [];
    const move = choose(everyAction(side, t, BOT_ID, info, foe.zones, null, link), { side, turn: t, foe, info, plan });
    if (move) {
      const no = side.zones[move.zone][move.i].no;
      if (move.link) { link = [...link, move.zone]; log(move.text); return later(); }
      apply(move.next, move.text);
      if (/^Cast/.test(move.label)) effects(no, "cast");
      if (/call to/i.test(move.label)) effects(no, "enter");
      if (move.attack) { link = []; setTurn({ ...t, atk: t.atk + 1 }); hitOut = true; }
      offer(move.text, !!move.attack, move.hit);
      return later();
    }
    link = [];
    const next = (["start", "main", "attack", "final"] as Phase[])[["start", "main", "attack", "final"].indexOf(t.phase) + 1];
    if (next) {
      setTurn({ ...t, phase: next, atk: 0 }, `moved to the ${PHASE[next]}`);
      if (next === "attack") offer(`moved to the ${PHASE[next]}`);
    } else setTurn({ id: foe.id, phase: "start", n: t.n + 1, atk: 0 }, "ended their turn");
    later();
  }

  ch.on("broadcast", { event: "state" }, ({ payload }) => { const p = payload as PublicSide; if (p.id !== BOT_ID) foe = p; later(); })
    .on("broadcast", { event: "turn" }, ({ payload }) => { turn = { phase: "start", n: 1, atk: 0, ...(payload as Partial<Turn> & { id: string }) }; keep(); later(); })
    .on("broadcast", { event: "hello" }, () => { send("state", publicSide(side, BOT_ID, BOT_NAME)); if (turn) send("turn", turn); })
    .on("broadcast", { event: "leave" }, () => { foe = null; })
    .on("broadcast", { event: "chain" }, ({ payload }) => {
      const p = payload as Chain;
      if (!hitOut) waiting = false;
      if (!turn) return;
      // Attacked: answer with a counter that nullifies it when the hit matters, else take it.
      const ctx = { side, turn, foe, info, plan };
      const shield = p.hit ? defend(responses(everyAction(side, turn, BOT_ID, info, foe?.zones, p.hit), true), p.hit, ctx) : null;
      if (shield && p.hit) {
        const no = side.zones[shield.zone][shield.i].no;
        countered = p.hit; apply(shield.next, shield.text);
        // Its other simple effects (a card drawn, gauge, life) happen too; the nullify is done once the counter stands.
        const rest = (info(no).fx ?? []).filter((f) => f.on === "cast").map((f) => ({ ...f, nullify: undefined }));
        const r = applyFx(side, rest, info, plan.value, rnd);
        if (r) apply(r.next, `used ${info(no).name}: ${r.text}`);
        offer(shield.text); return;
      }
      if (p.hit) { const r = resolveHit(side, p.hit, info); apply(r.next, r.text); send("resolved", r.counterattack ? { counterattack: p.hit.from } : {}); }
      send("pass", {});
      later();
    })
    .on("broadcast", { event: "pass" }, () => {
      if (countered) { log(`nullified ${countered.name}'s attack`); countered = null; send("resolved", {}); }
      if (!hitOut) waiting = false;
      later();
    })
    .on("broadcast", { event: "resolved" }, ({ payload }) => {
      hitOut = false; waiting = false;
      const from = (payload as { counterattack?: Zone[] }).counterattack;
      if (from?.length) { const r = counterattacked(side, from, info); apply(r.next, r.text); }
      later();
    })
    .subscribe((status) => {
      if (status !== "SUBSCRIBED") return;
      void ch.track({ name: BOT_NAME });
      send("hello", {});
      apply(side, saved ? "is back at the table" : "is ready");
      if (turn) send("turn", turn);
    });
  return () => { stopped = true; clearTimeout(timer); void ch.unsubscribe(); };
}
