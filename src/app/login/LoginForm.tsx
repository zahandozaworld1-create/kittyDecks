"use client";
import { useEffect, useState } from "react";
import { supabase, useAccount, setUsername, USERNAME, usernameEmail, isUsernameEmail } from "@/lib/supabase";

const PROVIDERS = ["discord", "google"];

export default function LoginForm() {
  const { user, username } = useAccount();
  const [email, setEmail] = useState("");
  const [mode, setMode] = useState<"password" | "link">("password");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [providers, setProviders] = useState<string[]>([]);

  useEffect(() => {
    // Show only the providers switched on in Supabase, so a button never leads to an error page.
    fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "" } })
      .then((r) => r.json()).then((s) => setProviders(PROVIDERS.filter((p) => s.external?.[p]))).catch(() => {});
  }, []);

  if (!supabase) return <p className="text-sm text-zinc-400">Accounts aren&apos;t set up on this copy of the site.</p>;
  if (user) return <UsernameForm email={user.email} current={username} />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } });
    setBusy(false);
    setStatus(error ? { ok: false, text: error.message } : { ok: true, text: `Check ${email} for your sign-in link.` });
  };

  const oauth = async (provider: "discord" | "google") => {
    const { error } = await supabase!.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin } });
    if (error) setStatus({ ok: false, text: error.message });
  };

  return (
    <div className="flex flex-col gap-3">
      {providers.map((p) => (
        <button key={p} type="button" onClick={() => oauth(p as "discord" | "google")}
          className="rounded border border-zinc-600 px-4 py-2 font-semibold text-white hover:border-zinc-400">
          Sign in with {p === "discord" ? "Discord" : "Google"}
        </button>
      ))}
      {providers.length > 0 && <p className="text-center text-xs text-zinc-500">or</p>}
      {mode === "password" ? <PasswordForm /> : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label htmlFor="email" className="text-sm text-zinc-300">Email</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
            className="rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
          <button disabled={busy} className="rounded bg-amber-400 px-4 py-2 font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50">
            {busy ? "Sending…" : "Email me a sign-in link"}
          </button>
          {status && <p role="status" className={`text-sm ${status.ok ? "text-emerald-300" : "text-red-400"}`}>{status.text}</p>}
        </form>
      )}
      <button type="button" onClick={() => setMode(mode === "password" ? "link" : "password")} className="text-sm text-zinc-400 underline hover:text-white">
        {mode === "password" ? "Use an email sign-in link instead" : "Use a username and password instead"}
      </button>
    </div>
  );
}

const input = "rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-white";

function PasswordForm() {
  const [signup, setSignup] = useState(false);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    const id = name.trim();
    if (!USERNAME.test(id)) return setStatus({ ok: false, text: "Use 3 to 24 letters, numbers or underscores." });
    setBusy(true);
    if (signup) {
      const res = await fetch("/api/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: id, password }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { setBusy(false); return setStatus({ ok: false, text: body.error ?? "Couldn't make the account. Try again." }); }
    }
    const { error } = await supabase!.auth.signInWithPassword({ email: usernameEmail(id), password });
    setBusy(false);
    if (error) setStatus({ ok: false, text: /invalid/i.test(error.message) ? "Wrong username or password." : error.message });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="name" className="text-sm text-zinc-300">Username</label>
      <input id="name" required autoComplete="username" value={name} onChange={(e) => setName(e.target.value)} className={input} />
      <label htmlFor="password" className="text-sm text-zinc-300">Password{signup && ", at least 8 characters"}</label>
      <input id="password" type="password" required minLength={signup ? 8 : 1} maxLength={72} autoComplete={signup ? "new-password" : "current-password"}
        value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
      <button disabled={busy} className="rounded bg-amber-400 px-4 py-2 font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50">
        {busy ? "One moment…" : signup ? "Make my account" : "Sign in"}
      </button>
      {status && <p role="status" className={`text-sm ${status.ok ? "text-emerald-300" : "text-red-400"}`}>{status.text}</p>}
      <p className="text-sm text-zinc-400">
        {signup ? "Already have an account? " : "New here? "}
        <button type="button" onClick={() => { setSignup(!signup); setStatus(null); }} className="font-semibold text-amber-300 underline">
          {signup ? "Sign in" : "Make an account"}
        </button>
      </p>
      {signup && <p className="text-xs text-zinc-500">Username accounts have no email, so write your password down: it can&apos;t be reset.</p>}
    </form>
  );
}

function UsernameForm({ email, current }: { email?: string; current?: string | null }) {
  const [name, setName] = useState<string | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const value = name ?? current ?? "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (!USERNAME.test(value)) return setStatus({ ok: false, text: "Use 3 to 24 letters, numbers or underscores." });
    setBusy(true);
    const error = await setUsername(value);
    setBusy(false);
    setStatus(error ? { ok: false, text: error } : { ok: true, text: "Username saved." });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="text-sm text-emerald-300">You&apos;re signed in{isUsernameEmail(email) ? "" : ` as ${email}`}.</p>
      <label htmlFor="username" className="text-sm text-zinc-300">Username, shown on decks you share</label>
      <input id="username" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" autoComplete="username" disabled={current === undefined}
        value={value} onChange={(e) => setName(e.target.value)} className="rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
      <button disabled={busy || current === undefined} className="rounded bg-amber-400 px-4 py-2 font-semibold text-zinc-950 hover:bg-amber-300 disabled:opacity-50">
        {busy ? "Saving…" : "Save username"}
      </button>
      {status && <p role="status" className={`text-sm ${status.ok ? "text-emerald-300" : "text-red-400"}`}>{status.text}</p>}
    </form>
  );
}
