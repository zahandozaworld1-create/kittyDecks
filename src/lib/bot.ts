// The computer opponent: a player in a local room (localRoom.ts) that speaks the same messages as a person's table
// and only makes moves the rulebook allows (rules.ts). Card text is not read, so it plays simply.
import { draw, newSide, publicSide, standAll, type PublicSide, type Side, type Zone } from "./game.ts";
import { counterattacked, everyAction, lost, resolveHit, responses, usedOf, type Found, type Hit, type Info, type Phase, type Turn } from "./rules.ts";
import type { LocalChannel } from "./localRoom.ts";
import type { Deck } from "./deck.ts";

export const BOT_ID = "cpu";
export const BOT_NAME = "Computer";
const PHASE: Record<Phase, string> = { start: "Start phase", main: "Main phase", attack: "Attack phase", final: "Final phase" };
type Chain = { by: string; text: string; attack: boolean; hit?: Hit };

// Picks the computer's next move from everything the rules allow right now, or null to move on.
export function choose(all: Found[], turn: Turn, foe: PublicSide | null, handSize: number): Found | null {
  const ok = all.filter((a) => !a.why && !a.react);
  const find = (re: RegExp) => ok.find((a) => re.test(a.label));
  if (turn.phase === "start") return handSize > 4 ? find(/^Charge & draw$/) ?? null : null;
  if (turn.phase === "main") {
    // Fill empty areas, center first, never going over size 3; then an item if there is none.
    for (const lane of ["Center", "Left", "Right"]) {
      const a = ok.find((x) => x.zone === "hand" && new RegExp(`^(Buddy call|Call) to ${lane}$`).test(x.label) && !x.text.includes("went to the drop"));
      if (a) return ok.find((x) => x.zone === a.zone && x.i === a.i && x.label === `Buddy call to ${lane}`) ?? a;
    }
    return ok.find((a) => a.label === "Equip" && !a.text.includes("went to the drop")) ?? null;
  }
  if (turn.phase === "attack") {
    const stand = find(/^Stand \(/);
    if (stand) return stand;
    // The center guards the fighter; otherwise go for the fighter.
    return foe?.zones.center?.length ? find(/^Attack Center/) ?? null : find(/^Attack fighter$/) ?? null;
  }
  return null;
}

export function startBot(ch: LocalChannel, deck: Deck, info: (no: string) => Info, delay = 900) {
  let side: Side = newSide(deck, Math.random);
  let turn: Turn | null = null;
  let foe: PublicSide | null = null;
  let waiting = false, hitOut = false, stopped = false;
  let countered: Hit | null = null; // an attack on the computer it answered with a counter: nullify it once the counter stands
  let timer: ReturnType<typeof setTimeout> | undefined;

  const send = (event: string, payload: object) => void ch.send({ type: "broadcast", event, payload });
  const log = (text: string) => send("log", { text: `${BOT_NAME} ${text}` });
  const apply = (next: Side, text?: string) => { side = next; send("state", publicSide(side, BOT_ID, BOT_NAME)); if (text) log(text); };
  const setTurn = (t: Turn, text?: string) => { turn = t; send("turn", t); if (text) log(text); };
  const offer = (text: string, attack = false, hit?: Hit) => { send("chain", { by: BOT_NAME, text, attack, hit }); waiting = true; };
  const over = () => lost(publicSide(side, BOT_ID, BOT_NAME)) || (!!foe && lost(foe));
  const later = () => { clearTimeout(timer); if (!stopped) timer = setTimeout(step, delay); };

  function step() {
    if (stopped || waiting || !turn || turn.id !== BOT_ID || !foe || over()) return;
    const t: Turn = turn;
    if (t.phase === "start" && !usedOf(side, t.n).drew) {
      const st = standAll(side);
      apply({ ...(st.zones.deck.length ? draw(st) : st), used: { ...usedOf(st, t.n), drew: true } }, "stood their cards and drew");
      return later();
    }
    const move = choose(everyAction(side, t, BOT_ID, info, foe.zones), t, foe, side.zones.hand.length);
    if (move) {
      apply(move.next, move.text);
      if (move.attack) { setTurn({ ...t, atk: t.atk + 1 }); hitOut = true; }
      offer(move.text, !!move.attack, move.hit);
      return later();
    }
    const next = (["start", "main", "attack", "final"] as Phase[])[["start", "main", "attack", "final"].indexOf(t.phase) + 1];
    if (next) {
      setTurn({ ...t, phase: next, atk: 0 }, `moved to the ${PHASE[next]}`);
      if (next === "attack") offer(`moved to the ${PHASE[next]}`);
    } else setTurn({ id: foe.id, phase: "start", n: t.n + 1, atk: 0 }, "ended their turn");
    later();
  }

  ch.on("broadcast", { event: "state" }, ({ payload }) => { const p = payload as PublicSide; if (p.id !== BOT_ID) foe = p; later(); })
    .on("broadcast", { event: "turn" }, ({ payload }) => { turn = { phase: "start", n: 1, atk: 0, ...(payload as Partial<Turn> & { id: string }) }; later(); })
    .on("broadcast", { event: "hello" }, () => { send("state", publicSide(side, BOT_ID, BOT_NAME)); if (turn) send("turn", turn); })
    .on("broadcast", { event: "leave" }, () => { foe = null; })
    .on("broadcast", { event: "chain" }, ({ payload }) => {
      const p = payload as Chain;
      if (!hitOut) waiting = false;
      if (!turn) return;
      // Attacked in the face: answer with a "Shield" counter if one is in hand (they nullify the attack), else take it.
      const shield = p.hit?.target === "fighter" && responses(everyAction(side, turn, BOT_ID, info, foe?.zones, p.hit), true)
        .find((a) => a.zone === "hand" && /Shield/i.test(info(side.zones.hand[a.i].no).name));
      if (shield && p.hit) { countered = p.hit; apply(shield.next, shield.text); offer(shield.text); return; }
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
      apply(side, "is ready");
    });
  return () => { stopped = true; clearTimeout(timer); void ch.unsubscribe(); };
}
