"use client";

import Link from "next/link";
import { useState } from "react";
import type { MigrationReview, ReviewFinding, ReviewSeverity, SchemaChange, TableChange } from "@/lib/migration-review";

const exampleBaseline = [
  "CREATE TABLE public.customers (",
  "  id UUID PRIMARY KEY,",
  "  email VARCHAR(255) NOT NULL UNIQUE,",
  "  full_name TEXT,",
  "  created_at TIMESTAMPTZ NOT NULL DEFAULT now()",
  ");",
  "",
  "CREATE TABLE public.orders (",
  "  id UUID PRIMARY KEY,",
  "  customer_id UUID NOT NULL REFERENCES public.customers(id),",
  "  total_cents INTEGER NOT NULL",
  ");",
  "",
  "CREATE INDEX idx_orders_customer_id ON public.orders(customer_id);"
].join("\n");

const exampleMigration = [
  "-- One compatible change, one potentially breaking change, and one destructive change.",
  "ALTER TABLE public.customers ADD COLUMN phone TEXT;",
  "ALTER TABLE public.customers ALTER COLUMN email TYPE VARCHAR(80);",
  "ALTER TABLE public.orders DROP COLUMN total_cents;"
].join("\n");

const severityLabels: Record<ReviewSeverity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  info: "Info",
  manual: "Manual review"
};

const verdictLabels: Record<MigrationReview["verdict"], string> = {
  "high-risk": "High-risk migration",
  "review-required": "Engineering review required",
  "review-recommended": "Review recommended",
  "manual-review": "Manual review required",
  "no-high-risk-detected": "No high-risk rule detected"
};

function ChangeBadge({ kind }: { kind: SchemaChange["kind"] }) {
  const labels = { added: "ADDED", removed: "REMOVED", modified: "CHANGED" };
  return <span className={"change-badge " + kind}>{labels[kind]}</span>;
}

function FindingCard({ finding }: { finding: ReviewFinding }) {
  return (
    <article className={"finding-card severity-" + finding.severity}>
      <div className="finding-meta">
        <span className={"severity-badge " + finding.severity}>{severityLabels[finding.severity]}</span>
        <span>LINE {finding.line}</span>
        <code>{finding.code}</code>
      </div>
      <h3>{finding.title}</h3>
      <p>{finding.message}</p>
      {finding.statement && <pre><code>{finding.statement}</code></pre>}
    </article>
  );
}

