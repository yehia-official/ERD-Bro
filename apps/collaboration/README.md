# ERD Craft Collaboration Service

This is a separately deployed Node.js WebSocket service. It uses Hocuspocus + Yjs for CRDT document synchronization and PostgreSQL for durable binary document persistence.

## Run locally

1. Configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and DATABASE_URL.
2. Apply the Supabase migration in supabase/migrations.
3. From the repository root, run npm install.
4. Run npm run dev:collaboration.

The browser connects to NEXT_PUBLIC_COLLABORATION_URL. In production this must be a secure wss:// endpoint. Deploy this service to a long-running Node host; a serverless Next.js function is not a WebSocket collaboration server.

## Authorization model

- The document name must be exactly project:<uuid>.
- The Hocuspocus onAuthenticate hook validates the Supabase JWT and project membership.
- Viewer connections are read-only.
- Incoming document messages re-check membership so removed users lose access without relying only on an old connection decision.
- Yjs state is stored as its binary update in PostgreSQL. Do not JSON serialize and rebuild Yjs documents; that breaks CRDT update semantics.

The database connection string is server-only. Do not expose it to the browser or commit it.
