import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Geist, Geist_Mono, Oxanium } from "next/font/google";
import "./globals.css";
import Account from "@/components/Account";
import { Online } from "@/components/Online";
import { NavLink, SmoothScroll } from "@/components/Motion";
import ShinyText from "@/components/bits/ShinyText";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Headings, the logo and labels: an angular face that suits a card game. Body text stays in Geist for reading.
const oxanium = Oxanium({ variable: "--font-oxanium", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "KittyDecks",
  description: "Open Buddyfight packs, collect cards and build decks. A free fan site.",
  appleWebApp: { capable: true, title: "KittyDecks", statusBarStyle: "black" },
};
export const viewport: Viewport = { themeColor: "#09090b" };

const NAV = [["/start", "Start here"], ["/packs", "Packs"], ["/collection", "Collection"], ["/decks", "My decks"], ["/decks/public", "Public decks"], ["/play", "Play"], ["/friends", "Friends"], ["/cards", "Card list"]];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${oxanium.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <SmoothScroll />
        <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
          <nav className="mx-auto flex max-w-6xl items-center gap-x-4 px-4 py-2 sm:gap-x-5 sm:py-3">
            <Link href="/" className="kd-logo shrink-0 font-display text-xl font-extrabold tracking-tight"><ShinyText text="KittyDecks" color="#fcd34d" shineColor="#fffbeb" speed={3} delay={4} /></Link>
            {/* phones: one row that scrolls sideways instead of wrapping */}
            <div className="kd-noscroll relative flex min-w-0 flex-1 gap-x-4 overflow-x-auto whitespace-nowrap py-1 sm:flex-wrap sm:gap-x-5 sm:overflow-visible">
              {NAV.map(([href, label]) => (
                <NavLink key={href} href={href}>{label}</NavLink>
              ))}
            </div>
            <div className="shrink-0"><Account /></div>
          </nav>
        </header>
        <Online />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
        <footer className="border-t border-zinc-800 px-4 py-4 text-center text-xs text-zinc-500">
          <a href="https://discord.gg/KGX6NWTetX" className="mb-2 inline-block rounded border border-indigo-400/60 px-3 py-1.5 text-sm font-semibold text-indigo-200 hover:border-indigo-300">
            Join the KittyDecks Discord
          </a>
          <br />
          KittyDecks is a free, unofficial fan site, not affiliated with or endorsed by Bushiroad.
          Future Card Buddyfight is a trademark of Bushiroad. Card details link to the community-run Buddyfight Wiki.
        </footer>
      </body>
    </html>
  );
}
