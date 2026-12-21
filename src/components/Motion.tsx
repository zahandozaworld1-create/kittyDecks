"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// Lenis smooth scrolling driven by GSAP's clock, so ScrollTrigger animations stay in step. Off for reduced motion.
export function SmoothScroll() {
  const path = usePathname();
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 1 });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => { gsap.ticker.remove(tick); lenis.destroy(); };
  }, []);
  // Each page fades and rises in.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo("main > *", { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "power3.out", clearProps: "transform,opacity,visibility" });
  }, [path]);
  return null;
}

// Navigation link with an underline that slides in on hover and stays under the current page.
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const on = path === href || (href !== "/decks" && path.startsWith(`${href}/`));
  // In the phone's sideways-scrolling menu, bring the current page's link into view (sideways only: never moves the page).
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const el = ref.current, bar = el?.parentElement;
    if (!on || !el || !bar) return;
    if (el.offsetLeft < bar.scrollLeft || el.offsetLeft + el.offsetWidth > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = el.offsetLeft - 16;
  }, [on]);
  return <Link ref={ref} href={href} aria-current={on ? "page" : undefined} className={`kd-nav shrink-0 text-sm ${on ? "text-white" : "text-zinc-300 hover:text-white"}`}>{children}</Link>;
}