function TableDiff({ change }: { change: TableChange }) {
  return (
    <article className="diff-table-card">
      <div className="diff-table-heading">
        <div><span className="diff-table-icon">▦</span><b>{change.table}</b></div>
        <ChangeBadge kind={change.kind} />
      </div>
      {change.columns.length > 0 && (
        <div className="diff-column-list">
          {change.columns.map((column, index) => (
            <div className="diff-column-row" key={column.name + "-" + index}>
              <div className="diff-column-main">
                <ChangeBadge kind={column.kind} />
                <b>{column.name}</b>
              </div>
              <div className="diff-column-details">
                {column.details.map((detail) => <span key={detail}>{detail}</span>)}
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

export function MigrationReviewWorkbench({
  projectId,
  projectName,
  accessToken
}: {
  projectId: string;
  projectName: string;
  accessToken: string;
}) {
  const [baselineSql, setBaselineSql] = useState(exampleBaseline);
  const [migrationSql, setMigrationSql] = useState(exampleMigration);
  const [review, setReview] = useState<MigrationReview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function runReview() {
    setBusy(true);
    setError("");
    setReview(null);
    try {
      const response = await fetch("/api/projects/" + projectId + "/migration-review", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + accessToken
        },
        body: JSON.stringify({ baselineSql, migrationSql })
      });
      const payload = await response.json() as { review?: MigrationReview; error?: string };
      if (!response.ok || !payload.review) throw new Error(payload.error || "The migration review could not be completed.");
      setReview(payload.review);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The migration review could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  function restoreExample() {
    setBaselineSql(exampleBaseline);
    setMigrationSql(exampleMigration);
    setReview(null);
    setError("");
  }

  return (
    <main className="review-page">
      <header className="review-topbar">
        <Link className="brand" href="/"><span className="brand-mark">E</span><span>ERD <b>Craft</b></span></Link>
        <div className="review-project-name"><span>SCHEMA CHANGE REVIEW</span><b>{projectName}</b></div>
        <Link className="ghost-button" href={"/projects/" + projectId}>Back to workspace</Link>
      </header>

      <div className="review-content">
        <section className="review-intro">
          <div className="review-eyebrow"><i /> DATABASE CHANGE INTELLIGENCE · POSTGRESQL</div>
          <h1>Know what your migration <span>changes before it ships.</span></h1>
          <p>Compare a current schema snapshot with a proposed migration. Review the visual diff, spot destructive changes, and catch compatibility risks before anyone runs SQL.</p>
          <div className="review-safety-note"><span>◆</span> Static analysis only. No database connection, SQL execution, or AI provider call.</div>
        </section>

        <section className="review-input-grid">
          <article className="review-input-card">
            <div className="review-input-heading">
              <div><span>01 / BASELINE</span><h2>Current schema</h2></div>
              <b>CREATE TABLE</b>
            </div>
            <p>Paste the current PostgreSQL schema snapshot. Include the tables and indexes that exist today.</p>
            <textarea
              aria-label="Current schema SQL"
              spellCheck={false}
              maxLength={100000}
              value={baselineSql}
              onChange={(event) => setBaselineSql(event.target.value)}
            />
            <div className="review-input-foot"><span>Before state</span><span>{baselineSql.length.toLocaleString()} / 100,000 chars</span></div>
          </article>

          <article className="review-input-card">
            <div className="review-input-heading">
              <div><span>02 / PROPOSED CHANGE</span><h2>Migration SQL</h2></div>
              <b>ALTER TABLE</b>
            </div>
            <p>Paste the migration you plan to apply. Statements are reviewed in their written order.</p>
            <textarea
              aria-label="Proposed migration SQL"
              spellCheck={false}
              maxLength={100000}
              value={migrationSql}
              onChange={(event) => setMigrationSql(event.target.value)}
            />
            <div className="review-input-foot"><span>After state</span><span>{migrationSql.length.toLocaleString()} / 100,000 chars</span></div>
          </article>
        </section>

        <div className="review-actions">
          <button className="review-run-button" onClick={runReview} disabled={busy || !baselineSql.trim() || !migrationSql.trim()}>
            {busy ? "Reviewing migration…" : "Run migration review"}
            <span>↗</span>
          </button>
          <button className="review-reset-button" onClick={restoreExample} disabled={busy}>Restore example</button>
          <span>PostgreSQL DDL subset · Up to 100 KB per input</span>
        </div>

        {error && <div className="review-error" role="alert">{error}</div>}

        {review && (
          <section className="review-results" aria-live="polite">
            <div className="review-results-header">
              <div>
                <div className="review-eyebrow">ANALYSIS COMPLETE</div>
                <h2>Migration review</h2>
                <p>{review.summary.findings} rule-based finding(s) · Score is a review signal, not a safety certification.</p>
              </div>
              <div className={"verdict-panel verdict-" + review.verdict}>
                <span>REVIEW VERDICT</span>
                <b>{verdictLabels[review.verdict]}</b>
                <div className="risk-meter"><i style={{ width: review.score + "%" }} /></div>
                <small>Risk signal: {review.score}/100</small>
              </div>
            </div>

            <div className="review-stat-grid">
              <div><b>{review.summary.tablesAdded}</b><span>Tables added</span></div>
              <div><b>{review.summary.tablesRemoved}</b><span>Tables removed</span></div>
              <div><b>{review.summary.columnsAdded}</b><span>Columns added</span></div>
              <div><b>{review.summary.columnsRemoved}</b><span>Columns removed</span></div>
              <div><b>{review.summary.columnsModified}</b><span>Columns changed</span></div>
              <div><b>{review.summary.findings}</b><span>Total findings</span></div>
            </div>

            <div className="review-results-grid">
              <section className="review-result-section">
                <div className="review-section-heading"><div><span>STRUCTURAL COMPARISON</span><h3>Visual schema diff</h3></div><small>{review.changes.length} table(s) changed</small></div>
                {review.changes.length === 0 && <div className="review-empty">No table or column structure changed in the supported SQL subset.</div>}
                <div className="diff-table-list">{review.changes.map((change, index) => <TableDiff key={change.table + "-" + index} change={change} />)}</div>
                {review.indexChanges.length > 0 && (
                  <div className="diff-index-list">
                    <b>Index changes</b>
                    {review.indexChanges.map((change) => (
                      <div key={change.name}><ChangeBadge kind={change.kind} /><span>{change.name}</span><small>{change.details.join(" · ")}</small></div>
                    ))}
                  </div>
                )}
              </section>

              <section className="review-result-section">
                <div className="review-section-heading"><div><span>DETERMINISTIC RULES</span><h3>Risk findings</h3></div><small>{review.findings.length} finding(s)</small></div>
                {review.findings.length === 0 && <div className="review-empty">No configured risk rules were triggered. This is not proof that the migration is safe.</div>}
                <div className="finding-list">{review.findings.map((finding) => <FindingCard key={finding.id} finding={finding} />)}</div>
              </section>
            </div>

            <section className="review-limitations">
              <div><span>READ THIS BEFORE DEPLOYMENT</span><b>What this review cannot prove</b></div>
              <ul>{review.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}</ul>
            </section>
          </section>
        )}

        <footer className="review-footer">
          <span>ERD CRAFT · CHANGE INTELLIGENCE</span>
          <span>SQL is analyzed in memory and is never executed.</span>
          <Link href={"/projects/" + projectId}>Return to collaborative schema</Link>
        </footer>
      </div>
    </main>
  );
}
