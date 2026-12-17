# Modern Platform Setup

The modern platform lives beside the original static editor. The static editor remains available at /editor.html; the Next.js application is the new authenticated project workspace.

## Requirements

- Node.js 24 or newer and npm.
- A Supabase project with Email OTP / magic-link authentication enabled.
- An OpenAI API key with access to GPT-6.3 Astra.
- A PostgreSQL connection for the collaboration process, using the dedicated erdcraft_collab login created by the migration.
- A long-running Node host for the WebSocket collaboration process. Do not deploy that process as a serverless function.

## 1. Install and configure

From the repository root:

~~~bash
cp .env.example .env.local
npm install
~~~

Fill in the variables in .env.local.

| Variable | Used by | Notes |
| --- | --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | Browser and web server | Your Supabase project URL. |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Browser | Publishable key only; never put a secret/service-role key in a NEXT_PUBLIC_ variable. |
| SUPABASE_URL | Collaboration service | Same project URL, server-side. |
| SUPABASE_PUBLISHABLE_KEY | Collaboration service | Publishable key used with each verified user's JWT. |
| NEXT_PUBLIC_APP_URL | Invite generation | Trusted absolute app URL; use HTTPS in production. |
| OPENAI_API_KEY | Next.js API only | Server secret. Never expose it to the browser. |
| OPENAI_MODEL | Next.js API only | Defaults to gpt-6.3-astra. |
| COLLABORATION_DATABASE_URL | Collaboration service only | PostgreSQL URL for the least-privilege erdcraft_collab role. |
| COLLABORATION_ALLOWED_ORIGINS | Collaboration service | Comma-separated exact web origins. |
| NEXT_PUBLIC_COLLABORATION_URL | Browser | Local ws://; production wss:// URL. |

Configure the Supabase Auth Site URL and allowed redirect URLs to include your local app and production web app. Email magic-link delivery must be configured in Supabase before sign-in can work.

## 2. Apply the database migration

Apply supabase/migrations/0001_collaborative_platform.sql to the Supabase database using the Supabase CLI or SQL Editor.

The migration creates project/member/invitation tables, role-aware RLS policies, the AI usage quota RPC, invitation acceptance RPC, collaboration document storage, and the restricted erdcraft_collab role.

### Set the dedicated database password

Run a one-time password assignment as a database administrator in the Supabase SQL Editor. Generate a strong random value locally and substitute it for the placeholder:

~~~sql
ALTER ROLE erdcraft_collab WITH PASSWORD 'REPLACE_WITH_A_LONG_RANDOM_PASSWORD';
~~~

Put that value only in COLLABORATION_DATABASE_URL on the collaboration host. Do not use the postgres owner URL or a Supabase service-role key for the WebSocket process. The role is intentionally limited to reading and writing public.collaboration_documents.

## 3. Run locally

Terminal 1 — Next.js app:

~~~bash
npm run dev:web
~~~

Terminal 2 — WebSocket collaboration service:

~~~bash
npm run dev:collaboration
~~~

Open http://localhost:3000. Sign in using the email link, create a project, and open it in two browser windows to verify live table movement and graph updates. The online collaborator count is driven by Hocuspocus/Yjs awareness.

## 4. Deploy the two services

### Web application

Deploy the Next.js workspace as a Node.js/Next.js application. Keep the repository root as the npm workspace root so npm can resolve both workspaces. Configure the web environment variables in the hosting provider. Set NEXT_PUBLIC_APP_URL to the canonical HTTPS web URL and NEXT_PUBLIC_COLLABORATION_URL to the public WSS URL.

### Collaboration process

Deploy apps/collaboration as a persistent Node.js process with WebSocket support. Set COLLABORATION_HOST=0.0.0.0, COLLABORATION_PORT, all Supabase server variables, COLLABORATION_DATABASE_URL, and the exact web origin in COLLABORATION_ALLOWED_ORIGINS. Terminate TLS at the host or reverse proxy and expose a wss:// endpoint to the browser.

The WebSocket host and database are separate deployment resources. A static-site deployment of the legacy editor does not provide them.

## 5. Validate before enabling users

From the root:

~~~bash
npm run typecheck
npm test
npm run build
~~~

The CI workflow runs these checks plus the existing legacy Chromium browser regression.

Before inviting users, verify all of the following in your own staging project:

- Unauthenticated requests to project and AI endpoints return 401.
- Non-members cannot open a project document.
- Viewers can read but cannot modify the Yjs document.
- Removing a member revokes further writes after the membership re-check.
- AI output is reviewed before it replaces the collaborative diagram.
- AI requests are rate limited and the provider key never appears in client bundles or browser network payloads.
- Collaboration binary state survives a restart of the WebSocket process.
- Invitations expire and only the invited email can accept them.

## Current deployment status

Adding code and migrations to this repository does not create a Supabase project, set secrets, configure an OpenAI API key, provision a PostgreSQL role password, or deploy a WebSocket host. Complete those steps before calling the modern workspace production-ready.
