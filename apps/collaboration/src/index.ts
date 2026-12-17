import "dotenv/config";
import { Server } from "@hocuspocus/server";
import { createClient } from "@supabase/supabase-js";
import { Pool } from "pg";
import * as Y from "yjs";
import { parseProjectDocumentName } from "./document-name.js";

type ProjectRole = "owner" | "editor" | "viewer";
type UserContext = {
  userId: string;
  email: string | null;
  projectId: string;
  role: ProjectRole;
  accessToken: string;
  lastVerifiedAt: number;
};

const required = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "COLLABORATION_DATABASE_URL"] as const;
for (const name of required) {
  if (!process.env[name]) throw new Error("Missing required environment variable: " + name);
}

const supabaseUrl = process.env.SUPABASE_URL!;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY!;
const pool = new Pool({
  connectionString: process.env.COLLABORATION_DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000
});

function userScopedClient(token: string) {
  return createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: "Bearer " + token } }
  });
}

async function authorize(token: string, projectId: string): Promise<UserContext> {
  if (!token || token.length > 8192) throw new Error("Authentication required.");
  const supabase = userScopedClient(token);
  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authData.user) throw new Error("Invalid or expired access token.");

  const { data: membership, error: membershipError } = await supabase
    .from("project_members")
    .select("role")
    .eq("project_id", projectId)
    .eq("user_id", authData.user.id)
    .maybeSingle();

  if (membershipError || !membership) throw new Error("You are not a member of this project.");
  const role = membership.role as ProjectRole;
  if (!["owner", "editor", "viewer"].includes(role)) throw new Error("Project role is invalid.");

  return { userId: authData.user.id, email: authData.user.email ?? null, projectId, role, accessToken: token, lastVerifiedAt: Date.now() };
}

async function assertCurrentMembership(context: UserContext, requireWrite: boolean) {
  if (Date.now() - context.lastVerifiedAt < 5_000) {
    if (requireWrite && context.role === "viewer") throw new Error("This project is read-only for your account.");
    return;
  }
  const supabase = userScopedClient(context.accessToken);
  const { data, error } = await supabase
    .from("project_members")
    .select("role")
    .eq("project_id", context.projectId)
    .eq("user_id", context.userId)
    .maybeSingle();

  if (error || !data) throw new Error("Project access has been revoked.");
  if (requireWrite && data.role === "viewer") throw new Error("This project is read-only for your account.");
  context.role = data.role as ProjectRole;
  context.lastVerifiedAt = Date.now();
}

const server = new Server({
  port: Number(process.env.COLLABORATION_PORT || process.env.PORT || 1234),
  address: process.env.COLLABORATION_HOST || "0.0.0.0",
  debounce: 1_000,
  maxDebounce: 5_000,
  async onConnect({ requestHeaders }) {
    const origin = requestHeaders.get("origin");
    const allowedOrigins = (process.env.COLLABORATION_ALLOWED_ORIGINS || "http://localhost:3000")
      .split(",").map((value) => value.trim()).filter(Boolean);
    if (!origin || !allowedOrigins.includes(origin)) {
      throw new Error("Origin is not allowed to connect to ERD Craft collaboration.");
    }
  },
  async onAuthenticate(data) {
    const { documentName, token } = data;
    const projectId = parseProjectDocumentName(documentName);
    if (!projectId) throw new Error("Invalid collaboration document name.");

    const context = await authorize(token, projectId);
    // Hocuspocus v4 exposes this connection property at runtime. The
    // published 4.7.1 payload type omits it, so keep the assertion local.
    const connection = (data as typeof data & { connection: { readOnly: boolean } }).connection;
    connection.readOnly = context.role === "viewer";
    return context;
  },
  async onTokenSync({ documentName, token, context, connection }) {
    const projectId = parseProjectDocumentName(documentName);
    const prior = context as UserContext | undefined;
    if (!projectId || !prior || prior.projectId !== projectId) throw new Error("Collaboration context is invalid.");
    const renewed = await authorize(token, projectId);
    if (renewed.userId !== prior.userId) throw new Error("Collaboration identity changed.");
    connection.readOnly = renewed.role === "viewer";
    return renewed;
  },
  async beforeHandleMessage({ context, documentName }) {
    const projectId = parseProjectDocumentName(documentName);
    const userContext = context as UserContext | undefined;
    if (!projectId || !userContext || userContext.projectId !== projectId) {
      throw new Error("Collaboration authorization context is invalid.");
    }
    // Read-only viewers must still be able to request and receive the initial
    // Yjs sync state. Hocuspocus enforces connection.readOnly for document
    // mutations; this hook re-checks membership and closes revoked sessions.
    await assertCurrentMembership(userContext, false);
  },
  async beforeHandleAwareness({ context, states }) {
    const userContext = context as UserContext | undefined;
    for (const state of states.values()) {
      if (!userContext) {
        state.user = null;
        continue;
      }
      const identity = userContext.email || ("Member " + userContext.userId.slice(0, 6));
      const palette = ["#8b5cf6", "#60a5fa", "#14b8a6", "#f59e0b", "#ec4899"];
      const colorIndex = [...userContext.userId].reduce((sum, char) => sum + char.charCodeAt(0), 0) % palette.length;
      state.user = {
        id: userContext.userId,
        name: identity,
        role: userContext.role,
        color: palette[colorIndex]
      };
    }
  },
  async onLoadDocument({ documentName }) {
    const projectId = parseProjectDocumentName(documentName);
    if (!projectId) throw new Error("Invalid collaboration document name.");

    const document = new Y.Doc();
    const result = await pool.query(
      "SELECT document_state FROM public.collaboration_documents WHERE project_id = $1",
      [projectId]
    );

    const storedState = result.rows[0]?.document_state as Buffer | undefined;
    if (storedState?.length) Y.applyUpdate(document, new Uint8Array(storedState));
    return document;
  },
  async onStoreDocument({ documentName, document }) {
    const projectId = parseProjectDocumentName(documentName);
    if (!projectId) throw new Error("Invalid collaboration document name.");

    const state = Buffer.from(Y.encodeStateAsUpdate(document));
    await pool.query(
      "INSERT INTO public.collaboration_documents (project_id, document_state, updated_at) VALUES ($1, $2, now()) " +
      "ON CONFLICT (project_id) DO UPDATE SET document_state = EXCLUDED.document_state, updated_at = now()",
      [projectId, state]
    );
  },
  async onDestroy() {
    await pool.end();
  }
});

server.listen();
console.log("ERD Craft collaboration server listening on port " + (process.env.COLLABORATION_PORT || process.env.PORT || 1234));