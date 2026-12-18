<div align="center">

# ERD Craft

### Design schemas visually. Generate with AI. Collaborate in real time.

**ERD Craft combines a modern TypeScript application with a preserved lightweight browser editor: a validated schema engine, secure AI-assisted modeling, and multi-user collaboration.**

[![Open ERD Craft](https://img.shields.io/badge/Product-Open%20ERD%20Craft-7DD87D?style=for-the-badge)](https://erd-craft.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-Modern%20workspace-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111111)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict%20application-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth%20%26%20data-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![Yjs](https://img.shields.io/badge/Yjs-Collaboration-FCC624)](https://docs.yjs.dev/)
[![Hocuspocus](https://img.shields.io/badge/Hocuspocus-Realtime%20sync-6B55D8)](https://tiptap.dev/docs/hocuspocus/introduction)

[Open the product](https://erd-craft.vercel.app/) · [Legacy browser editor](https://erd-craft.vercel.app/editor.html) · [Guided demo](#-guided-demo-e-commerce-schema) · [Features](#-design-without-fighting-the-canvas) · [Use cases](docs/use-cases.md) · [Run locally](#-run-locally)

</div>

---

## 
<p align="center">
  <img src="assets/readme-hero.svg" alt="ERD Craft schema design workflow" width="100%" />
</p>

See the structure, not just the SQL.

Database design often starts in text — table definitions, keys, and relationship statements — while the design conversation happens visually. ERD Craft brings those two views together, and now supports two ways to work:

- **Legacy browser editor:** a no-account static editor at /editor.html, including visual modeling, validated SQL import/export, local autosave, and snapshot links.
- **Modern platform:** a Next.js + React + TypeScript workspace with project accounts, server-side OpenAI schema proposals, Supabase-backed access control, and Yjs/Hocuspocus live collaboration.

The modern web app now opens on a product landing page that explains both workflows. The authenticated project dashboard lives at `/workspace`, and individual collaborative projects live under `/projects/:projectId`. The legacy no-account browser editor remains available separately at `/editor.html`. In the modern collaborative workspace, members can select tables and relationships to edit names, column definitions, cardinality, and explicit parent-to-child column mappings; changes are synchronized through the shared Yjs document.

## ✦ From schema to shareable diagram

```mermaid
flowchart LR
    A["Start with a blank canvas"] --> B["Add tables and fields"]
    C["Import CREATE TABLE SQL"] --> D["Build the visual schema"]
    B --> D
    D --> E["Connect relationships"]
    E --> F["Arrange, search, annotate"]
    F --> G["Export SQL / PNG / JSON"]
    F --> H["Share schema in a URL"]
```

## 🎬 Guided demo: e-commerce schema

Try a realistic four-table example without using production data.

1. Open the [live editor](https://erd-craft.vercel.app/editor.html).
2. Open **Import SQL** in the toolbar.
3. Paste the contents of the [e-commerce SQL fixture](examples/ecommerce-schema.sql).
4. Import the schema and inspect the inferred customer, purchase, and product relationships.
5. Try SQL, JSON, and PNG export, then create a share URL and open it in a fresh tab.

The example is synthetic and intentionally small. It demonstrates the editor's current SQL import path, not a prescribed production e-commerce data model.

### Real browser screenshots and recording

The [browser regression workflow](https://github.com/yehia-official/ERD-Craft/actions/workflows/ci.yml) runs the editor in Chromium, imports the same example, and saves screenshots plus a WebM recording as the **erd-craft-browser-demo** workflow artifact. Open a successful workflow run and download its artifact to inspect the actual rendered editor — these are browser captures, not mockups.

## Design without fighting the canvas

| Capability | What it helps you do |
| --- | --- |
| **Visual table editor** | Add, move, and arrange entities on a large canvas. |
| **Field metadata** | Mark primary keys, foreign keys, unique fields, and indexes. |
| **Relationship editor** | Set 1:M, 1:1, or M:M cardinality, map parent columns to child foreign-key columns, and review type mismatches before SQL export. |
| **SQL import** | Turn supported `CREATE TABLE` statements into a starting diagram. |
| **SQL export** | Generate `CREATE TABLE` statements from the visual model. |
| **PNG export** | Share a visual snapshot with a teammate or in a design review. |
| **JSON export** | Save a structured representation of the schema. |
| **Shareable URLs** | Encode a schema into a link that another person can open. |
| **Undo / redo** | Experiment with layout and relationships more safely. |
| **Search + minimap** | Navigate larger diagrams and locate tables or fields. |
| **Sticky notes** | Keep design context and reminders beside the schema. |
| **Local schema brief** | Get entity and modeling suggestions from simple, deterministic domain rules. |
| **Schema health checks** | Review primary-key coverage, mapped relationships, many-to-many notes, and graph cycles. |
| **Data Explorer** | Browse tables and fields, then preview synthetic records generated locally. |
| **SQL / DDL workbench** | Edit supported CREATE TABLE SQL, sync it to the diagram, and preview PostgreSQL, MySQL, or SQLite output. |
| **Local auto-save** | Keep work in the current browser using local storage. |

## Local-first workspace

The editor is arranged as a workbench around the same schema model: a schema source editor and brief assistant on the left, the interactive ERD canvas in the center, and a minimap, health summary, and DDL preview on the right.

| Workspace tool | Actual behavior |
| --- | --- |
| **Schema Copilot** | Rule-based local brief analysis and structural recommendations. No generative AI provider is connected in this release. |
| **Visual Analyzer** | Heuristic checks for missing primary keys, unmapped relationships, many-to-many modeling notes, and directed graph cycles. The score is a review aid, not a database certification. |
| **Data Explorer** | Navigate existing tables and preview synthetic rows in the browser. Mock records are not persisted, inserted into a database, or sent over the network. Password-, token-, secret-, and credential-like fields are redacted in previews. |
| **SQL / Code Gen** | Edit supported CREATE TABLE statements and replace the current diagram after confirmation; refresh SQL from the current model. |
| **SQL Output** | Generate and download PostgreSQL, MySQL 8, or SQLite DDL. It does not connect to a database or execute migrations. |
| **Share Schema** | Create a portable URL containing the schema snapshot. This is link-based sharing, not live multi-user collaboration. |

## Schema change review

The modern project workspace now includes a first **Visual Schema Diff + Migration Safety Review** workflow. Open a project and choose **Review schema changes** to compare a current PostgreSQL DDL snapshot with a proposed migration.

- Structural diff for tables, columns, and indexes.
- Deterministic findings for destructive drops, risky type narrowing, required-column additions, NOT NULL enforcement, renames, and foreign-key validation.
- Unsupported SQL is surfaced for manual review rather than silently treated as safe.
- The analysis is authenticated by project membership and runs without executing SQL or calling an AI provider.

This is an initial PostgreSQL DDL subset, not live database introspection or a full migration simulator. It cannot inspect production rows, lock behavior, query plans, table rewrite cost, or rollback readiness. **No high-risk rule detected** does not mean a migration is safe to deploy. See [Schema Change Review](docs/schema-change-review.md) for supported statements and limitations.

## Modern platform architecture

The repository now contains a separate modern application and a dedicated real-time collaboration process. The legacy static editor is retained as a compatibility path.

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Web application | Next.js 16.5.2 · React 19.3.1 · TypeScript 6.0.3 | Authenticated project dashboard, schema workspace, API routes, typed client components. |
| Visual graph | `@xyflow/react` 13.0.3 | Table nodes, relationship edges, graph editing, minimap, and viewport controls. |
| AI backend | OpenAI Node SDK 7.76.0 · Responses API · Structured Outputs | Propose a normalized schema through a server-only API route; users review it before applying it. |
| Identity and authorization | Supabase Auth · PostgreSQL RLS | Email-link authentication, project roles, owner/editor/viewer access, and invitations. |
| Live collaboration | Yjs 13.6.27 · Hocuspocus 4.7.1 | CRDT-based shared documents, live awareness/presence, read-only viewers, and WebSocket synchronization. |
| Durable collaboration state | PostgreSQL | Persist binary Yjs updates using a dedicated, least-privilege database role. |

### AI request path

1. The browser sends a short brief and a bounded, sanitized schema summary to the Next.js API.
2. The server validates the Supabase access token and project membership.
3. A database-backed per-user quota is consumed before calling the provider.
4. The OpenAI key stays on the server. The Responses API returns a strict JSON-schema proposal.
5. Zod checks table names, fields, relationship targets, and mapped columns.
6. The user reviews the proposal and explicitly chooses whether to replace the shared diagram.

The AI endpoint does not execute SQL, connect to a production database, or apply changes automatically. The schema context sent to OpenAI contains table/field metadata and relationships, not row data. Review the model/provider privacy terms before sending confidential schema designs.

### Collaboration request path

- Each project has a separate Yjs document named `project:<uuid>`.
- Hocuspocus validates the Supabase JWT and current project membership on connect.
- Viewer-role connections are read-only; edit messages re-check membership.
- Yjs updates are stored as binary state in PostgreSQL so concurrent edits converge instead of overwriting whole JSON snapshots.
- Awareness broadcasts online collaborators and presence. It is not a substitute for authorization.
- The collaboration process uses a dedicated PostgreSQL role limited to the collaboration state table, not the database owner.

This is live multi-user collaboration code, but it is not online in production until Supabase, OpenAI, the database role, and a persistent WebSocket host are configured.

### Set up the modern platform

See [Modern platform setup](docs/modern-platform-setup.md) for environment variables, Supabase migration, local development, deployment boundaries, and operational checks.

## Schema engine and SQL boundaries

The editor uses a small, dependency-free schema core shared by SQL import, JSON loading, local restore, and SQL export.

### Import support

The current importer handles common `CREATE TABLE` definitions, including quoted identifiers, nested type parameters such as `DECIMAL(10, 2)`, inline and table-level primary keys, single-column and composite unique constraints, inline and table-level foreign keys, composite key mappings, and references to tables declared later in the file.

This is a focused schema importer, not a complete vendor SQL parser. It does not currently execute or interpret `ALTER TABLE`, migrations, stored procedures, triggers, check expressions, generated-column expressions, or vendor-specific DDL. Defaults and nullability clauses are not yet preserved in the editor's field model. Review imports before relying on them.

### Export support

PostgreSQL, MySQL 8, and SQLite SQL output includes table definitions, primary keys, unique fields/constraints, indexes marked in the editor, and foreign-key constraints where the relationship contains a field mapping. PostgreSQL and MySQL FK constraints are emitted after table creation so child tables can appear before their parents in the source file. The exporter maps `SERIAL` and `UUID` to dialect-appropriate types. A mapped 1:1 relation adds a unique constraint on the child-side foreign key; a many-to-many line remains visual and calls for a junction table. A manually drawn relationship without a column mapping remains visual; the exporter adds a comment rather than inventing a foreign-key column.

### Input limits and safety

- SQL imports are limited to 1 MB.
- JSON, local-save, and share-link schemas are validated before they are applied.
- A schema can contain up to 500 tables, 300 fields per table, and 2,000 relationships, within a 2 MB JSON payload.
- Share URLs are capped at 16,000 characters. Export to JSON for larger models.
- Imported table names, field names, labels, and descriptions are rendered as text, not interpreted as HTML.

## The editor at a glance

```mermaid
flowchart TB
    subgraph Canvas["Visual workspace"]
      A["Entity: customers"]
      B["Entity: orders"]
      C["Entity: products"]
      A ---|"1 : many"| B
      C ---|"1 : many"| B
    end
    D["Fields + key markers"] --> A
    E["Relationship tools"] --> Canvas
    F["Search + minimap + notes"] --> Canvas
    Canvas --> G["SQL / PNG / JSON"]
    Canvas --> H["Share URL"]
```

The diagram above is an illustrative example of how you might model related tables; it is not a bundled sample schema.

## Useful keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `S` | Select mode |
| `C` | Connect mode |
| `Space` | Toggle pan |
| `Ctrl + Z` | Undo |
| `Ctrl + Y` | Redo |
| `Ctrl + F` | Search |
| `Delete` | Delete selected edge |
| `Esc` | Cancel / deselect |

## 🚀 Try it or run it locally

### Use ERD Craft

- **Product landing page:** the modern Next.js app root route (`/`).
- **Cloud workspace:** open `/workspace`, sign in with an email link, and create or open a private project.
- **Standalone browser editor:** open [the no-account editor](https://erd-craft.vercel.app/editor.html) in a modern browser. No installation or sign-in is required for this legacy local-first editor.

The cloud workspace needs the Supabase, OpenAI, PostgreSQL, and persistent collaboration configuration described in [Modern platform setup](docs/modern-platform-setup.md). The standalone browser editor remains usable independently.

### Run from source

The project is a static browser app — no package installation or build step is required.

```bash
git clone https://github.com/yehia-official/ERD-Craft.git
cd ERD-Craft
```

Open `index.html` for the landing page or `editor.html` for the editor.

For a static deployment, follow [deploy-guide.html](deploy-guide.html). The repository can be hosted on a static hosting service such as Vercel or GitHub Pages.

## Your data, your browser — understand the trade-offs

ERD Craft does not send schemas to an application backend. That makes it quick to try and easy to host, but it also means:

- Local auto-save uses the current browser's storage; it is not cloud backup or cross-device sync.
- A share URL contains the encoded schema. Anyone who receives that URL may be able to view the diagram, so do not put confidential table names, customer details, credentials, or sensitive business logic into a public link.
- There is no built-in team workspace, real-time multi-user collaboration, or central access-control layer.
- Exported SQL and diagrams should be reviewed before being used in a production database.

For enterprise or regulated environments, treat ERD Craft as a lightweight modelling and communication tool, then apply your team's normal review, access, backup, and migration controls.

## Project structure

```text
ERD-Craft/
├── index.html
├── editor.html
├── deploy-guide.html
├── js/
│   └── schema-core.js
├── examples/
│   └── ecommerce-schema.sql
├── docs/
│   └── use-cases.md
├── tests/
│   ├── schema-core.test.cjs
│   └── editor.e2e.test.cjs
└── .github/workflows/
    └── ci.yml
```

## Technology

- **HTML5** — document structure and application shell.
- **CSS** — responsive layout, editor panels, canvas controls, and interaction states.
- **Vanilla JavaScript** — schema editing, history, import/export, and browser interactions.
- **Schema core** — validated import/export model, identifier handling, and SQL parsing without a runtime framework.
- **SVG** — scalable relationship and connector rendering.
- **Canvas API** — visual export and minimap rendering.
- **LocalStorage + URL encoding** — local persistence and link-based sharing.

No framework or runtime package installation is required.

## Browser regression tests

ERD Craft has a dependency-light end-to-end browser check for its core workflow. The test serves the static files locally and uses Playwright with Chromium to exercise:

- SQL import for quoted identifiers, composite keys, and forward references.
- Dialect-aware `SERIAL` / `UUID` output plus 1:1, 1:M, and M:M relationship handling.
- SQL, JSON, and PNG exports.
- Share-link restoration in a separate page.
- Local auto-save across reloads.
- Undo and redo after creating a table.
- Workspace SQL import and code-editor line numbers.
- Local schema brief analysis and health indicators.
- Synthetic mock-data preview without changing schema data.
- PostgreSQL and MySQL DDL previews.
- Preserving unfinished SQL drafts while switching workspace tabs.

Run the schema-engine unit tests with Node.js (no install step is required):

~~~bash
node --test tests/schema-core.test.cjs
~~~

Install Playwright and Chromium:

~~~bash
npm install --global playwright@1.66.0
playwright install chromium
~~~

Linux/macOS:

~~~bash
NODE_PATH="$(npm root -g)" node --test tests/editor.e2e.test.cjs
~~~

PowerShell:

~~~powershell
$env:NODE_PATH = npm root -g
node --test tests/editor.e2e.test.cjs
~~~

The test writes real Chromium screenshots and a WebM recording into the artifacts directory. GitHub Actions uploads them as the erd-craft-browser-demo artifact. The workflow runs on pushes and pull requests.

## Contributing

Improvements to schema editing, keyboard accessibility, import/export reliability, and browser compatibility are welcome. Please include a reproducible example and test the change in a browser before opening a pull request.

## Licensing

No license file is currently included in this repository. Public visibility does not itself grant permission to reuse or redistribute the code. Contact the repository owner before adopting it in another product.

---

<div align="center">

**Make the database model visible. Make the design conversation easier.**

Made by [Yehia Mohammed](https://github.com/yehia-official)

</div>
