# ERD Craft Collaboration Service

A separately deployed, long-running Node.js WebSocket service. Hocuspocus + Yjs provide CRDT document synchronization and awareness; PostgreSQL stores the binary Yjs state.

## Local development

1. Copy the repository root .env.example to .env.local.
2. Configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and COLLABORATION_DATABASE_URL.
3. Apply supabase/migrations/0001_collaborative_platform.sql to Supabase.
4. Set a strong random password for the dedicated erdcraft_collab database role using the Supabase SQL Editor. Keep the password out of the migration and source control.
5. From the repository root run npm install.
6. Run npm run dev:collaboration.

The browser connects to NEXT_PUBLIC_COLLABORATION_URL. In production use wss:// and configure the exact web origin in COLLABORATION_ALLOWED_ORIGINS.

## Authorization

- Document names must match project:<uuid>.
- onConnect rejects origins not in the configured allowlist.
- onAuthenticate validates the Supabase JWT and project membership.
- Viewer-role connections are read-only.
- beforeHandleMessage re-checks membership (with a short five-second cache) before accepting edits.
- onTokenSync validates refreshed JWTs and current permissions.
- Yjs state is stored as binary updates. Do not rebuild CRDT documents by serializing them to ordinary JSON.

## Database privilege boundary

The service uses COLLABORATION_DATABASE_URL, which must authenticate as erdcraft_collab. The migration grants that role only SELECT, INSERT, and UPDATE on public.collaboration_documents and a matching RLS policy. It does not need access to projects, users, invitations, or AI usage rows. Never deploy this service using the postgres database owner or a Supabase service-role API key.

## Production deployment

Deploy this package to a long-running Node.js host that supports WebSockets. Set COLLABORATION_HOST=0.0.0.0, COLLABORATION_PORT, the Supabase server variables, the dedicated database URL, and the origin allowlist. Terminate TLS at the host or reverse proxy and configure the web app to use the public WSS URL.

A serverless Next.js route is not a replacement for this process.
