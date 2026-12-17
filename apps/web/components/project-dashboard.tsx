"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

type Project = { id: string; name: string; created_at: string };

export function ProjectDashboard() {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [projectName, setProjectName] = useState("New database project");
  const [projects, setProjects] = useState<Project[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [configured, setConfigured] = useState(true);

  useEffect(() => {
    let client;
    try {
      client = getSupabaseBrowserClient();
    } catch (error) {
      setConfigured(false);
      setNotice(error instanceof Error ? error.message : "Supabase is not configured.");
      return;
    }

    client.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = client.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.access_token) {
      setProjects([]);
      return;
    }
    let cancelled = false;
    fetch("/api/projects", {
      headers: { Authorization: "Bearer " + session.access_token },
      cache: "no-store"
    })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not load projects.");
        if (!cancelled) setProjects(body.projects as Project[]);
      })
      .catch((error: unknown) => {
        if (!cancelled) setNotice(error instanceof Error ? error.message : "Could not load projects.");
      });
    return () => { cancelled = true; };
  }, [session]);

  async function sendSignInLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configured) return;
    setBusy(true);
    setNotice("");
    try {
      const client = getSupabaseBrowserClient();
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin }
      });
      if (error) throw error;
      setNotice("Check your inbox for a sign-in link. The link returns you to this workspace.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not send the sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token
        },
        body: JSON.stringify({ name: projectName })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not create project.");
      window.location.assign("/projects/" + body.project.id);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not create project.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="dashboard-shell">
      <header className="topbar">
        <Link className="brand" href="/"><span className="brand-mark">E</span><span>ERD <b>Craft</b></span></Link>
        <span className="topbar-caption">DATABASE DESIGN · LIVE WORKSPACES</span>
        {session ? (
          <button className="ghost-button" onClick={() => getSupabaseBrowserClient().auth.signOut()}>Sign out</button>
        ) : <span className="auth-chip">No account required for the legacy editor</span>}
      </header>

      <section className="hero-section">
        <div className="eyebrow"><i /> THE SCHEMA ARCHITECT WORKSPACE</div>
        <h1>Design together.<br /><span>Build with confidence.</span></h1>
        <p className="hero-copy">A typed schema workspace with AI-assisted modeling, durable project storage, and real-time multi-user editing.</p>
      </section>

      {!session ? (
        <section className="auth-panel">
          <div className="panel-kicker">YOUR WORKSPACE</div>
          <h2>Sign in to continue</h2>
          <p>Use a secure email link. Projects are private and protected by database-level membership policies.</p>
          <form onSubmit={sendSignInLink} className="inline-form">
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" />
            <button className="primary-button" disabled={busy || !configured}>{busy ? "Sending…" : "Send sign-in link"}</button>
          </form>
          {!configured && <p className="setup-note">Configure the Supabase variables in .env.local, then restart the web app.</p>}
          <div className="secure-note"><span>✓</span> No password stored by ERD Craft · Supabase Auth</div>
        </section>
      ) : (
        <section className="projects-section">
          <div className="section-heading">
            <div><div className="panel-kicker">YOUR PROJECTS</div><h2>Pick up where you left off</h2></div>
            <span className="account-label">{session.user.email}</span>
          </div>
          <form className="create-project-form" onSubmit={createProject}>
            <input value={projectName} onChange={(event) => setProjectName(event.target.value)} minLength={2} maxLength={80} required aria-label="New project name" />
            <button className="primary-button" disabled={busy}>{busy ? "Creating…" : "+ New project"}</button>
          </form>
          <div className="project-grid">
            {projects.map((project) => (
              <Link className="project-card" href={"/projects/" + project.id} key={project.id}>
                <div className="project-icon">▦</div>
                <div><b>{project.name}</b><small>Open collaborative schema →</small></div>
              </Link>
            ))}
            {projects.length === 0 && <div className="empty-projects">No projects yet. Create the first workspace above.</div>}
          </div>
        </section>
      )}

      {notice && <p className="notice" role="status">{notice}</p>}
      <footer className="page-footer"><span>ERD Craft Cloud Workspace</span><a href="https://erd-craft.vercel.app/editor.html">Open the no-account browser editor ↗</a></footer>
    </main>
  );
}