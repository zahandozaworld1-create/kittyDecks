"use client";
import { useRef, useState } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { isSecretPack, type Pulled } from "@/lib/packs";
import { CardFrame } from "@/components/CardFrame";
import ClickSpark from "@/components/bits/ClickSpark";
import { Pack3D, type PackApi } from "@/components/Pack3D";

gsap.registerPlugin(useGSAP);

const RANK = ["C", "U", "R", "RR", "RRR", "CR", "FR", "PR", "SR", "ER", "AR", "BR", "PREMIUM RARE", "INFINITE RARE", "SP", "SECRET"];
const rank = (c: Pulled) => (c.sp ? RANK.indexOf("SP") : Math.max(0, RANK.indexOf(c.rarity))) + (c.foil ? 0.5 : 0);
const BIG = RANK.indexOf("RRR");
// The pack's crimped edge: a zigzag along the top and bottom.
const CRIMP = "polygon(0 4%, 4% 0, 8% 4%, 12% 0, 16% 4%, 20% 0, 24% 4%, 28% 0, 32% 4%, 36% 0, 40% 4%, 44% 0, 48% 4%, 52% 0, 56% 4%, 60% 0, 64% 4%, 68% 0, 72% 4%, 76% 0, 80% 4%, 84% 0, 88% 4%, 92% 0, 96% 4%, 100% 0, 100% 100%, 96% 96%, 92% 100%, 88% 96%, 84% 100%, 80% 96%, 76% 100%, 72% 96%, 68% 100%, 64% 96%, 60% 100%, 56% 96%, 52% 100%, 48% 96%, 44% 100%, 40% 96%, 36% 100%, 32% 96%, 28% 100%, 24% 96%, 20% 100%, 16% 96%, 12% 100%, 8% 96%, 4% 100%, 0 96%)";
// The tear: a ragged line 16% down the pack. The strip above it flies off.
const TEAR = [0, 15, 4, 17, 9, 14, 14, 18, 20, 15, 26, 17, 31, 14, 37, 18, 43, 15, 50, 17, 56, 14, 62, 18, 68, 15, 74, 17, 80, 14, 86, 18, 92, 15, 100, 16];
const tearPath = (top: boolean) => {
  const pts = [];
  for (let i = 0; i < TEAR.length; i += 2) pts.push(`${TEAR[i]}% ${TEAR[i + 1]}%`);
  return top ? `polygon(0 0, 100% 0, ${pts.reverse().join(", ")})` : `polygon(${pts.join(", ")}, 100% 100%, 0 100%)`;
};

function PackFace({ banner, code, name, color, secret }: { banner?: string; code: string; name: string; color: string; secret?: boolean }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-between overflow-hidden px-4 py-8 text-center"
      style={{ background: secret ? "linear-gradient(160deg, #a16207, #0a0a0a 40%, #0a0a0a 60%, #fbbf24)" : `linear-gradient(160deg, ${color}, #18181b 55%, ${color})`, clipPath: CRIMP }}>
      <div className="kd-foil pointer-events-none absolute inset-0" />
      <div className={`relative text-[10px] font-semibold uppercase tracking-[0.3em] ${secret ? "text-amber-300" : "text-white/70"}`}>{secret ? "★ Secret Pack ★" : "Buddyfight"}</div>
      {/* eslint-disable-next-line @next/next/no-img-element -- the wiki's own file, unchanged */}
      {banner ? <img src={banner} alt="" referrerPolicy="no-referrer" className="relative max-h-28 w-full object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,.7)]" />
        : <div className="relative text-3xl font-black text-white">{code}</div>}
      <div className="relative">
        <div className="text-sm font-bold leading-tight text-white drop-shadow">{name}</div>
        <div className="mt-1 text-[10px] uppercase tracking-widest text-white/60">{code} · {secret ? "all Secret" : "5 cards"}</div>
      </div>
    </div>
  );
}

function CardBack() {
  return (
    <div className="absolute inset-0 flex items-center justify-center rounded-xl border-2 border-amber-300/50 bg-[radial-gradient(circle_at_50%_40%,#3f3f46,#0a0a0c_70%)] [backface-visibility:hidden]">
      <div className="rotate-[-12deg] text-lg font-black tracking-tight text-amber-300/90 drop-shadow">KittyDecks</div>
    </div>
  );
}

