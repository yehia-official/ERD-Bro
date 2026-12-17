# Schema Change Review

ERD Craft's first schema-change review workflow is a deterministic, non-executing PostgreSQL DDL analyzer.

## Workflow

1. Open a project and choose **Review schema changes**.
2. Paste the current schema snapshot (supported CREATE TABLE and CREATE [UNIQUE] INDEX statements).
3. Paste the proposed migration SQL.
4. Run the review to see the structural diff and rule-based findings.

The review endpoint requires a valid Supabase access token and membership in the requested project. It does not write a review record, mutate the collaborative Yjs document, call an AI provider, connect to a database, or execute SQL.

## Supported PostgreSQL statements

Baseline snapshot:
- CREATE TABLE, including common column declarations, PRIMARY KEY, UNIQUE, inline REFERENCES, and table-level FOREIGN KEY.
- CREATE INDEX and CREATE UNIQUE INDEX.

Migration:
- CREATE TABLE / DROP TABLE.
- ALTER TABLE ... ADD [COLUMN], DROP [COLUMN], RENAME COLUMN, and RENAME TO.
- ALTER COLUMN ... TYPE, SET NOT NULL, DROP NOT NULL, SET DEFAULT, and DROP DEFAULT.
- ADD CONSTRAINT for foreign keys, unique keys, and primary keys; DROP CONSTRAINT.
- CREATE INDEX / CREATE UNIQUE INDEX and DROP INDEX.
- TRUNCATE is detected as a destructive data operation.
- INSERT, UPDATE, DELETE, and MERGE are flagged for manual data-migration review.
- Transaction boundary statements (BEGIN, COMMIT, ROLLBACK, SAVEPOINT, RELEASE) are ignored by the structural simulator.

Statements are processed in migration order. Unsupported syntax and parse errors are findings rather than silently ignored behavior.

## Risk rules

| Change | Finding |
| --- | --- |
| DROP TABLE, DROP COLUMN, TRUNCATE | Critical: destructive or data-losing operation |
| Narrowing a known VARCHAR length or integer type | High: existing values may be rejected or truncated |
| SET NOT NULL | High: existing null rows can make the migration fail |
| Required column without a default | High: existing rows have no value |
| Table/column rename | High: application queries and generated clients may break |
| Add a foreign key | High: existing orphan rows can make validation fail |
| Add a unique key/index | Medium: existing duplicates may make the migration fail |
| Remove a foreign key or index | Medium: integrity or query performance may change |
| Add nullable column / change default | Informational: review application reads and writes |

A finding is a deterministic prompt for engineering review, not a prediction that the migration will succeed or fail on a particular production dataset.

## Important boundaries

- **PostgreSQL DDL subset:** not a full SQL grammar, query planner, or PostgreSQL-version-aware execution simulator.
- **No database introspection:** baseline SQL must be supplied by the project member. A later integration can fetch a read-only catalog snapshot from a configured database.
- **No row-level validation:** the analyzer cannot inspect nulls, duplicates, orphaned foreign keys, actual row counts, locks, table rewrites, replication lag, or backup state.
- **No deployment action:** the analyzer never executes SQL and never applies a migration.
- **Unknown is not safe:** unsupported SQL is flagged for manual review. If no rule is triggered, the result says only **No high-risk rule detected** — never "safe to deploy".

Before production use, compare against a real database snapshot, inspect the full migration and its rollback plan, and validate it against a representative staging copy.
