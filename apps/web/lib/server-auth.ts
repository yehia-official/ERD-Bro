import "server-only";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";

export type AuthenticatedRequest = {
  user: User;
  accessToken: string;
  supabase: SupabaseClient;
};

export async function getAuthenticatedRequest(request: NextRequest): Promise<AuthenticatedRequest | null> {
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase server configuration is missing.");

  const accessToken = match[1];
  if (!accessToken || accessToken.length > 8192) return null;
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: "Bearer " + accessToken } }
  });

  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data.user) return null;

  return { user: data.user, accessToken, supabase };
}

export function unauthorized() {
  return Response.json({ error: "Authentication required." }, { status: 401 });
}