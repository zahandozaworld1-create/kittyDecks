import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Account from "@/components/Account";
import { NavLink, SmoothScroll } from "@/components/Motion";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "KittyDecks",
  description: "Open Buddyfight packs, collect cards and build decks. A free fan site.",
};

const NAV = [["/start", "Start here"], ["/packs", "Packs"], ["/collection", "Collection"], ["/decks", "My decks"], ["/decks/public", "Public decks"], ["/play", "Play"], ["/cards", "Card list"]];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <SmoothScroll />
        <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
          <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3">
            <Link href="/" className="kd-logo text-lg font-bold text-amber-300">KittyDecks</Link>
            {NAV.map(([href, label]) => (
              <NavLink key={href} href={href}>{label}</NavLink>
            ))}
            <Account />
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
        <footer className="border-t border-zinc-800 px-4 py-4 text-center text-xs text-zinc-500">
          KittyDecks is a free, unofficial fan site, not affiliated with or endorsed by Bushiroad.
          Future Card Buddyfight is a trademark of Bushiroad. Card details link to the community-run Buddyfight Wiki.
        </footer>
      </body>
    </html>
  );
}
