import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewMigration } from "./migration-review";

const baseline = [
  "CREATE TABLE public.customers (",
  "  id UUID PRIMARY KEY,",
  "  email VARCHAR(255) NOT NULL UNIQUE,",
  "  full_name TEXT,",
  "  created_at TIMESTAMPTZ NOT NULL DEFAULT now()",
  ");",
  "CREATE TABLE public.orders (",
  "  id UUID PRIMARY KEY,",
  "  customer_id UUID NOT NULL REFERENCES public.customers(id),",
  "  total_cents INTEGER NOT NULL",
  ");",
  "CREATE INDEX idx_orders_customer_id ON public.orders(customer_id);"
].join("\n");

test("reports a nullable column addition as low risk and includes it in the visual diff", () => {
  const report = reviewMigration(baseline, "ALTER TABLE public.customers ADD COLUMN phone TEXT;");
  assert.equal(report.verdict, "no-high-risk-detected");
  assert.equal(report.summary.columnsAdded, 1);
  assert.equal(report.findings[0]?.code, "column_added");
  assert.equal(report.changes.find((change) => change.table === "public.customers")?.columns[0]?.name, "phone");
});

test("flags a dropped column as critical data loss", () => {
  const report = reviewMigration(baseline, "ALTER TABLE public.orders DROP COLUMN total_cents;");
  assert.equal(report.verdict, "high-risk");
  assert.equal(report.summary.columnsRemoved, 1);
  assert.equal(report.findings[0]?.severity, "critical");
  assert.equal(report.findings[0]?.code, "column_dropped");
});

test("detects a narrowing varchar conversion", () => {
  const report = reviewMigration(baseline, "ALTER TABLE public.customers ALTER COLUMN email TYPE VARCHAR(80);");
  assert.equal(report.verdict, "review-required");
  assert.equal(report.findings[0]?.severity, "high");
  assert.match(report.findings[0]?.message || "", /truncate|reject/i);
  assert.equal(report.summary.columnsModified, 1);
});

test("flags NOT NULL enforcement because existing rows may contain nulls", () => {
  const report = reviewMigration(baseline, "ALTER TABLE public.customers ALTER COLUMN full_name SET NOT NULL;");
  assert.equal(report.verdict, "review-required");
  assert.equal(report.findings[0]?.code, "not_null_enforced");
  assert.match(report.findings[0]?.message || "", /NULL/);
});

test("treats renames as compatibility risks and surfaces the before/after column diff", () => {
  const report = reviewMigration(baseline, "ALTER TABLE public.customers RENAME COLUMN full_name TO display_name;");
  assert.equal(report.verdict, "review-required");
  assert.ok(report.findings.some((finding) => finding.code === "column_renamed"));
  const changes = report.changes.find((change) => change.table === "public.customers")?.columns || [];
  assert.ok(changes.some((change) => change.kind === "added" && change.name === "display_name"));
  assert.ok(changes.some((change) => change.kind === "removed" && change.name === "full_name"));
});

test("tracks a newly added foreign key and warns that existing values need validation", () => {
  const report = reviewMigration(baseline, [
    "ALTER TABLE public.orders",
    "ADD CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES public.customers(id);"
  ].join(" "));
  assert.equal(report.verdict, "review-required");
  assert.ok(report.findings.some((finding) => finding.code === "foreign_key_added"));
  assert.ok(report.changes.some((change) => change.table === "public.orders" && change.columns.some((column) => column.name === "Foreign key")));
});

test("tracks non-unique index addition without treating it as a schema break", () => {
  const report = reviewMigration(baseline, "CREATE INDEX idx_customers_email ON public.customers(email);");
  assert.equal(report.verdict, "no-high-risk-detected");
  assert.deepEqual(report.indexChanges, [{
    kind: "added",
    name: "idx_customers_email",
    details: ["Non-unique", "public.customers(email)"]
  }]);
});

test("reports unsupported migration operations for manual review instead of ignoring them", () => {
  const report = reviewMigration(baseline, "ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;");
  assert.equal(report.verdict, "manual-review");
  assert.equal(report.summary.manual, 1);
  assert.equal(report.findings[0]?.code, "statement_parse_error");
  assert.match(report.findings[0]?.message || "", /Unsupported ALTER TABLE operation/);
});

test("handles comments and semicolons inside quoted SQL values", () => {
  const report = reviewMigration(
    "CREATE TABLE notes (id UUID PRIMARY KEY, body TEXT DEFAULT 'keep; -- this text');",
    "ALTER TABLE notes ADD COLUMN label TEXT DEFAULT 'phase; two'; -- safe comment\n"
  );
  assert.equal(report.summary.columnsAdded, 1);
  assert.equal(report.verdict, "no-high-risk-detected");
});

test("flags table drops and truncation as critical destructive operations", () => {
  const dropped = reviewMigration(baseline, "DROP TABLE public.orders;");
  assert.equal(dropped.verdict, "high-risk");
  assert.equal(dropped.summary.tablesRemoved, 1);
  const truncated = reviewMigration(baseline, "TRUNCATE TABLE public.orders;");
  assert.equal(truncated.verdict, "high-risk");
  assert.equal(truncated.findings[0]?.code, "table_truncated");
});

test("rejects unsupported or empty baseline snapshots and oversized inputs", () => {
  assert.throws(() => reviewMigration("SELECT * FROM customers;", "ALTER TABLE customers ADD COLUMN phone TEXT;"), /baseline supports/i);
  assert.throws(() => reviewMigration(baseline, " "), /proposed migration/i);
  assert.throws(() => reviewMigration("x".repeat(100_001), "ALTER TABLE customers ADD COLUMN phone TEXT;"), /100 KB/i);
});
