import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedRequest, unauthorized } from "@/lib/server-auth";

export const runtime = "nodejs";
const AcceptSchema = z.object({ token: z.string().min(32).max(128) });

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedRequest(request);
  if (!auth) return unauthorized();

  const parsed = AcceptSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid invitation token." }, { status: 400 });

  const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
  const { data, error } = await auth.supabase.rpc("accept_project_invitation", { p_token_hash: tokenHash });

  if (error || !data) {
    return NextResponse.json({ error: "Invitation is invalid, expired, already used, or addressed to another email." }, { status: 400 });
  }

  return NextResponse.json({ projectId: data });
}