// One pack: torn open on click, then its cards rise out and turn over one by one, the best card last.
export function PackOpening({ pack, banner, code, name, color, onDone }: {
  pack: Pulled[]; banner?: string; code: string; name: string; color: string; onDone: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<"sealed" | "open" | "done">("sealed");
  const [three, setThree] = useState<PackApi | null>(null); // the 3D pack, once it has loaded
  const is3d = !!three;
  const secret = isSecretPack(pack);
  const order = pack.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c)); // commons first
  const { contextSafe } = useGSAP({ scope: root });

  // The sealed pack floats until it's opened.
  useGSAP(() => { if (!is3d) gsap.to(".kd-pack", { y: -8, rotation: 1.5, duration: 1.6, ease: "sine.inOut", yoyo: true, repeat: -1 }); }, { scope: root, dependencies: [is3d], revertOnUpdate: true });

  const tear = contextSafe(() => {
    if (stage !== "sealed") return;
    setStage("open");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const n = pack.length;
    const twoRows = n > 3 && matchMedia("(max-width: 639px)").matches; // the sm breakpoint
    const top = Math.ceil(n / 2);
    const slot = (i: number) => !twoRows ? { x: i - (n - 1) / 2, y: 0 }
      : i < top ? { x: i - (top - 1) / 2, y: -0.5 } : { x: i - top - (n - top - 1) / 2, y: 0.5 };
    const tl = gsap.timeline({ defaults: { ease: "power3.out" }, onComplete: () => setStage("done") });
    if (reduce) { three?.tear(tl); tl.set(".kd-pack", { autoAlpha: 0 }).set(".kd-slot", { autoAlpha: 1, x: 0, y: 0, xPercent: (i) => slot(i).x * 105, yPercent: (i) => slot(i).y * 104, rotation: 0 }).set(".kd-turn", { rotationY: 180 }); return; }
    gsap.killTweensOf(".kd-pack");
    if (three) {
      three.tear(tl);
      tl.fromTo(".kd-slot", { y: 120, autoAlpha: 0, scale: 0.85 }, { y: -40, autoAlpha: 1, scale: 0.9, duration: 0.5, stagger: 0.05 }, "<-0.2");
    } else tl.to(".kd-pack", { rotation: 0, y: 0, duration: 0.15 })
      .to(".kd-pack", { x: "+=6", duration: 0.05, repeat: 7, yoyo: true, ease: "none" })
      .to(".kd-tearline", { scaleX: 1, autoAlpha: 1, duration: 0.25, ease: "power2.in" })
      .to(".kd-strip", { x: 140, y: -170, rotation: 38, autoAlpha: 0, duration: 0.7, ease: "power2.out" }, ">-0.05")
      .to(".kd-tearline", { autoAlpha: 0, duration: 0.2 }, "<")
      .fromTo(".kd-slot", { y: 120, autoAlpha: 0, scale: 0.85 }, { y: -40, autoAlpha: 1, scale: 0.9, duration: 0.5, stagger: 0.05 }, "<0.1")
      .to(".kd-body", { y: 260, autoAlpha: 0, rotation: -6, duration: 0.6, ease: "power2.in" }, "<0.15");
    tl
      // Deal the cards out face down: one row, or on a phone 3 over 2 so they stay big enough to read.
      .to(".kd-slot", { x: 0, y: 0, xPercent: (i) => slot(i).x * 105, yPercent: (i) => slot(i).y * 104, rotation: (i) => slot(i).x * 2, scale: 1, duration: 0.6, stagger: 0.06, ease: "back.out(1.4)" });
    // Turn each card over; rare ones pause, pop and glow.
    order.forEach(({ c }, k) => {
      const big = rank(c) >= BIG;
      const sel = `.kd-slot[data-k="${k}"]`;
      if (big) tl.to(sel, { scale: 1.08, y: -10, duration: 0.35, ease: "sine.inOut" }, "+=0.15").to(`${sel} .kd-glow`, { autoAlpha: 1, scale: 1.25, duration: 0.4 }, "<");
      tl.to(`${sel} .kd-turn`, { rotationY: 180, duration: big ? 0.7 : 0.45, ease: big ? "back.out(1.7)" : "power2.out" }, big ? ">" : "+=0.08");
      if (big) tl.to(sel, { scale: 1, y: 0, duration: 0.4 }, ">-0.1");
    });
  });

  return (
    <ClickSpark sparkColor={["#fcd34d", "#ffffff", "#f97316"]} sparkCount={12} sparkRadius={28} shape="star">
      <div ref={root} className="relative flex min-h-[31rem] items-center sm:min-h-[26rem] justify-center overflow-hidden rounded-2xl border border-zinc-800 bg-[radial-gradient(ellipse_at_center,#27272a,#09090b_70%)] p-4 [perspective:1200px]">
        {/* The cards, waiting inside the pack. */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {order.map(({ c }, k) => (
            <div key={k} data-k={k} className="kd-slot invisible absolute w-[30%] max-w-40 sm:w-[17%] sm:min-w-24" style={{ zIndex: 10 + k }}>
              <div className="kd-glow pointer-events-none invisible absolute -inset-4 rounded-3xl bg-[radial-gradient(circle,#fcd34dcc,transparent_65%)] blur-md" />
              <div className="kd-turn relative aspect-[5/7] [transform-style:preserve-3d]">
                <CardBack />
                <div className="pointer-events-auto absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]"><CardFrame card={c} /></div>
              </div>
            </div>
          ))}
        </div>
        <Pack3D banner={banner} code={code} name={name} color={color} secret={secret} onReady={setThree} />
        {/* The pack: the body, and the strip above the tear that comes off. Once the 3D pack is up, this stays only as the button. */}
        <button type="button" onClick={tear} disabled={stage !== "sealed"} aria-label={`Tear open the ${name} pack`}
          className="kd-pack relative z-20 aspect-[5/8] w-40 cursor-grab select-none drop-shadow-[0_20px_30px_rgba(0,0,0,.6)] active:cursor-grabbing sm:w-52">
          <div className={`kd-body absolute inset-0 ${is3d ? "invisible" : ""}`} style={{ clipPath: tearPath(false) }}><PackFace banner={banner} code={code} name={name} color={color} secret={secret} /></div>
          <div className={`kd-strip absolute inset-0 ${is3d ? "invisible" : ""}`} style={{ clipPath: tearPath(true), transformOrigin: "90% 10%" }}><PackFace banner={banner} code={code} name={name} color={color} secret={secret} /></div>
          <div className="kd-tearline invisible absolute inset-x-0 top-[16%] h-1 origin-left scale-x-0 bg-white shadow-[0_0_16px_4px_#fff]" />
        </button>
        {stage === "sealed" && <p className="pointer-events-none absolute bottom-3 text-sm text-zinc-400">{secret ? "A Secret Pack! " : ""}Tap the pack to tear it open</p>}
        {stage === "done" && (
          <button type="button" onClick={onDone} className="absolute bottom-3 z-30 rounded-lg bg-amber-400 px-4 py-2 font-semibold text-black hover:bg-amber-300">Keep cards</button>
        )}
      </div>
    </ClickSpark>
  );
}
