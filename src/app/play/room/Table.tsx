"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { Card } from "@/lib/packs";
import { checkDeck } from "@/lib/deck";
import { useDecks } from "@/lib/decks";
import { supabase } from "@/lib/supabase";
import { CardFrame } from "@/components/CardFrame";
import { CardText } from "@/components/CardText";
import { withArt } from "@/lib/printings";
import { LABEL, SLOTS, describe, draw, move, mulligan, newSide, publicSide, shuffleDeck, standAll, toggleRest, type Inst, type PublicSide, type Side, type Zone } from "@/lib/game";
import { PHASES, actionsFor, canPlay, counterattacked, everyAction, fieldSize, lost, resolveHit, responses, usedOf, type Action, type Hit, type Info, type Phase, type Turn } from "@/lib/rules";
import meta from "@/data/meta.json";
import starters from "@/data/starters.json";
import { localChannel } from "@/lib/localRoom";
import { startBot, type BotSave } from "@/lib/bot";
import { loadHabits, recorder } from "@/lib/habits";
import { fromRow, type Row } from "@/lib/decks";
import type { Deck } from "@/lib/deck";
import { useMe } from "../me";
import { useRating } from "../Leaderboard";
import type { Move } from "@/lib/match";

const onHash = (l: () => void) => { addEventListener("hashchange", l); return () => removeEventListener("hashchange", l); };
const never = () => () => {};
const coin = () => Math.random() < 0.5;
const FIELD: Zone[] = [...SLOTS, "set"];
const DESTS: Zone[] = ["hand", ...SLOTS, "set", "gauge", "drop", "buddy"];
const META = meta as Record<string, Omit<Info, "name" | "type">>;
const PHASE: Record<Phase, string> = { start: "Start phase", main: "Main phase", attack: "Attack phase", final: "Final phase" };
// Older clients sent only { id }.
const asTurn = (t: Partial<Turn> & { id: string }): Turn => ({ phase: "start", n: 1, atk: 0, ...t });
const btn = "rounded-md border border-zinc-700 px-2 py-1 text-xs hover:border-zinc-400 disabled:opacity-40";

type Pick = { zone: Zone; i: number };
// Something the opponent just did that this player may answer.
type Chain = { by: string; text: string; attack: boolean; hit?: Hit };
type View = { who: "me" | "opp"; zone: Zone; id?: string } | null;
// The computer's deck and game, kept per practice room so a reload doesn't deal it a new deck.
type BotStored = { deck: Deck; save?: BotSave };
const starterDeck = (s: (typeof starters)[number]): Deck => ({ id: `starter-${s.id}`, name: s.name, flag: s.flag, buddy: s.buddy, cards: s.cards as unknown as Record<string, number>, updated: 0 });
const readBot = (key: string): BotStored | null => { try { return JSON.parse(sessionStorage.getItem(key) ?? "null"); } catch { return null; } };

