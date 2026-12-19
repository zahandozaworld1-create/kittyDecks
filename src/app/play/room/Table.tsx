"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { Card } from "@/lib/packs";
import { checkDeck } from "@/lib/deck";
import { useDecks } from "@/lib/decks";
import { useCollection } from "@/lib/collection";
import { supabase } from "@/lib/supabase";
import { CardFrame } from "@/components/CardFrame";
import { LABEL, SLOTS, describe, draw, move, mulligan, newSide, publicSide, shuffleDeck, standAll, toggleRest, type Inst, type PublicSide, type Side, type Zone } from "@/lib/game";
import { useMe } from "../me";

const onHash = (l: () => void) => { addEventListener("hashchange", l); return () => removeEventListener("hashchange", l); };
const never = () => () => {};
const coin = () => Math.random() < 0.5;
const FIELD: Zone[] = [...SLOTS, "set"];
const DESTS: Zone[] = ["hand", ...SLOTS, "set", "gauge", "drop", "buddy"];
const btn = "rounded-md border border-zinc-700 px-2 py-1 text-xs hover:border-zinc-400 disabled:opacity-40";

type Pick = { zone: Zone; i: number };
type View = { who: "me" | "opp"; zone: Zone; id?: string } | null;

export function Table({ cards }: { cards: Card[] }) {
  const byNumber = useMemo(() => new Map(cards.map((c) => [c.number, c])), [cards]);
  const code = useSyncExternalStore(onHash, () => location.hash.slice(1), () => "");
  const me = useMe();
  const router = useRouter();
  const { decks } = useDecks();
  const { col } = useCollection();
  const key = `kittydecks.game.${code}`;
  const saved = useSyncExternalStore(never, () => (code ? sessionStorage.getItem(key) : null), () => null);

  const [side, setSide] = useState<Side | null>(null);
  const [tables, setTables] = useState<Record<string, PublicSide>>({}); // everyone else's table, by player id
  const [watching, setWatching] = useState(false);
  const [oppHere, setOppHere] = useState(false);
  const [turn, setTurn] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [pick, setPick] = useState<Pick | null>(null);
  const [view, setView] = useState<View>(null);
  const [chat, setChat] = useState("");
  const [copied, setCopied] = useState(false);
  const ch = useRef<RealtimeChannel | null>(null);
  const mine = useRef<{ side: Side | null; turn: string }>({ side: null, turn: "" });

  const addLog = (t: string) => setLog((l) => [...l.slice(-199), t]);
  const send = (event: string, payload: object) => void ch.current?.send({ type: "broadcast", event, payload });

  useEffect(() => {
    if (!supabase || !code || !me) return;
    const c = supabase.channel(`kd-room-${code}`, { config: { presence: { key: me.id }, broadcast: { self: false } } });
    const sendMine = () => {
      const s = mine.current.side;
      if (s) void c.send({ type: "broadcast", event: "state", payload: publicSide(s, me.id, me.name) });
      if (mine.current.turn) void c.send({ type: "broadcast", event: "turn", payload: { id: mine.current.turn } });
    };
    c.on("broadcast", { event: "state" }, ({ payload }) => { const t = payload as PublicSide; setTables((all) => ({ ...all, [t.id]: t })); })
      .on("broadcast", { event: "leave" }, ({ payload }) => setTables((all) => { const rest = { ...all }; delete rest[(payload as { id: string }).id]; return rest; }))
      .on("broadcast", { event: "log" }, ({ payload }) => addLog((payload as { text: string }).text))
      .on("broadcast", { event: "turn" }, ({ payload }) => { mine.current.turn = (payload as { id: string }).id; setTurn(mine.current.turn); })
      .on("presence", { event: "sync" }, () => setOppHere(Object.keys(c.presenceState()).some((k) => k !== me.id)))
      // Someone (re)joined and said hello: send them this player's table and the turn without waiting for the next move.
      .on("broadcast", { event: "hello" }, sendMine)
      .subscribe((status) => { if (status === "SUBSCRIBED") { void c.track({ name: me.name }); void c.send({ type: "broadcast", event: "hello", payload: {} }); sendMine(); } });
    ch.current = c;
    return () => { ch.current = null; void supabase!.removeChannel(c); };
  }, [code, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // shortcut: each player's own browser holds their cards and tells the other what it shows, so a player could cheat; fine for friendly play, move to a server before ranked play.
  const apply = (next: Side, text?: string) => {
    setSide(next);
    mine.current.side = next;
    try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* storage full */ }
    send("state", publicSide(next, me!.id, me!.name));
    if (text) { const t = `${me!.name} ${text}`; addLog(t); send("log", { text: t }); }
  };
  const setTurnTo = (id: string, text: string) => {
    mine.current.turn = id; setTurn(id); send("turn", { id });
    const t = `${me!.name} ${text}`; addLog(t); send("log", { text: t });
  };

  if (!supabase) return <p className="text-zinc-400">Online play isn&apos;t set up on this copy of the site.</p>;
  if (!code) return <p className="text-zinc-400">No room chosen. <Link href="/play" className="text-amber-300 hover:underline">Back to Play</Link>.</p>;
  if (!me) return null;

  const nameOf = (no: string) => byNumber.get(no)?.name ?? no;
  const others = Object.values(tables).filter((t) => t.id !== me.id).sort((a, b) => a.id.localeCompare(b.id));
  const opp = side ? others[0] ?? null : null;
  const who = (id: string) => (id === me.id ? me.name : tables[id]?.name ?? "A player");
  const cardOf = (c: Inst) => byNumber.get(c.no) ?? { set: "", number: c.no, name: c.no, type: "", world: "", rarity: "", wiki: "#" };
  const link = typeof location === "undefined" ? "" : location.href;

  // Spectators see every player's table, read-only, with the log and chat.
  if (!side && watching) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">Watching room {code}</span>
          <span className="font-semibold text-amber-300">{turn ? `${who(turn)}'s turn` : "Not started yet"}</span>
          <button className={`${btn} ml-auto`} onClick={() => setWatching(false)}>Stop watching</button>
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-3">
            {others.length === 0 && <p className="text-sm text-zinc-500">No one has picked a deck yet.</p>}
            {others.map((t) => <Board key={t.id} p={t} cardOf={cardOf} onZone={(z) => setView({ who: "opp", zone: z, id: t.id })} />)}
          </div>
          <aside className="space-y-2">
            {view && <Viewer view={view} side={null} opp={tables[view.id ?? ""] ?? null} cardOf={cardOf} close={() => setView(null)} choose={() => {}} />}
            <LogChat log={log} me={me.name} chat={chat} setChat={setChat} say={(line) => { addLog(line); send("log", { text: line }); }} />
          </aside>
        </div>
      </div>
    );
  }

  // Before the game: pick a deck (or resume after a reload).
  if (!side) {
    const full = others.length >= 2;
    const usable = decks.filter((d) => d.flag && d.buddy && Object.keys(d.cards).length);
    return (
      <div className="max-w-2xl space-y-4">
        <h1 className="text-2xl font-bold">Game room {code}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-zinc-400">Invite a friend with this link:</span>
          <button className={btn} onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true)).catch(() => {})}>{copied ? "Copied" : "Copy link"}</button>
          <span role="status" className={oppHere ? "text-emerald-300" : "text-zinc-500"}>{oppHere ? `${others[0]?.name ?? "Your opponent"} is here` : "Waiting for an opponent…"}</span>
          {!oppHere && <Link href="/play" className="text-amber-300 hover:underline">Opponent not arriving? Back to Quick match</Link>}
        </div>
        {saved && <button className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black" onClick={() => apply(JSON.parse(saved) as Side, "is back at the table")}>Resume your game</button>}
        {full && <p className="text-sm text-zinc-300">{others.map((t) => t.name).join(" and ")} are already playing here.</p>}
        <button className={btn} onClick={() => setWatching(true)}>Watch this room</button>
        {!full && <h2 className="font-semibold">Or choose a deck to play</h2>}
        {usable.length === 0 && <p className="text-sm text-zinc-400">You need a deck with a flag and a buddy. <Link href="/decks/build" className="text-amber-300 hover:underline">Build one</Link>.</p>}
        <ul className="grid gap-2 sm:grid-cols-2" hidden={full}>
          {usable.map((d) => {
            const bad = checkDeck(d, byNumber, col).filter((c) => !c.ok);
            return (
              <li key={d.id}>
                <button className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-left hover:border-amber-400"
                  onClick={() => apply(newSide(d, Math.random), "is ready")}>
                  <div className="font-medium">{d.name}</div>
                  <div className={`text-xs ${bad.length ? "text-amber-300" : "text-emerald-400"}`}>{bad.length ? bad.map((c) => c.text).join(" · ") : "Passes every deck rule"}</div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const doMove = (p: Pick, to: Zone, where: "top" | "bottom" = "top") => {
    const c = side.zones[p.zone][p.i];
    apply(move(side, p.zone, p.i, to, where), describe(nameOf(c.no), p.zone, to) + (where === "bottom" && SLOTS.includes(to as never) ? " (soul)" : ""));
    setPick(null);
  };
  const picked = pick && side.zones[pick.zone][pick.i];
  const mePub = publicSide(side, me.id, me.name);
  const myTurn = turn === me.id;
  const z = side.zones;
  // Mulligan is allowed once, before the player has done anything with their opening cards.
  const fresh = !side.mulled && z.hand.length === 6 && z.gauge.length === 2 && !z.drop.length && FIELD.every((f) => !z[f].length);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Room {code}</span>
        <span className={oppHere ? "text-emerald-300" : "text-zinc-500"}>{oppHere ? `${opp?.name ?? others[0]?.name ?? "Opponent"} connected` : "Opponent not connected"}</span>
        <span className="font-semibold text-amber-300">{turn ? (myTurn ? "Your turn" : `${who(turn)}'s turn`) : "No one has started"}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          {!turn && opp && <button className={btn} onClick={() => { const first = coin() ? me.id : opp.id; setTurnTo(first, `rolled: ${first === me.id ? me.name : opp.name} goes first`); }}>Roll for first turn</button>}
          {myTurn && opp && <button className={btn} onClick={() => setTurnTo(opp.id, "ended their turn")}>End turn</button>}
          <button className={btn} onClick={() => navigator.clipboard?.writeText(link).catch(() => {})}>Copy room link</button>
          <button className={btn} onClick={() => { if (confirm("Leave this game? Your table here is cleared.")) { sessionStorage.removeItem(key); send("log", { text: `${me.name} left the table` }); send("leave", { id: me.id }); router.push("/play"); } }}>Leave</button>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-3">
          {opp ? <Board p={opp} cardOf={cardOf} onZone={(z) => setView({ who: "opp", zone: z })} />
            : <p className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-500">The opponent&apos;s table shows here once they pick a deck.</p>}
          <Board p={mePub} mine cardOf={cardOf} onCard={(zone, i) => setPick({ zone, i })} onZone={(z) => setView({ who: "me", zone: z })}
            extra={<>
              <button className={btn} onClick={() => apply({ ...side, life: side.life - 1 }, `life → ${side.life - 1}`)} aria-label="Lose 1 life">−</button>
              <button className={btn} onClick={() => apply({ ...side, life: side.life + 1 }, `life → ${side.life + 1}`)} aria-label="Gain 1 life">+</button>
            </>} />

          <div className="flex flex-wrap gap-2">
            {fresh && <button className={`${btn} border-amber-400 text-amber-300`} onClick={() => { if (confirm("Mulligan? Your hand and gauge go back, the deck is shuffled, and you get a new 6 cards and 2 gauge. Once per game.")) apply(mulligan(side, Math.random), "took a mulligan"); }}>Mulligan</button>}
            {myTurn && <button className={`${btn} border-emerald-600 text-emerald-300`} disabled={!z.deck.length} onClick={() => apply(draw(standAll(side)), "started their turn: stood their cards and drew")}>Start phase</button>}
            <button className={btn} onClick={() => apply(standAll(side), "stood their cards")}>Stand all</button>
            <button className={btn} disabled={!side.zones.deck.length} onClick={() => apply(draw(side), "drew a card")}>Draw</button>
            <button className={btn} disabled={!side.zones.deck.length} onClick={() => apply(move(side, "deck", 0, "gauge"), "put the top card of their deck into the gauge")}>Deck top → gauge</button>
            <button className={btn} disabled={!side.zones.deck.length} onClick={() => apply(move(side, "deck", 0, "drop"), describe(nameOf(side.zones.deck[0].no), "deck", "drop"))}>Deck top → drop</button>
            <button className={btn} disabled={!side.zones.gauge.length} onClick={() => apply(move(side, "gauge", 0, "drop"), "paid 1 gauge")}>Pay 1 gauge</button>
            <button className={btn} onClick={() => apply(shuffleDeck(side, Math.random), "shuffled their deck")}>Shuffle deck</button>
            <button className={btn} onClick={() => { setView({ who: "me", zone: "deck" }); addLog("You are looking at your deck"); send("log", { text: `${me.name} is looking at their deck` }); }}>Search deck</button>
            <button className={btn} onClick={() => setView({ who: "me", zone: "gauge" })}>Look at gauge</button>
          </div>

          <section aria-label="Your hand">
            <h2 className="mb-1 text-sm font-semibold text-zinc-300">Your hand ({side.zones.hand.length})</h2>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {side.zones.hand.map((c, i) => <CardFrame key={c.id} card={cardOf(c)} onClick={() => setPick({ zone: "hand", i })} label={`${cardOf(c).name}: choose where to move it`} />)}
            </div>
          </section>
        </div>

        <aside className="space-y-2">
          {picked && pick && (
            <div className="fixed inset-x-2 bottom-2 z-20 space-y-2 rounded-lg border border-amber-400/60 bg-zinc-900 p-3 shadow-2xl lg:static lg:shadow-none" role="dialog" aria-label={`Move ${nameOf(picked.no)}`}>
              <div className="text-sm font-semibold">{nameOf(picked.no)} <span className="font-normal text-zinc-400">in {LABEL[pick.zone]}</span></div>
              <div className="flex flex-wrap gap-1">
                {DESTS.filter((z) => z !== pick.zone).map((z) => <button key={z} className={btn} onClick={() => doMove(pick, z)}>{LABEL[z]}</button>)}
                {SLOTS.filter((z) => z !== pick.zone && side.zones[z].length).map((z) => <button key={`s-${z}`} className={btn} onClick={() => doMove(pick, z, "bottom")}>Soul of {LABEL[z]}</button>)}
                <button className={btn} onClick={() => doMove(pick, "deck")}>Deck top</button>
                <button className={btn} onClick={() => doMove(pick, "deck", "bottom")}>Deck bottom</button>
                {FIELD.includes(pick.zone) && <button className={btn} onClick={() => { apply(toggleRest(side, pick.zone, pick.i), `${picked.rest ? "stood" : "rested"} ${nameOf(picked.no)}`); setPick(null); }}>{picked.rest ? "Stand" : "Rest"}</button>}
                <a className={btn} href={cardOf(picked).wiki} target="_blank" rel="noreferrer">Card info</a>
                <button className={btn} onClick={() => setPick(null)}>Cancel</button>
              </div>
            </div>
          )}

          {view && <Viewer view={view} side={side} opp={opp} cardOf={cardOf} close={() => setView(null)} choose={(zone, i) => { setPick({ zone, i }); setView(null); }} />}

          <LogChat log={log} me={me.name} chat={chat} setChat={setChat} say={(line) => { addLog(line); send("log", { text: line }); }} />
        </aside>
      </div>
    </div>
  );
}

function Board({ p, mine, cardOf, onCard, onZone, extra }: {
  p: PublicSide; mine?: boolean; cardOf: (c: Inst) => Card; onCard?: (z: Zone, i: number) => void; onZone: (z: Zone) => void; extra?: React.ReactNode;
}) {
  const pile = (z: Zone) => {
    const list = p.zones[z] ?? [];
    const top = list[0];
    return (
      <div key={z} className="space-y-0.5">
        <div className="truncate text-[10px] uppercase text-zinc-500">{LABEL[z]}</div>
        {top ? (
          <div className={`transition ${top.rest ? "rotate-90 scale-75" : ""}`}>
            <CardFrame card={cardOf(top)} onClick={onCard ? () => onCard(z, 0) : undefined} label={`${cardOf(top).name}${top.rest ? " (rested)" : ""}`} />
          </div>
        ) : <div className="aspect-[5/7] rounded-xl border border-dashed border-zinc-800" />}
        {list.length > 1 && <button className="text-[10px] text-amber-300 hover:underline" onClick={() => onZone(z)}>{z === "set" ? `${list.length} cards` : `+${list.length - 1} soul`}</button>}
      </div>
    );
  };
  const counter = (label: string, n: number, z?: Zone) => z
    ? <button className="rounded border border-zinc-700 px-2 py-0.5 hover:border-zinc-400" onClick={() => onZone(z)}>{label} {n}</button>
    : <span className="rounded border border-zinc-800 px-2 py-0.5">{label} {n}</span>;

  return (
    <section aria-label={mine ? "Your table" : `${p.name}'s table`} className={`space-y-2 rounded-lg border p-2 ${mine ? "border-zinc-700" : "border-zinc-800 bg-zinc-950"}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-white">{mine ? "You" : p.name}</span>
        <span className="rounded bg-rose-500/20 px-2 py-0.5 font-bold text-rose-300">Life {p.life}</span>
        {extra}
        {counter("Hand", p.hand)}
        {counter("Deck", p.deck, mine ? "deck" : undefined)}
        {counter("Gauge", p.gauge, mine ? "gauge" : undefined)}
        {counter("Drop", p.zones.drop?.length ?? 0, "drop")}
      </div>
      <div className="grid grid-cols-4 gap-1 sm:grid-cols-7">
        {(["flag", "buddy", ...SLOTS, "set"] as Zone[]).map(pile)}
      </div>
    </section>
  );
}

function LogChat({ log, me, chat, setChat, say }: { log: string[]; me: string; chat: string; setChat: (s: string) => void; say: (line: string) => void }) {
  return (
    <section aria-label="Game log" className="rounded-lg border border-zinc-800 bg-zinc-900 p-2">
      <h2 className="mb-1 text-sm font-semibold text-zinc-300">Log and chat</h2>
      <ol className="flex max-h-72 flex-col-reverse overflow-y-auto text-xs text-zinc-300" aria-live="polite">
        {[...log].reverse().map((t, i) => <li key={log.length - i}>{t}</li>)}
      </ol>
      <form className="mt-2 flex gap-1" onSubmit={(e) => { e.preventDefault(); const t = chat.trim().slice(0, 300); if (!t) return; say(`${me}: ${t}`); setChat(""); }}>
        <input aria-label="Chat message" value={chat} onChange={(e) => setChat(e.target.value)} placeholder="Say something" className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs" />
        <button className={btn}>Send</button>
      </form>
    </section>
  );
}

function Viewer({ view, side, opp, cardOf, close, choose }: {
  view: NonNullable<View>; side: Side | null; opp: PublicSide | null; cardOf: (c: Inst) => Card; close: () => void; choose: (z: Zone, i: number) => void;
}) {
  const list = view.who === "me" ? side?.zones[view.zone] ?? [] : opp?.zones[view.zone] ?? [];
  return (
    <div className="space-y-2 rounded-lg border border-zinc-700 bg-zinc-900 p-3" role="dialog" aria-label={`${view.who === "me" ? "Your" : `${opp?.name}'s`} ${LABEL[view.zone]}`}>
      <div className="flex items-center text-sm font-semibold">
        {view.who === "me" ? "Your" : `${opp?.name}'s`} {LABEL[view.zone]} ({list.length})
        <button className={`${btn} ml-auto`} onClick={close}>Close</button>
      </div>
      {view.who === "me" && <p className="text-xs text-zinc-500">Pick a card to move it.{view.zone === "deck" ? " Top of the deck first." : ""}</p>}
      <div className="grid max-h-96 grid-cols-3 gap-1 overflow-y-auto">
        {list.map((c, i) => <CardFrame key={c.id} card={cardOf(c)} onClick={view.who === "me" ? () => choose(view.zone, i) : undefined} />)}
      </div>
    </div>
  );
}
