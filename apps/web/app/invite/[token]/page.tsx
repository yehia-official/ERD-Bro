"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

export default function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const [token, setToken] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [acceptedProject, setAcceptedProject] = useState("");

  useEffect(() => {
    params.then((value) => setToken(value.token));
    const client = getSupabaseBrowserClient();
    client.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = client.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, [params]);

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const { error } = await getSupabaseBrowserClient().auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.href }
      });
      if (error) throw error;
      setNotice("Check your email, then reopen this invitation with the same address.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not send sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  async function accept() {
    if (!session) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/invitations/accept", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token
        },
        body: JSON.stringify({ token })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Invitation could not be accepted.");
      setAcceptedProject(body.projectId as string);
      setNotice("Invitation accepted. You now have access to the project.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Invitation could not be accepted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="invite-shell">
      <section className="invite-card">
        <span className="brand-mark">E</span>
        <div className="panel-kicker">PROJECT INVITATION</div>
        <h1>Join the schema workspace</h1>
        <p>Sign in with the email address this invitation was sent to. Invitation tokens expire after seven days and can only be used by the invited email.</p>
        {acceptedProject ? (
          <Link className="primary-button invite-continue" href={"/projects/" + acceptedProject}>Open project →</Link>
        ) : session ? (
          <div className="invite-session">
            <p>Signed in as <b>{session.user.email}</b></p>
            <button className="primary-button" onClick={accept} disabled={busy || !token}>{busy ? "Accepting…" : "Accept invitation"}</button>
          </div>
        ) : (
          <form className="invite-form" onSubmit={sendLink}>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Invited email address" required />
            <button className="primary-button" disabled={busy}>{busy ? "Sending…" : "Email me a sign-in link"}</button>
          </form>
        )}
        {notice && <p className="notice" role="status">{notice}</p>}
        <Link href="/" className="invite-back">Back to ERD Craft</Link>
      </section>
    </main>
  );
}