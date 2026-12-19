"use client";
import { useState } from "react";
import { supabase, useUser } from "@/lib/supabase";

export default function LoginForm() {
  const user = useUser();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!supabase) return <p className="text-sm text-zinc-400">Accounts aren&apos;t set up on this copy of the site.</p>;
  if (user) return <p className="text-sm text-emerald-300">You&apos;re signed in as {user.email}.</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } });
    setBusy(false);
    setStatus(error ? { ok: false, text: error.message } : { ok: true, text: `Check ${email} for your sign-in link.` });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm text-zinc-300">Email</label>
      <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
        className="rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
      <button disabled={busy} className="rounded bg-amber-400 px-4 py-2 font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50">
        {busy ? "Sending…" : "Email me a sign-in link"}
      </button>
      {status && <p role="status" className={`text-sm ${status.ok ? "text-emerald-300" : "text-red-400"}`}>{status.text}</p>}
    </form>
  );
}
