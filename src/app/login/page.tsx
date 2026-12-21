import type { Metadata } from "next";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Sign in · KittyDecks" };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-sm py-10">
      <h1 className="mb-2 text-2xl font-bold">Sign in</h1>
      <p className="mb-6 text-sm text-zinc-400">
        Make an account with a username and password, sign in with Discord, or get a sign-in link by email.
        Packs you open while signed in are saved to your account and follow you to any device. Cards opened while signed out don&apos;t carry over to your account.
      </p>
      <LoginForm />
    </div>
  );
}
