"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { MigrationReviewWorkbench } from "@/components/migration-review-workbench";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

type Project = { id: string; name: string; role: "owner" | "editor" | "viewer" };

export default function ProjectMigrationReviewPage({ params }: { params: Promise<{ projectId: string }> }) {
  const [projectId, setProjectId] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    params.then((value) => {
      if (active) setProjectId(value.projectId);
    });
    const client = getSupabaseBrowserClient();
    client.auth.getSession().then(({ data }) => {
      if (active) {
        setSession(data.session);
        setAuthLoaded(true);
      }
    }).catch(() => {
      if (active) {
        setError("Could not load your sign-in session.");
        setAuthLoaded(true);
      }
    });
    const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession);
        setAuthLoaded(true);
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [params]);

  useEffect(() => {
    if (!session || !projectId) return;
    let cancelled = false;
    const load = async () => {
      const client = getSupabaseBrowserClient();
      const { data, error: projectError } = await client
        .from("projects")
        .select("id,name")
        .eq("id", projectId)
        .maybeSingle();
      if (projectError || !data) throw new Error("Project not found or access denied.");
      const { data: membership, error: membershipError } = await client
        .from("project_members")
        .select("role")
        .eq("project_id", projectId)
        .eq("user_id", session.user.id)
        .maybeSingle();
      if (membershipError || !membership) throw new Error("You are not a member of this project.");
      if (!cancelled) setProject({ ...data, role: membership.role });
    };
    load().catch((cause: unknown) => {
      if (!cancelled) setError(cause instanceof Error ? cause.message : "Could not load project.");
    });
    return () => { cancelled = true; };
  }, [session, projectId]);

  if (!authLoaded) return <main className="loading-screen"><span className="loading-dot" />Loading your session…</main>;
  if (!session) {
    return <main className="loading-screen"><p>Sign in from the <Link href="/workspace">project workspace</Link> to review this project.</p></main>;
  }
  if (error) return <main className="loading-screen"><p>{error}</p><Link href="/workspace">Back to projects</Link></main>;
  if (!project || !projectId) return <main className="loading-screen"><span className="loading-dot" />Loading project permissions…</main>;

  return (
    <MigrationReviewWorkbench
      projectId={project.id}
      projectName={project.name}
      accessToken={session.access_token}
    />
  );
}
