import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedRequest, unauthorized } from "@/lib/server-auth";
import { MIGRATION_REVIEW_LIMITS, reviewMigration } from "@/lib/migration-review";

export const runtime = "nodejs";

const RequestSchema = z.object({
  baselineSql: z.string().trim().min(1).max(MIGRATION_REVIEW_LIMITS.maxSqlCharacters),
  migrationSql: z.string().trim().min(1).max(MIGRATION_REVIEW_LIMITS.maxSqlCharacters)
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const auth = await getAuthenticatedRequest(request);
  if (!auth) return unauthorized();

  const { projectId } = await context.params;
  if (!z.string().uuid().safeParse(projectId).success) {
    return NextResponse.json({ error: "A valid project ID is required." }, { status: 400 });
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MIGRATION_REVIEW_LIMITS.maxSqlCharacters * 2 + 4096) {
    return NextResponse.json({ error: "The review request is too large. Each SQL input is limited to 100 KB." }, { status: 413 });
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const input = RequestSchema.safeParse(decoded);
  if (!input.success) {
    return NextResponse.json({ error: "Provide a current CREATE TABLE snapshot and a migration SQL script. Each input is limited to 100 KB." }, { status: 400 });
  }

  const { data: membership, error: membershipError } = await auth.supabase
    .from("project_members")
    .select("role")
    .eq("project_id", projectId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (membershipError || !membership) {
    return NextResponse.json({ error: "You do not have access to review changes for this project." }, { status: 403 });
  }

  try {
    const review = reviewMigration(input.data.baselineSql, input.data.migrationSql);
    return NextResponse.json({ review });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "The schema inputs could not be reviewed."
    }, { status: 400 });
  }
}
