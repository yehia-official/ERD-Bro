# ERD Craft — Practical Use Cases

ERD Craft is a lightweight visual modelling tool. These examples show the kinds of conversations a team can support with a diagram before implementing database migrations.

All schemas below are synthetic. Do not import production table names, personal information, credentials, or confidential business logic into a public share URL.

## 1. E-commerce order flow

Start with the runnable fixture at [examples/ecommerce-schema.sql](../examples/ecommerce-schema.sql). It models customers, products, purchases, and purchase items.

```mermaid
erDiagram
    CUSTOMER ||--o{ PURCHASE : places
    PURCHASE ||--|{ PURCHASE_ITEM : contains
    PRODUCT ||--o{ PURCHASE_ITEM : appears_in
```

Questions this diagram helps a team discuss:

- Can a purchase contain multiple products without duplicating product data?
- Where should quantity and purchase-time unit price live?
- Which records should be retained when a customer account is deactivated?

Try importing the fixture, inspecting the inferred links, exporting SQL/JSON/PNG, and reopening the generated share URL in another tab.

## 2. Learning management system

A course platform commonly needs to distinguish course membership from lesson progress.

```mermaid
erDiagram
    STUDENT ||--o{ ENROLLMENT : joins
    COURSE ||--o{ ENROLLMENT : has
    COURSE ||--o{ LESSON : contains
    STUDENT ||--o{ LESSON_PROGRESS : tracks
    LESSON ||--o{ LESSON_PROGRESS : records
```

A useful review focuses on the ENROLLMENT join table, uniqueness of a student/course pair, and whether progress belongs to a student and a lesson rather than to a course-wide counter.

## 3. SaaS subscription billing

A subscription system separates the account, the plan catalogue, the active subscription, and the invoices produced over time.

```mermaid
erDiagram
    ACCOUNT ||--o{ USER : contains
    ACCOUNT ||--o{ SUBSCRIPTION : owns
    PLAN ||--o{ SUBSCRIPTION : prices
    SUBSCRIPTION ||--o{ INVOICE : generates
```

Review questions include plan changes, invoice history, ownership boundaries, and whether a subscription snapshot should preserve the pricing terms that applied when an invoice was issued.

## Using the local-first workspace

The editor's workbench provides four practical views around the diagram:

- **Schema Code** accepts supported `CREATE TABLE` statements, shows source line numbers, and can replace the current canvas after confirmation.
- **Assistant** reviews a short product brief with deterministic keyword rules and reports local structural checks. It does not call a generative AI service.
- **Data Explorer** lists existing tables and displays synthetic sample rows for inspection. It does not connect to a database or write records.
- **SQL Output** generates PostgreSQL, MySQL 8, or SQLite DDL from the current diagram. It is a preview and download path, not a live migration runner.

The right-side health score is a heuristic review signal based on primary-key coverage, mapped links, many-to-many modeling notes, and cycle detection. It is not a guarantee of query performance, security, or production readiness.

Share URLs still encode the entire schema snapshot. They do not provide live multi-user editing, team permissions, or server-side storage.

## Editing relationship columns

Select a relationship on the canvas to edit its label and cardinality. For 1:M and 1:1 relationships, the editor also lets you map one or more parent columns to child-side foreign-key columns. Composite mappings are saved with the schema and are used by SQL export.

A missing mapping is allowed for a visual-only relationship, but the SQL exporter will not guess which columns to create. Field-type mismatches are shown as warnings; review compatible database types before applying generated SQL. A 1:1 mapped relationship adds uniqueness to the child-side mapping. A many-to-many line is conceptual and should be implemented with a junction table.

## Current import/export boundaries

The importer supports common `CREATE TABLE` statements, quoted identifiers, type precision with nested commas, inline and table-level primary/unique/foreign-key constraints, composite key mappings, and references to tables declared later in a file.

It is not a full PostgreSQL/MySQL/SQLite grammar. It does not currently interpret `ALTER TABLE`, migrations, stored procedures, triggers, check expressions, generated-column expressions, or vendor-specific DDL. Defaults and nullability clauses are not currently retained in the field model. Review every import before relying on it.

The SQL exporter preserves composite `UNIQUE` constraints as grouped constraints. It maps `SERIAL` and `UUID` to dialect-appropriate types for PostgreSQL, MySQL 8, and SQLite. A mapped 1:1 relationship produces a foreign key plus a unique constraint on the child-side columns. A many-to-many line is not exported as a direct foreign key; the exporter adds a note that a junction table is required.

The exporter includes real `FOREIGN KEY` constraints when a relationship has an explicit field mapping (or a supported unambiguous field-name mapping). PostgreSQL and MySQL constraints are emitted after all table definitions, allowing a referenced table to appear later in the source file. A manually drawn line without field mapping is kept as a visual relationship and is not converted into a guessed database constraint.

Share URLs encode the schema itself. Anyone who receives a link can inspect its contents, so share synthetic examples only.