export function Table({ cards }: { cards: Card[] }) {
  const byNumber = useMemo(() => new Map(cards.map((c) => [c.number, c])), [cards]);
  const infoOf = useMemo(() => (no: string): Info => { const c = byNumber.get(no); return { name: c?.name ?? no, type: c?.type ?? "", ...META[c?.name ?? ""] }; }, [byNumber]);
  const code = useSyncExternalStore(onHash, () => location.hash.slice(1), () => "");
  const cpu = code.startsWith("cpu-");
  // An "r-" room is a ranked game run by the server: every move goes to /api/match, which checks it and holds the cards.
  const ranked = code.startsWith("r-");
  const me = useMe();
  const router = useRouter();
  const { decks } = useDecks();
  const key = `kittydecks.game.${code}`;
  const saved = useSyncExternalStore(never, () => (code ? sessionStorage.getItem(key) : null), () => null);
  const botKey = `kittydecks.cpu.${code}`;
  const botStored = useSyncExternalStore(never, () => (cpu ? sessionStorage.getItem(botKey) : null), () => null);
  const [botDeck, setBotDeck] = useState<Deck | null>(null); // the player's pick for the computer, before the game starts
  const [publicDecks, setPublicDecks] = useState<Deck[]>([]);
  const rec = useRef<ReturnType<typeof recorder> | null>(null); // this player's moves, for the computer to learn from

  const [side, setSide] = useState<Side | null>(null);
  const [tables, setTables] = useState<Record<string, PublicSide>>({}); // everyone else's table, by player id
  const [watching, setWatching] = useState(false);
  const [oppHere, setOppHere] = useState(false);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [pick, setPick] = useState<Pick | null>(null);
  const [linked, setLink] = useState<Zone[]>([]); // cards picked for a link attack
  const [freeMove, setFreeMove] = useState(false);
  const [waiting, setWaiting] = useState(false); // this player acted and the opponent may still answer
  const [prompt, setPrompt] = useState<Chain | null>(null); // the opponent acted and this player can answer
  const [auto, setAuto] = useState(true);
  const [view, setView] = useState<View>(null);
  const [incoming, setIncoming] = useState<Hit | null>(null); // an attack on this player, applied here once they've answered
  const [chat, setChat] = useState("");
  const [copied, setCopied] = useState(false);
  const [winner, setWinner] = useState<string | null>(null); // ranked: the server's verdict
  const ch = useRef<RealtimeChannel | null>(null);
  const mine = useRef<{ side: Side | null; turn: Turn | null }>({ side: null, turn: null });
  const busy = useRef(false); // ranked: a move is on its way to the server
  const hitOut = useRef(false); // this player's attack is out: keep waiting until the defender has resolved it, counters or not
  const queue = useRef<Promise<void>>(Promise.resolve()); // ranked: moves go to the server one at a time, in order
  const seen = useRef(-1); // ranked: the newest server view shown, so a slow older reply can't undo a newer one

  const addLog = (t: string) => setLog((l) => [...l.slice(-199), t]);
  const send = (event: string, payload: object) => void ch.current?.send({ type: "broadcast", event, payload });

  // Ranked: the server's view of the game replaces this browser's.
  type MatchView = { seq: number; me: Side | null; others: PublicSide[]; turn: Turn | null; pending: { hit: Hit; by: string } | null; winner: string | null; log: string[] };
  const show = (v: MatchView) => {
    if (v.seq < seen.current) return;
    seen.current = v.seq;
    setSide(v.me); mine.current.side = v.me;
    setTables(Object.fromEntries(v.others.map((o) => [o.id, o])));
    setTurn(v.turn); mine.current.turn = v.turn;
    setLog(v.log); setWinner(v.winner);
    if (v.pending && v.pending.by !== me?.id) setIncoming((cur) => cur ?? v.pending!.hit); // back after a reload mid-attack
    if (!v.pending) { setIncoming(null); hitOut.current = false; }
  };
  const server = async (method: "GET" | "POST", body?: object) => {
    const token = (await supabase!.auth.getSession()).data.session?.access_token;
    if (method === "POST") busy.current = true;
    const r = await fetch(method === "GET" ? `/api/match?id=${code}` : "/api/match", { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    const json = await r.json().catch(() => ({}));
    if (method === "POST") busy.current = false;
    if (!r.ok) { addLog(`⚠ ${json.error ?? `The server refused that (${r.status})`}`); return; }
    show(json as MatchView);
  };
  const play = (mv: Move) => { queue.current = queue.current.then(() => server("POST", { id: code, move: mv })).catch(() => { busy.current = false; addLog("⚠ Lost the connection to the server"); }); };

  // Casual and practice games: each browser holds its own cards and tells the other what it shows (a player could cheat).
  // Ranked games pass the move (mv) to the server instead.
  const apply = (next: Side, text?: string, mv?: Move) => {
    if (ranked) { if (mv) play(mv); return; }
    setSide(next);
    mine.current.side = next;
    try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* storage full */ }
    send("state", publicSide(next, me!.id, me!.name));
    if (text) { const t = `${me!.name} ${text}`; addLog(t); send("log", { text: t }); }
  };
  // The opponent's attack lands on this player's side.
  const land = (h: Hit) => {
    const s = mine.current.side; setIncoming(null);
    if (ranked) { play({ t: "resolve" }); send("resolved", {}); return; }
    const r = s && resolveHit(s, h, infoOf);
    if (r) apply(r.next, r.text);
    send("resolved", r?.counterattack ? { counterattack: h.from } : {});
  };
  useEffect(() => {
    if (!code || !me || (!supabase && !cpu)) return;
    // A "cpu-" room is played in this browser against the computer; any other room is shared through Supabase.
    const c = cpu ? localChannel(code, me.id) as unknown as RealtimeChannel
      : supabase!.channel(`kd-room-${code}`, { config: { presence: { key: me.id }, broadcast: { self: false } } });
    let stopBot: (() => void) | null = null;
    if (cpu) {
      let st = readBot(botKey);
      // A new pick replaces the computer's deck only before the game has started.
      if (!st || (botDeck && st.deck.id !== botDeck.id && !st.save?.turn)) st = { deck: botDeck ?? starterDeck(starters[Math.floor(Math.random() * starters.length)]) };
      const deck = st.deck;
      const write = (x: BotStored) => { try { sessionStorage.setItem(botKey, JSON.stringify(x)); } catch { /* storage full */ } };
      write(st);
      const names = [...new Set([deck.flag, deck.buddy, ...Object.keys(deck.cards)].flatMap((no) => (no ? [infoOf(no).name] : [])))];
      stopBot = startBot(localChannel(code, "cpu"), deck, infoOf, { saved: st.save, save: (save) => write({ deck, save }), habits: loadHabits(supabase, newSide(deck, Math.random), names) });
    }
    const sendMine = () => {
      const s = mine.current.side;
      if (s) void c.send({ type: "broadcast", event: "state", payload: publicSide(s, me.id, me.name) });
      if (mine.current.turn) void c.send({ type: "broadcast", event: "turn", payload: mine.current.turn });
    };
    if (ranked) c.on("broadcast", { event: "sync" }, () => void server("GET"));
    c.on("broadcast", { event: "state" }, ({ payload }) => { if (ranked) return; const t = payload as PublicSide; setTables((all) => ({ ...all, [t.id]: t })); })
      .on("broadcast", { event: "leave" }, ({ payload }) => setTables((all) => { const rest = { ...all }; delete rest[(payload as { id: string }).id]; return rest; }))
      .on("broadcast", { event: "log" }, ({ payload }) => { if (!ranked) addLog((payload as { text: string }).text); })
      .on("broadcast", { event: "turn" }, ({ payload }) => { if (ranked) return; mine.current.turn = asTurn(payload as Turn); setTurn(mine.current.turn); })
      .on("presence", { event: "sync" }, () => setOppHere(Object.keys(c.presenceState()).some((k) => k !== me.id)))
      // Someone (re)joined and said hello: send them this player's table and the turn without waiting for the next move.
      .on("broadcast", { event: "hello" }, () => { if (!ranked) sendMine(); })
      // The opponent acted: offer the answers this player has, or pass at once when there are none.
      .on("broadcast", { event: "chain" }, ({ payload }) => {
        if (!hitOut.current) setWaiting(false);
        const s = mine.current.side, t = mine.current.turn, p = payload as Chain;
        if (!s || !t) return;
        if (p.hit) setIncoming(p.hit);
        if (responses(everyAction(s, t, me.id, infoOf, undefined, p.hit), p.attack).length) setPrompt(p);
        else { if (p.hit) land(p.hit); void c.send({ type: "broadcast", event: "pass", payload: {} }); }
      })
      .on("broadcast", { event: "pass" }, () => { if (!hitOut.current) setWaiting(false); })
      .on("broadcast", { event: "resolved" }, ({ payload }) => {
        hitOut.current = false; setWaiting(false);
        // The attacked monster's [Counterattack] destroys every card that attacked it.
        const from = (payload as { counterattack?: Zone[] }).counterattack, s = mine.current.side;
        if (from?.length && s) { const r = counterattacked(s, from, infoOf); apply(r.next, r.text); }
      })
      .subscribe((status) => { if (status === "SUBSCRIBED") { void c.track({ name: me.name }); void c.send({ type: "broadcast", event: "hello", payload: {} }); if (ranked) void server("GET"); else sendMine(); } });
    ch.current = c;
    return () => { ch.current = null; stopBot?.(); if (cpu) void c.unsubscribe(); else void supabase!.removeChannel(c); };
  }, [code, me?.id, botDeck?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Practice: the computer can also play a deck someone shared.
  useEffect(() => {
    if (!cpu || !supabase) return;
    void supabase.from("decks").select("*").eq("public", true).order("updated_at", { ascending: false }).limit(30)
      .then(({ data }) => setPublicDecks(((data ?? []) as Row[]).map(fromRow).filter((d) => d.flag && d.buddy)));
  }, [cpu]);
  // Send this player's moves off when they leave the page.
  useEffect(() => { const f = () => rec.current?.flush(); addEventListener("pagehide", f); return () => { removeEventListener("pagehide", f); f(); }; }, []);

  const setTurnTo = (t: Turn, text?: string, mv?: Move) => {
    if (ranked) { if (mv) play(mv); return; }
    mine.current.turn = t; setTurn(t); send("turn", t);
    if (text) { const line = `${me!.name} ${text}`; addLog(line); send("log", { text: line }); }
  };
  // Tells the opponent what happened so they get a chance to answer; play waits until they answer or pass.
  // Ranked: only once the server has the move, so the opponent's answer can't reach it first.
  const offer = (text: string, attack = false, hit?: Hit) => {
    if (!oppHere) return;
    setWaiting(true);
    void queue.current.then(() => send("chain", { by: me!.name, text, attack, hit }));
  };
  const goPhase = (t: Turn, phase: Phase) => { setTurnTo({ ...t, phase, atk: 0 }, `moved to the ${PHASE[phase]}`, { t: "phase", to: phase }); if (phase === "attack") offer(`moved to the ${PHASE[phase]}`); };
  const endTurn = (t: Turn, oppId: string) => { rec.current?.flush(); setTurnTo({ id: oppId, phase: "start", n: t.n + 1, atk: 0 }, "ended their turn", { t: "end" }); };
  const standDraw = (s: Side, t: Turn) => { const st = standAll(s); apply({ ...(st.zones.deck.length ? draw(st) : st), used: { ...usedOf(st, t.n), drew: true } }, "stood their cards and drew", { t: "standDraw" }); };

  // An answer the opponent never gives (closed tab, old page) must not freeze the game.
  // An attack can go through several counters, so allow a minute.
  useEffect(() => { if (!waiting) return; const t = setTimeout(() => { hitOut.current = false; setWaiting(false); }, 60000); return () => clearTimeout(t); }, [waiting]);
  // Auto phases: stand & draw at the start, and move on once the turn player has nothing left to play in this phase.
  const oppId = Object.keys(tables).find((id) => id !== me?.id);
  useEffect(() => {
    // Not while a card's menu is open: the player is about to do something in this phase.
    if (!auto || !side || !turn || !me || turn.id !== me.id || waiting || prompt || pick || !oppId) return;
    if (lost(publicSide(side, me.id, me.name)) || (tables[oppId] && lost(tables[oppId]))) return; // game over
    const all = everyAction(side, turn, me.id, infoOf, tables[oppId]?.zones);
    const next = PHASES[PHASES.indexOf(turn.phase) + 1];
    const go = turn.phase === "start" && !usedOf(side, turn.n).drew ? () => standDraw(side, turn)
      : canPlay(all) ? null : next ? () => goPhase(turn, next) : () => endTurn(turn, oppId);
    if (!go) return;
    const t = setTimeout(() => { if (!busy.current) go(); }, 1200);
    return () => clearTimeout(t);
  }, [auto, side, turn, waiting, prompt, pick, oppId]); // eslint-disable-line react-hooks/exhaustive-deps

  const rating = useRating(ranked && winner && me && !me.id.startsWith("g-") ? me.id : null); // read once the server has counted the result
  if (!supabase && !cpu) return <p className="text-zinc-400">Online play isn&apos;t set up on this copy of the site.</p>;
  if (!code) return <p className="text-zinc-400">No room chosen. <Link href="/play" className="text-amber-300 hover:underline">Back to Play</Link>.</p>;
  if (!me) return null;
  if (ranked && me.id.startsWith("g-")) return <p className="text-zinc-400"><Link href="/login" className="text-amber-300 hover:underline">Sign in</Link> to play ranked games.</p>;

  const nameOf = (no: string) => byNumber.get(no)?.name ?? no;
  const others = Object.values(tables).filter((t) => t.id !== me.id).sort((a, b) => a.id.localeCompare(b.id));
  const opp = side ? others[0] ?? null : null;
  const who = (id: string) => (id === me.id ? me.name : tables[id]?.name ?? "A player");
  // A card as shown, with the art its owner chose for it in their deck.
  const cardOf = (c: Inst, art = side?.art) => withArt(byNumber.get(c.no) ?? { set: "", number: c.no, name: c.no, type: "", world: "", rarity: "", wiki: "#" }, art);
  const link = typeof location === "undefined" ? "" : location.href;

  // Spectators see every player's table, read-only, with the log and chat.
  if (!side && watching) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">Watching room {code}</span>
          <span className="font-semibold text-amber-300">{turn ? `${who(turn.id)}'s turn · ${PHASE[turn.phase]}` : "Not started yet"}</span>
          <button className={`${btn} ml-auto`} onClick={() => setWatching(false)}>Stop watching</button>
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-3">
            {others.length === 0 && <p className="text-sm text-zinc-500">No one has picked a deck yet.</p>}
            {others.map((t) => <Board key={t.id} p={t} cardOf={cardOf} onZone={(z) => setView({ who: "opp", zone: z, id: t.id })} />)}
          </div>
          <aside className="space-y-2">
            {view && <Viewer view={view} side={null} opp={tables[view.id ?? ""] ?? null} cardOf={cardOf} close={() => setView(null)} choose={() => {}} />}
            <LogChat log={log} me={me.name} chat={chat} setChat={setChat} say={(line) => { if (ranked) { play({ t: "say", text: line.slice(me.name.length + 2) }); return; } addLog(line); send("log", { text: line }); }} />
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
        <h1 className="text-2xl font-bold">{cpu ? "Practice against the computer" : ranked ? "Ranked game" : `Game room ${code}`}</h1>
        {ranked && <p className="text-sm text-zinc-400">The server deals the cards and checks every move. Your deck must pass every deck rule. Card-effect moves are allowed and marked in the log for both players.</p>}
        {ranked && log.at(-1)?.startsWith("⚠") && <p role="alert" className="text-sm text-rose-400">{log.at(-1)!.slice(2)}</p>}
        {cpu && (() => {
          const current = botDeck ?? (botStored ? (JSON.parse(botStored) as BotStored).deck : null);
          const choices = [...starters.map(starterDeck), ...usable, ...publicDecks];
          return (
            <div className="space-y-2 text-sm">
              <p className="text-zinc-400">
                The computer plays by the same rules. It builds the board players build with its deck, digs with its draw and search spells,
                and keeps a counter ready. It learns from every game people play with that deck.
              </p>
              <label className="flex flex-wrap items-center gap-2">
                <span className="text-zinc-300">The computer&apos;s deck</span>
                <select className="min-w-0 max-w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1" value={current?.id ?? ""}
                  onChange={(e) => { const d = choices.find((x) => x.id === e.target.value); if (d) setBotDeck(d); }}>
                  {current && !choices.some((x) => x.id === current.id) && <option value={current.id}>{current.name}</option>}
                  <optgroup label="Starter decks">{starters.map(starterDeck).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</optgroup>
                  {usable.length > 0 && <optgroup label="Your decks">{usable.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</optgroup>}
                  {publicDecks.length > 0 && <optgroup label="Public decks">{publicDecks.map((d) => <option key={`p-${d.id}`} value={d.id}>{d.name}</option>)}</optgroup>}
                </select>
              </label>
            </div>
          );
        })()}
        <div className="flex flex-wrap items-center gap-2 text-sm" hidden={cpu}>
          <span className="text-zinc-400">Invite a friend with this link:</span>
          <button className={btn} onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true)).catch(() => {})}>{copied ? "Copied" : "Copy link"}</button>
          <span role="status" className={oppHere ? "text-emerald-300" : "text-zinc-500"}>{oppHere ? `${others[0]?.name ?? "Your opponent"} is here` : "Waiting for an opponent…"}</span>
          {!oppHere && <Link href="/play" className="text-amber-300 hover:underline">Opponent not arriving? Back to Quick match</Link>}
        </div>
        {saved && !ranked && <button className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black" onClick={() => apply(JSON.parse(saved) as Side, "is back at the table")}>Resume your game</button>}
        {full && <p className="text-sm text-zinc-300">{others.map((t) => t.name).join(" and ")} are already playing here.</p>}
        <button className={btn} onClick={() => setWatching(true)}>Watch this room</button>
        {!full && <h2 className="font-semibold">Or choose a deck to play</h2>}
        {usable.length === 0 && <p className="text-sm text-zinc-400">You need a deck with a flag and a buddy. <Link href="/decks/build" className="text-amber-300 hover:underline">Build one</Link>.</p>}
        <ul className="grid gap-2 sm:grid-cols-2" hidden={full}>
          {usable.map((d) => {
            const bad = checkDeck(d, byNumber).filter((c) => !c.ok);
            return (
              <li key={d.id}>
                <button className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-left hover:border-amber-400"
                  onClick={() => apply(newSide(d, Math.random), "is ready", { t: "ready", deck: d })}>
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
    apply(move(side, p.zone, p.i, to, where), describe(nameOf(c.no), p.zone, to) + (where === "bottom" && SLOTS.includes(to as never) ? " (soul)" : "") + " (card effect)", { t: "move", zone: p.zone, i: p.i, to, where });
    setPick(null);
  };
  const choose = (p: Pick) => { setPick(p); setFreeMove(false); };
  const picked = pick && side.zones[pick.zone][pick.i];
  const mePub = publicSide(side, me.id, me.name);
  const myTurn = turn?.id === me.id;
  const used = turn && usedOf(side, turn.n);
  // Link picks hold only while it's this player's attack phase and the cards still stand.
  const linkNow = myTurn && turn?.phase === "attack" ? linked.filter((a) => side.zones[a][0] && !side.zones[a][0].rest) : [];
  const all = pick && turn ? actionsFor({ side, zone: pick.zone, i: pick.i, info: infoOf, turn, me: me.id, foe: opp?.zones, link: linkNow, attack: incoming }).map((a) => ({ ...a, ...pick })) : [];
  // While answering the opponent, only counter-timing actions count.
  const rules = prompt ? responses(all, prompt.attack) : all;
  const answers = prompt && turn ? responses(everyAction(side, turn, me.id, infoOf, opp?.zones, incoming), prompt.attack) : [];
  const act = (a: Action) => {
    if (a.link && pick) { setLink([...linkNow, pick.zone]); setPick(null); return; }
    if (a.attack) setLink([]);
    const at = a as Action & Partial<Pick>; // actions from the picker and from the answer list both carry their card's place
    const played = at.zone && side.zones[at.zone][at.i!];
    if (played && turn) (rec.current ??= recorder(supabase)).add(side, nameOf(played.no), a.label, turn.n, !!prompt);
    apply(a.next, a.text, { t: "act", zone: at.zone!, i: at.i!, label: a.label, link: a.attack ? linkNow : undefined });
    if (a.attack && turn) setTurnTo({ ...turn, atk: turn.atk + 1 });
    setPick(null);
    if (a.hit && oppHere) hitOut.current = true;
    if (prompt || !a.react) offer(a.text, !!a.attack, a.hit);
    setPrompt(null);
  };
  const nextPhase = turn && PHASES[PHASES.indexOf(turn.phase) + 1];
  const z = side.zones;
  // Mulligan is allowed once, before the player has done anything with their opening cards.
  const over = ranked ? (winner ? (winner === me.id ? "win" : "lose") : null) : lost(mePub) ? "lose" : opp && lost(opp) ? "win" : null;
  const fresh = !side.mulled && z.hand.length === 6 && z.gauge.length === 2 && !z.drop.length && FIELD.every((f) => !z[f].length);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">{cpu ? "Practice" : `Room ${code}`}</span>
        <span className={oppHere ? "text-emerald-300" : "text-zinc-500"}>{oppHere ? `${opp?.name ?? others[0]?.name ?? "Opponent"} connected` : "Opponent not connected"}</span>
        <span className="font-semibold text-amber-300">{turn ? `${myTurn ? "Your turn" : `${who(turn.id)}'s turn`} · ${PHASE[turn.phase]}` : "No one has started"}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          {!turn && opp && <button className={btn} onClick={() => { const first = coin() ? me.id : opp.id; setTurnTo({ id: first, phase: "start", n: 1, atk: 0 }, `rolled: ${first === me.id ? me.name : opp.name} goes first`, { t: "roll" }); }}>Roll for first turn</button>}
          {!cpu && <button className={btn} onClick={() => navigator.clipboard?.writeText(link).catch(() => {})}>Copy room link</button>}
          {ranked && turn && !over && <button className={btn} onClick={() => { if (confirm("Concede this ranked game? It counts as a loss.")) play({ t: "concede" }); }}>Concede</button>}
          <button className={btn} onClick={() => { if (confirm("Leave this game? Your table here is cleared.")) { sessionStorage.removeItem(key); sessionStorage.removeItem(botKey); send("log", { text: `${me.name} left the table` }); send("leave", { id: me.id }); router.push("/play"); } }}>Leave</button>
        </div>
      </div>

      {over && (
        <div role="status" className={`rounded-lg border-2 p-3 text-center ${over === "win" ? "border-amber-400 bg-amber-400/10" : "border-rose-500 bg-rose-500/10"}`}>
          <div className="text-2xl font-black">{over === "win" ? "You win!" : `${opp?.name ?? "Your opponent"} wins`}</div>
          {rating && <div className="text-sm">Your rating is now <b className="text-amber-300">{rating.rating}</b> ({rating.wins} won, {rating.losses} lost)</div>}
          <div className="text-sm text-zinc-400">{!lost(mePub) && !(opp && lost(opp)) ? (over === "win" ? `${opp?.name ?? "Your opponent"} conceded.` : "You conceded.") : over === "win" ? (opp && opp.life <= 0 ? `${opp.name} has no life left.` : `${opp?.name} has no cards left in their deck.`) : side.life <= 0 ? "You have no life left." : "You have no cards left in your deck."}</div>
        </div>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-3">
          {opp ? <Board p={opp} cardOf={cardOf} onZone={(z) => setView({ who: "opp", zone: z })} />
            : <p className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-500">The opponent&apos;s table shows here once they pick a deck.</p>}
          <Board p={mePub} mine cardOf={cardOf} onCard={(zone, i) => choose({ zone, i })} onZone={(z) => setView({ who: "me", zone: z })}
            extra={<>
              <button className={btn} onClick={() => apply({ ...side, life: side.life - 1 }, `life → ${side.life - 1}`, { t: "effect", op: "lifeDown" })} aria-label="Lose 1 life">−</button>
              <button className={btn} onClick={() => apply({ ...side, life: side.life + 1 }, `life → ${side.life + 1}`, { t: "effect", op: "lifeUp" })} aria-label="Gain 1 life">+</button>
            </>} />

          {turn && myTurn && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-700/60 p-2 text-sm">
              <span className="font-semibold text-emerald-300">{PHASE[turn.phase]}</span>
              {turn.phase === "start" && !used?.drew && <button className={`${btn} border-emerald-600 text-emerald-300`} disabled={waiting} onClick={() => standDraw(side, turn)}>Stand &amp; draw</button>}
              {turn.phase === "start" && <span className="text-xs text-zinc-500">Charge &amp; draw: pick a card in your hand.</span>}
              {nextPhase && <button className={btn} disabled={waiting || (turn.phase === "start" && !used?.drew)} onClick={() => goPhase(turn, nextPhase)}>Go to {PHASE[nextPhase]}</button>}
              {turn.phase === "final" && opp && <button className={btn} disabled={waiting} onClick={() => endTurn(turn, opp.id)}>End turn</button>}
              <label className="ml-auto flex items-center gap-1 text-xs text-zinc-400"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Auto phases</label>
              {turn.n === 1 && turn.phase === "attack" && <span className="text-xs text-zinc-500">First turn: one attack only.</span>}
            </div>
          )}
          {linkNow.length > 0 && (
            <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/60 p-2 text-sm text-amber-200">
              Link attack: {linkNow.map((a) => nameOf(side.zones[a][0].no)).join(" + ")}. Pick another standing card to join, then its target.
              <button className={btn} onClick={() => setLink([])}>Cancel link</button>
            </div>
          )}
          {waiting && (
            <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-700/60 p-2 text-sm text-sky-300">
              Waiting for {opp?.name ?? "your opponent"} to respond…
              <button className={btn} onClick={() => { hitOut.current = false; setWaiting(false); }}>Don&apos;t wait</button>
            </div>
          )}
          {prompt && (
            <div role="alertdialog" aria-label="Respond" className="fixed inset-x-2 bottom-2 z-30 space-y-2 rounded-lg border-2 border-sky-400 bg-sky-950 p-2 text-sm shadow-2xl lg:static lg:bg-sky-950/40 lg:shadow-none">
              <div><span className="font-semibold">{prompt.by}</span> {prompt.text}. <span className="text-sky-300">You can respond:</span></div>
              <div className="flex flex-wrap gap-1">
                {answers.map((a) => <button key={`${a.zone}-${a.i}-${a.label}`} className={`${btn} border-sky-500`} onClick={() => act(a)}>{nameOf(side.zones[a.zone][a.i].no)}: {a.label}</button>)}
                <button className={`${btn} border-zinc-500`} onClick={() => { send("pass", {}); setPrompt(null); if (incoming) land(incoming); }}>Pass</button>
              </div>
            </div>
          )}
          {incoming && !prompt && (
            <div role="alertdialog" aria-label="Attack on you" className="fixed inset-x-2 bottom-2 z-30 flex flex-wrap items-center gap-2 rounded-lg border-2 border-rose-500 bg-rose-950 p-2 text-sm shadow-2xl lg:static lg:bg-rose-950/40 lg:shadow-none">
              <span>{incoming.name} ({incoming.power} power, {incoming.critical} critical) is attacking your {incoming.target === "fighter" ? "fighter" : `${LABEL[incoming.target]} monster`}.</span>
              <button className={`${btn} border-rose-400`} onClick={() => land(incoming)}>Resolve the attack</button>
              <button className={btn} onClick={() => { setIncoming(null); apply(side, `nullified ${incoming.name}'s attack`, { t: "nullify" }); send("resolved", {}); }}>It was nullified</button>
            </div>
          )}
          {fieldSize(side, infoOf) > 3 && <p role="alert" className="rounded border border-amber-500/60 p-2 text-sm text-amber-300">Your monsters add up to more than size 3: put monsters into the drop until they fit (pick one, then Destroyed → drop).</p>}

          {fresh && <div><button className={`${btn} border-amber-400 text-amber-300`} onClick={() => { if (confirm("Mulligan? Your hand and gauge go back, the deck is shuffled, and you get a new 6 cards and 2 gauge. Once per game.")) apply(mulligan(side, Math.random), "took a mulligan", { t: "mulligan" }); }}>Mulligan</button></div>}
          <details>
            <summary className="cursor-pointer text-xs text-zinc-400 hover:text-zinc-200">Tools for card effects (draw, gauge, search…)</summary>
            <div className="mt-2 flex flex-wrap items-center gap-2">
            <button className={btn} disabled={!side.zones.deck.length} onClick={() => apply(draw(side), "drew a card", { t: "effect", op: "draw" })}>Draw</button>
            <button className={btn} disabled={!side.zones.deck.length} onClick={() => apply(move(side, "deck", 0, "gauge"), "put the top card of their deck into the gauge", { t: "effect", op: "deckGauge" })}>Deck top → gauge</button>
            <button className={btn} disabled={!side.zones.deck.length} onClick={() => apply(move(side, "deck", 0, "drop"), describe(nameOf(side.zones.deck[0].no), "deck", "drop"), { t: "effect", op: "deckDrop" })}>Deck top → drop</button>
            <button className={btn} disabled={!side.zones.gauge.length} onClick={() => apply(move(side, "gauge", 0, "drop"), "paid 1 gauge", { t: "effect", op: "payGauge" })}>Pay 1 gauge</button>
            <button className={btn} onClick={() => apply(shuffleDeck(side, Math.random), "shuffled their deck", { t: "effect", op: "shuffle" })}>Shuffle deck</button>
            <button className={btn} onClick={() => { setView({ who: "me", zone: "deck" }); addLog("You are looking at your deck"); send("log", { text: `${me.name} is looking at their deck` }); }}>Search deck</button>
            <button className={btn} onClick={() => setView({ who: "me", zone: "gauge" })}>Look at gauge</button>
          </div>
          </details>

          <section aria-label="Your hand">
            <h2 className="mb-1 text-sm font-semibold text-zinc-300">Your hand ({side.zones.hand.length})</h2>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:grid sm:grid-cols-8 sm:overflow-visible sm:px-0">
              {side.zones.hand.map((c, i) => <div key={c.id} className="w-24 shrink-0 sm:w-auto"><CardFrame key={c.id} card={cardOf(c)} noInfo onClick={() => choose({ zone: "hand", i })} label={`${cardOf(c).name}: choose what to do`} /></div>)}
            </div>
          </section>
        </div>

        <aside className="space-y-2">
          {picked && pick && (
            <div className="fixed inset-x-2 bottom-2 z-20 max-h-[70vh] space-y-2 overflow-y-auto rounded-lg lg:max-h-none border border-amber-400/60 bg-zinc-900 p-3 shadow-2xl lg:static lg:shadow-none" role="dialog" aria-label={`Move ${nameOf(picked.no)}`}>
              <div className="text-sm font-semibold">{nameOf(picked.no)} <span className="font-normal text-zinc-400">in {LABEL[pick.zone]}</span></div>
              <CardText card={cardOf(picked)} keywords={(infoOf(picked.no).k ?? []).map((k) => (k === "Lifelink" && infoOf(picked.no).lifelink ? `Lifelink ${infoOf(picked.no).lifelink}` : k))} />
              <div className="flex flex-wrap gap-1">
                {rules.map((a) => (
                  <button key={a.label} className={`${btn} border-amber-500/70`} disabled={!!a.why || waiting} title={a.why ?? (waiting ? "Waiting for your opponent to respond" : undefined)}
                    onClick={() => act(a)}>{a.label}</button>
                ))}
                <a className={btn} href={cardOf(picked).wiki} target="_blank" rel="noreferrer">Card info</a>
                <button className={btn} onClick={() => setPick(null)}>Cancel</button>
              </div>
              {rules.filter((a) => a.why).map((a) => <p key={a.label} className="text-xs text-zinc-500">{a.label}: {a.why}</p>)}
              {!turn && <p className="text-xs text-zinc-400">Roll for first turn to start: the rules decide what each card can do by phase.</p>}
              {turn && !rules.length && <p className="text-xs text-zinc-400">Nothing in the rulebook lets this card act right now{myTurn ? ` in your ${PHASE[turn.phase]}` : " on your opponent's turn"}.</p>}
              <button className="text-xs text-zinc-400 underline" onClick={() => setFreeMove((f) => !f)} aria-expanded={freeMove}>
                {freeMove ? "Hide card-effect moves" : "A card's text lets it do something else…"}
              </button>
              {freeMove && <div className="flex flex-wrap gap-1 border-t border-zinc-800 pt-2">
                <p className="w-full text-xs text-zinc-500">Only for what a card&apos;s own text allows. These moves are marked &quot;card effect&quot; in the log.</p>
                {DESTS.filter((z) => z !== pick.zone).map((z) => <button key={z} className={btn} onClick={() => doMove(pick, z)}>{LABEL[z]}</button>)}
                {SLOTS.filter((z) => z !== pick.zone && side.zones[z].length).map((z) => <button key={`s-${z}`} className={btn} onClick={() => doMove(pick, z, "bottom")}>Soul of {LABEL[z]}</button>)}
                <button className={btn} onClick={() => doMove(pick, "deck")}>Deck top</button>
                <button className={btn} onClick={() => doMove(pick, "deck", "bottom")}>Deck bottom</button>
                {FIELD.includes(pick.zone) && <button className={btn} onClick={() => { apply(toggleRest(side, pick.zone, pick.i), `${picked.rest ? "stood" : "rested"} ${nameOf(picked.no)} (card effect)`, { t: "rest", zone: pick.zone, i: pick.i }); setPick(null); }}>{picked.rest ? "Stand" : "Rest"}</button>}
              </div>}
            </div>
          )}

          {view && <Viewer view={view} side={side} opp={opp} cardOf={cardOf} close={() => setView(null)} choose={(zone, i) => { choose({ zone, i }); setView(null); }} />}

          <LogChat log={log} me={me.name} chat={chat} setChat={setChat} say={(line) => { if (ranked) { play({ t: "say", text: line.slice(me.name.length + 2) }); return; } addLog(line); send("log", { text: line }); }} />
        </aside>
      </div>
    </div>
  );
}

function Board({ p, mine, cardOf, onCard, onZone, extra }: {
  p: PublicSide; mine?: boolean; cardOf: (c: Inst, art?: Record<string, string>) => Card; onCard?: (z: Zone, i: number) => void; onZone: (z: Zone) => void; extra?: React.ReactNode;
}) {
  const pile = (z: Zone) => {
    const list = p.zones[z] ?? [];
    const top = list[0];
    return (
      <div key={z} className="space-y-0.5">
        <div className="truncate text-[8px] uppercase text-zinc-500 sm:text-[10px]">{LABEL[z]}</div>
        {top ? (
          <div className={`transition ${top.rest ? "rotate-90 scale-75" : ""}`}>
            <CardFrame card={cardOf(top, p.art)} noInfo={!!onCard} onClick={onCard ? () => onCard(z, 0) : undefined} label={`${cardOf(top, p.art).name}${top.rest ? " (rested)" : ""}`} />
          </div>
        ) : <div className="aspect-[5/7] rounded-md border border-dashed border-zinc-800 sm:rounded-xl" />}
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
        <span className="rounded bg-rose-500/20 px-2 py-0.5 font-bold text-rose-300">Life {Math.max(0, p.life)}</span>
        {extra}
        {counter("Hand", p.hand)}
        {counter("Deck", p.deck, mine ? "deck" : undefined)}
        {counter("Gauge", p.gauge, mine ? "gauge" : undefined)}
        {counter("Drop", p.zones.drop?.length ?? 0, "drop")}
      </div>
      <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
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
  view: NonNullable<View>; side: Side | null; opp: PublicSide | null; cardOf: (c: Inst, art?: Record<string, string>) => Card; close: () => void; choose: (z: Zone, i: number) => void;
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
        {list.map((c, i) => <CardFrame key={c.id} card={cardOf(c, view.who === "me" ? side?.art : opp?.art)} noInfo onClick={view.who === "me" ? () => choose(view.zone, i) : undefined} />)}
      </div>
    </div>
  );
}
