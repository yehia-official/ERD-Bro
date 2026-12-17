import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedRequest, unauthorized } from "@/lib/server-auth";

export const runtime = "nodejs";
const InviteSchema = z.object({
  email: z.string().trim().email().max(254),
  role: z.enum(["editor", "viewer"])
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const auth = await getAuthenticatedRequest(request);
  if (!auth) return unauthorized();

  const { projectId } = await context.params;
  if (!z.string().uuid().safeParse(projectId).success) {
    return NextResponse.json({ error: "Invalid project." }, { status: 400 });
  }

  const parsed = InviteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid invitation details." }, { status: 400 });

  const { data: owner } = await auth.supabase
    .from("project_members")
    .select("role")
    .eq("project_id", projectId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (!owner || owner.role !== "owner") {
    return NextResponse.json({ error: "Only project owners can invite collaborators." }, { status: 403 });
  }

  const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!configuredAppUrl) return NextResponse.json({ error: "Set NEXT_PUBLIC_APP_URL before creating invitations." }, { status: 500 });

  let appOrigin: URL;
  try {
    appOrigin = new URL(configuredAppUrl);
    if (process.env.NODE_ENV === "production" && appOrigin.protocol !== "https:") throw new Error("HTTPS is required.");
  } catch {
    return NextResponse.json({ error: "NEXT_PUBLIC_APP_URL must be a trusted absolute URL." }, { status: 500 });
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { error } = await auth.supabase.from("project_invitations").insert({
    project_id: projectId,
    email: parsed.data.email.toLowerCase(),
    role: parsed.data.role,
    token_hash: tokenHash,
    invited_by: auth.user.id,
    expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString()
  });

  if (error) return NextResponse.json({ error: "Could not create invitation." }, { status: 500 });

  return NextResponse.json({
    invitationUrl: new URL("/invite/" + token, appOrigin).toString(),
    expiresInDays: 7,
    delivery: "copy-link"
  }, { status: 201 });
}