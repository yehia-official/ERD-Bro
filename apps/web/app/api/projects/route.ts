import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedRequest, unauthorized } from "@/lib/server-auth";

export const runtime = "nodejs";
const CreateProjectSchema = z.object({ name: z.string().trim().min(2).max(80) });

export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedRequest(request);
  if (!auth) return unauthorized();

  const { data, error } = await auth.supabase
    .from("projects")
    .select("id,name,created_at,updated_at,project_members(role)")
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Could not load projects." }, { status: 500 });
  }

  return NextResponse.json({ projects: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedRequest(request);
  if (!auth) return unauthorized();

  const parsed = CreateProjectSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Project name must contain 2–80 characters." }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from("projects")
    .insert({ name: parsed.data.name, created_by: auth.user.id })
    .select("id,name,created_at,updated_at")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Project could not be created." }, { status: 500 });
  }

  return NextResponse.json({ project: data }, { status: 201 });
}