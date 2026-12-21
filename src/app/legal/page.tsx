import type { Metadata } from "next";

export const metadata: Metadata = { title: "Legal, privacy and cookies · KittyDecks" };

const h2 = "mt-8 mb-2 text-xl font-bold";

export default function LegalPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-3 py-6 text-zinc-300">
      <h1 className="text-3xl font-bold">Legal, privacy and cookies</h1>

      <h2 id="disclaimer" className={h2}>Not affiliated with Bushiroad</h2>
      <p>
        KittyDecks is a free, unofficial fan site made by players. It is <strong>not affiliated with, endorsed, sponsored or approved by Bushiroad</strong> or
        anyone involved in making Future Card Buddyfight or Cardfight!! Vanguard.
      </p>
      <p>
        Future Card Buddyfight, Cardfight!! Vanguard, their card names, card art and logos are trademarks and copyright of Bushiroad. They are used here only
        to identify the cards. KittyDecks makes no money: there are no ads, no payments and nothing for sale.
      </p>
      <p>
        Card pictures and ability text are shown from the community-run <a href="https://buddyfight.fandom.com" className="text-amber-300 underline" target="_blank" rel="noreferrer">Buddyfight Wiki</a>,
        whose text is shared under CC BY-SA. Pull rates are modelled from public information and may differ from real boxes. Pack opening on KittyDecks is
        just for fun: the cards aren&apos;t real and have no value.
      </p>
      <p>If you own rights to something shown here and want it changed or removed, tell us on our Discord and we&apos;ll act quickly.</p>

      <h2 id="cookies" className={h2}>Cookies and storage</h2>
      <p>
        KittyDecks sets no cookies and uses no ads or trackers. It uses your browser&apos;s local storage, which works like a cookie but stays on
        your device, only for things the site needs to work:
      </p>
      <ul className="list-disc space-y-1 pl-6">
        <li>keeping you signed in (your sign-in session)</li>
        <li>your cards, decks and starter deck if you play without an account</li>
        <li>a game in progress against the computer, so a refresh doesn&apos;t lose it</li>
        <li>remembering that you&apos;ve seen the cookie notice</li>
      </ul>
      <p>You can clear it at any time in your browser&apos;s settings. Signing out removes your sign-in session.</p>

      <h2 id="privacy" className={h2}>What we keep about you</h2>
      <ul className="list-disc space-y-1 pl-6">
        <li><strong>Your account:</strong> your username, and your email or Discord account if you sign in with one. Passwords are handled by our sign-in provider, Supabase, and we never see them.</li>
        <li><strong>What you do on the site:</strong> your collection, decks, friends, games and ranked rating.</li>
        <li><strong>How decks are played:</strong> which cards are played and where, without saying who played them, so the computer opponent can learn.</li>
        <li><strong>Page visits:</strong> which page was opened, the country, and whether it was a phone, counted without cookies. Visitors are told apart for one day only, by a scrambled code that can&apos;t be turned back into who you are.</li>
        <li><strong>Sign-up protection:</strong> a scrambled (hashed) version of your network address for an hour, to stop accounts being made in bulk.</li>
      </ul>
      <p>
        Your username, public decks and rating can be seen by other players. Nothing else is shared or sold. Data is stored with Supabase and the site is hosted by Vercel.
        To have your account deleted, ask a moderator on our Discord.
      </p>

      <h2 id="security" className={h2}>Keeping it safe</h2>
      <p>
        Every account can only read and change its own data, and pack opening, ranked games and ratings are checked on our server so they can&apos;t be faked.
        Never share your password: KittyDecks staff will never ask for it. Found a security problem? Please tell a moderator privately on our Discord.
      </p>
    </article>
  );
}
