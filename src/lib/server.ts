// Server-only: the Supabase client with the secret key. Never import this from a "use client" file.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
export const admin = url && secret ? createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

// The signed-in player behind a request, from its "Authorization: Bearer <access token>" header.
export async function userOf(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!admin || !token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error ? null : data.user;
}

export const fail = (status: number, error: string) => Response.json({ error }, { status });
