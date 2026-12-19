import type { Metadata } from "next";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Sign in · KittyDecks" };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-sm py-10">
      <h1 className="mb-2 text-2xl font-bold">Sign in</h1>
      <p className="mb-6 text-sm text-zinc-400">
        Enter your email and we&apos;ll send you a sign-in link. No password needed.
        Your pulls and decks are then saved to your account and follow you to any device.
      </p>
      <LoginForm />
    </div>
  );
}
