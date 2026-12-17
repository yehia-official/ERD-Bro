"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { CollaborativeEditor } from "@/components/collaborative-editor";

type Project = { id: string; name: string; role: "owner" | "editor" | "viewer" };

export default function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const [projectId, setProjectId] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    params.then((value) => setProjectId(value.projectId));
    const client = getSupabaseBrowserClient();
    client.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = client.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, [params]);

  useEffect(() => {
    if (!session || !projectId) return;
    let cancelled = false;
    const load = async () => {
      const client = getSupabaseBrowserClient();
      const { data, error: projectError } = await client.from("projects").select("id,name").eq("id", projectId).maybeSingle();
      if (projectError || !data) throw new Error("Project not found or access denied.");
      const { data: membership, error: membershipError } = await client.from("project_members").select("role").eq("project_id", projectId).eq("user_id", session.user.id).maybeSingle();
      if (membershipError || !membership) throw new Error("You are not a member of this project.");
      if (!cancelled) setProject({ ...data, role: membership.role });
    };
    load().catch((cause: unknown) => {
      if (!cancelled) setError(cause instanceof Error ? cause.message : "Could not load project.");
    });
    return () => { cancelled = true; };
  }, [session, projectId]);

  if (!session) {
    return <main className="loading-screen"><p>Sign in from the <Link href="/workspace">project workspace</Link> to open this project.</p></main>;
  }
  if (error) return <main className="loading-screen"><p>{error}</p><Link href="/workspace">Back to projects</Link></main>;
  if (!project || !projectId) return <main className="loading-screen"><span className="loading-dot" />Loading project and permissions…</main>;

  return (
    <main className="project-workspace">
      <header className="workspace-topbar">
        <Link className="brand" href="/"><span className="brand-mark">E</span><span>ERD <b>Craft</b></span></Link>
        <div className="workspace-name"><span>PROJECT</span><b>{project.name}</b></div>
        <span className="role-pill">{project.role}</span>
        <Link className="review-nav-button" href={"/projects/" + project.id + "/review"}>Review schema changes ↗</Link>
        <Link className="ghost-button" href="/workspace">All projects</Link>
      </header>
      <CollaborativeEditor
        projectId={project.id}
        projectName={project.name}
        accessToken={session.access_token}
        userId={session.user.id}
        userEmail={session.user.email || "Collaborator"}
        role={project.role}
      />
    </main>
  );
}