"use client";

import {
  addEdge,
  Background,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type EdgeChangeset,
  type Node,
  type NodeChange,
  type NodeChangeset,
  type NodeProps,
  Handle,
  Position
} from "@xyflow/react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { SchemaInspector } from "./schema-inspector";
import * as Y from "yjs";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

type TableData = { label: string; fields: string[] };
type TableNode = Node<TableData, "table">;
type RelationshipData = { fromFields: string[]; toFields: string[]; cardinality: string };
type SchemaEdge = Edge<RelationshipData>;
type ProjectRole = "owner" | "editor" | "viewer";
type Collaborator = { id: string; name: string; color: string };

const collaborationUrl = process.env.NEXT_PUBLIC_COLLABORATION_URL || "ws://localhost:1234";
const starterNodes: TableNode[] = [
  { id: "users", type: "table", position: { x: 120, y: 120 }, data: { label: "users", fields: ["id · UUID · PK", "email · TEXT · UNIQUE", "created_at · TIMESTAMP"] } },
  { id: "projects", type: "table", position: { x: 520, y: 120 }, data: { label: "projects", fields: ["id · UUID · PK", "owner_id · UUID · FK", "name · TEXT"] } }
];
const starterEdges: SchemaEdge[] = [
  { id: "users-projects", source: "users", target: "projects", label: "owns · 1:M", type: "smoothstep", animated: true, data: { fromFields: ["id"], toFields: ["owner_id"], cardinality: "1m" } }
];

function TableCard({ data }: NodeProps<TableNode>) {
  return (
    <div className="schema-table-node">
      <Handle type="target" position={Position.Left} />
      <div className="schema-table-title"><span>▦</span>{data.label}</div>
      <div className="schema-table-fields">
        {data.fields.map((field, index) => <div key={index}>{field}</div>)}
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

function readRecord(record: Y.Map<unknown>, id: string): TableNode {
  const fields = String(record.get("fields") || "[]");
  let parsedFields: string[] = [];
  try { parsedFields = JSON.parse(fields) as string[]; } catch { parsedFields = []; }
  return {
    id,
    type: "table",
    position: { x: Number(record.get("x") || 0), y: Number(record.get("y") || 0) },
    data: { label: String(record.get("label") || "table"), fields: parsedFields }
  };
}

function readEdge(record: Y.Map<unknown>, id: string): SchemaEdge {
  const readArray = (value: unknown): string[] => {
    try { return JSON.parse(String(value || "[]")) as string[]; } catch { return []; }
  };
  return {
    id,
    source: String(record.get("source") || ""),
    target: String(record.get("target") || ""),
    label: String(record.get("label") || ""),
    type: "smoothstep",
    animated: true,
    data: {
      fromFields: readArray(record.get("fromFields")),
      toFields: readArray(record.get("toFields")),
      cardinality: String(record.get("cardinality") || "1m")
    }
  };
}

function writeFields(record: Y.Map<unknown>, values: Record<string, unknown>) {
  for (const [key, value] of Object.entries(values)) {
    const next = typeof value === "string" ? value : JSON.stringify(value);
    const current = record.get(key);
    const currentValue = typeof current === "string" ? current : JSON.stringify(current);
    if (next !== currentValue) record.set(key, next);
  }
}

function persistGraph(doc: Y.Doc, nodes: TableNode[], edges: SchemaEdge[]) {
  const sharedNodes = doc.getMap<Y.Map<unknown>>("nodes");
  const sharedEdges = doc.getMap<Y.Map<unknown>>("edges");

  doc.transact(() => {
    const nodeIds = new Set(nodes.map((node) => node.id));
    for (const id of Array.from(sharedNodes.keys())) if (!nodeIds.has(id)) sharedNodes.delete(id);
    for (const node of nodes) {
      let record = sharedNodes.get(node.id);
      if (!(record instanceof Y.Map)) {
        record = new Y.Map<unknown>();
        sharedNodes.set(node.id, record);
      }
      writeFields(record, {
        x: node.position.x,
        y: node.position.y,
        label: node.data.label,
        fields: node.data.fields
      });
    }

    const edgeIds = new Set(edges.map((edge) => edge.id));
    for (const id of Array.from(sharedEdges.keys())) if (!edgeIds.has(id)) sharedEdges.delete(id);
    for (const edge of edges) {
      let record = sharedEdges.get(edge.id);
      if (!(record instanceof Y.Map)) {
        record = new Y.Map<unknown>();
        sharedEdges.set(edge.id, record);
      }
      writeFields(record, {
        source: edge.source,
        target: edge.target,
        label: String(edge.label || ""),
        fromFields: edge.data?.fromFields || [],
        toFields: edge.data?.toFields || [],
        cardinality: edge.data?.cardinality || "1m"
      });
    }
  }, "erd-craft-react-flow");
}

function readGraph(doc: Y.Doc) {
  const nodesMap = doc.getMap<Y.Map<unknown>>("nodes");
  const edgesMap = doc.getMap<Y.Map<unknown>>("edges");
  const nodes = Array.from(nodesMap.entries())
    .filter((entry): entry is [string, Y.Map<unknown>] => entry[1] instanceof Y.Map)
    .map(([id, record]) => readRecord(record, id));
  const edges = Array.from(edgesMap.entries())
    .filter((entry): entry is [string, Y.Map<unknown>] => entry[1] instanceof Y.Map)
    .map(([id, record]) => readEdge(record, id))
    .filter((edge) => edge.source && edge.target);
  return { nodes, edges };
}

export function CollaborativeEditor({
  projectId,
  projectName,
  accessToken,
  userId,
  userEmail,
  role
}: {
  projectId: string;
  projectName: string;
  accessToken: string;
  userId: string;
  userEmail: string;
  role: ProjectRole;
}) {
  const docRef = useRef<Y.Doc | null>(null);
  const providerRef = useRef<HocuspocusProvider | null>(null);
  const [nodes, setNodes] = useState<TableNode[]>([]);
  const [edges, setEdges] = useState<SchemaEdge[]>([]);
  const [connection, setConnection] = useState("connecting");
  const [synced, setSynced] = useState(false);
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [prompt, setPrompt] = useState("Design a school learning platform with students, teachers, courses, enrollments, lessons, and lesson progress.");
  const [aiBusy, setAiBusy] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [proposalPreview, setProposalPreview] = useState<{
    title: string;
    summary: string;
    nodes: TableNode[];
    edges: SchemaEdge[];
    warnings: string[];
  } | null>(null);
  const [notice, setNotice] = useState("");
  const readOnly = role === "viewer";
  const selectedTable = nodes.find((node) => node.id === selectedTableId) || null;
  const selectedEdge = edges.find((edge) => edge.id === selectedEdgeId) || null;
  const selectedRelationship = selectedEdge ? {
    id: selectedEdge.id,
    source: selectedEdge.source,
    target: selectedEdge.target,
    label: String(selectedEdge.label || ""),
    fromFields: selectedEdge.data?.fromFields || [],
    toFields: selectedEdge.data?.toFields || [],
    cardinality: selectedEdge.data?.cardinality || "1m"
  } : null;
  const relationshipSourceTable = selectedEdge
    ? nodes.find((node) => node.id === selectedEdge.source) || null
    : null;
  const relationshipTargetTable = selectedEdge
    ? nodes.find((node) => node.id === selectedEdge.target) || null
    : null;

  useEffect(() => {
    const doc = new Y.Doc();
    const provider = new HocuspocusProvider({
      url: collaborationUrl,
      name: "project:" + projectId,
      document: doc,
      token: async () => {
        const { getSupabaseBrowserClient } = await import("@/lib/supabase-browser");
        const { data } = await getSupabaseBrowserClient().auth.getSession();
        if (!data.session?.access_token) throw new Error("Your sign-in session has expired.");
        return data.session.access_token;
      },
      onStatus: ({ status }) => setConnection(status),
      onSynced: ({ state }) => {
        setSynced(state);
        if (state && doc.getMap("nodes").size === 0) {
          persistGraph(doc, starterNodes, starterEdges);
        }
      },
      onAuthenticationFailed: () => setNotice("Live collaboration authorization failed. Refresh after checking your project membership.")
    });

    const refresh = () => {
      const graph = readGraph(doc);
      setNodes(graph.nodes);
      setEdges(graph.edges);
    };
    const nodeMap = doc.getMap("nodes");
    const edgeMap = doc.getMap("edges");
    nodeMap.observeDeep(refresh);
    edgeMap.observeDeep(refresh);

    const awareness = provider.awareness;
    if (!awareness) {
      provider.destroy();
      doc.destroy();
      throw new Error("The collaboration provider did not initialize awareness.");
    }
    const updatePresence = () => {
      const users: Collaborator[] = [];
      awareness.getStates().forEach((state, clientId) => {
        const user = state.user as { id?: string; name?: string; color?: string } | undefined;
        if (user?.id) users.push({ id: user.id + ":" + clientId, name: user.name || "Collaborator", color: user.color || "#8b5cf6" });
      });
      setCollaborators(users);
    };
    awareness.setLocalStateField("user", {
      id: userId,
      name: userEmail,
      color: "#8b5cf6"
    });
    awareness.on("change", updatePresence);
    const tokenRefreshTimer = window.setInterval(() => provider.sendToken(), 60 * 1000);

    docRef.current = doc;
    providerRef.current = provider;
    return () => {
      nodeMap.unobserveDeep(refresh);
      edgeMap.unobserveDeep(refresh);
      window.clearInterval(tokenRefreshTimer);
      awareness.off("change", updatePresence);
      provider.destroy();
      doc.destroy();
      providerRef.current = null;
      docRef.current = null;
    };
  }, [projectId, accessToken, userId, userEmail]);

  useEffect(() => {
    const doc = docRef.current;
    if (!doc || !synced || readOnly) return;
    persistGraph(doc, nodes, edges);
  }, [nodes, edges, synced, readOnly]);

  const onNodesChange = useCallback((changes: NodeChangeset<TableNode>) => {
    if (readOnly) return;
    setNodes((current) => changes.applyTo(current));
  }, [readOnly]);

  const onEdgesChange = useCallback((changes: EdgeChangeset<SchemaEdge>) => {
    if (readOnly) return;
    setEdges((current) => changes.applyTo(current));
  }, [readOnly]);

  const onConnect = useCallback((connectionValue: Connection) => {
    if (readOnly) return;
    setEdges((current) => addEdge({
      ...connectionValue,
      id: crypto.randomUUID(),
      type: "smoothstep",
      label: "relationship",
      data: { fromFields: [], toFields: [], cardinality: "1m" }
    } as SchemaEdge, current) as SchemaEdge[]);
  }, [readOnly]);

  function addTable() {
    if (readOnly) return;
    const id = crypto.randomUUID();
    const offset = nodes.length * 35;
    setNodes((current) => [...current, {
      id,
      type: "table",
      position: { x: 170 + offset, y: 360 + offset },
      data: { label: "new_table", fields: ["id · UUID · PK", "created_at · TIMESTAMP"] }
    }]);
    setSelectedTableId(id);
    setSelectedEdgeId(null);
  }

  function saveSelectedTable(name: string, fields: string[]) {
    if (readOnly || !selectedTableId) return;
    setNodes((current) => current.map((node) => node.id === selectedTableId
      ? { ...node, data: { ...node.data, label: name, fields } }
      : node));
    setNotice("Table changes are saved to the shared diagram.");
  }

  function deleteSelectedTable() {
    if (readOnly || !selectedTable) return;
    if (!window.confirm("Delete table '" + selectedTable.data.label + "' and its connected relationships?")) return;
    const id = selectedTable.id;
    setNodes((current) => current.filter((node) => node.id !== id));
    setEdges((current) => current.filter((edge) => edge.source !== id && edge.target !== id));
    setSelectedTableId(null);
    setNotice("Table and connected relationships removed from the shared diagram.");
  }

  function saveSelectedRelationship(draft: {
    label: string;
    cardinality: "1m" | "11" | "mm";
    fromFields: string[];
    toFields: string[];
  }) {
    if (readOnly || !selectedEdgeId) return;
    setEdges((current) => current.map((edge) => edge.id === selectedEdgeId
      ? {
          ...edge,
          label: draft.label,
          data: {
            ...edge.data,
            fromFields: draft.fromFields,
            toFields: draft.toFields,
            cardinality: draft.cardinality
          }
        }
      : edge));
    setNotice("Relationship changes are saved to the shared diagram.");
  }

  function deleteSelectedRelationship() {
    if (readOnly || !selectedEdge) return;
    if (!window.confirm("Delete this relationship from the shared diagram?")) return;
    const id = selectedEdge.id;
    setEdges((current) => current.filter((edge) => edge.id !== id));
    setSelectedEdgeId(null);
    setNotice("Relationship removed from the shared diagram.");
  }

  async function generateWithAI(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly) return;
    setAiBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/ai/schema", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + accessToken
        },
        body: JSON.stringify({
          projectId,
          prompt,
          existingSchema: { nodes, edges }
        })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "AI schema generation failed.");

      const proposal = body.proposal as {
        title: string;
        summary: string;
        tables: Array<{ id: string; name: string; x: number; y: number; fields: Array<{ n: string; t: string; k: string }> }>;
        relationships: Array<{ id: string; from: string; to: string; label: string; type: string; fromFields: string[]; toFields: string[] }>;
        warnings: string[];
      };
      const proposedNodes: TableNode[] = proposal.tables.map((table) => ({
        id: table.id,
        type: "table",
        position: { x: table.x, y: table.y },
        data: {
          label: table.name,
          fields: table.fields.map((field) => field.n + " · " + field.t + (field.k ? " · " + field.k : ""))
        }
      }));
      const proposedEdges: SchemaEdge[] = proposal.relationships.map((relation) => ({
        id: relation.id,
        source: relation.from,
        target: relation.to,
        label: relation.label || relation.type,
        type: "smoothstep",
        animated: true,
        data: {
          fromFields: relation.fromFields,
          toFields: relation.toFields,
          cardinality: relation.type
        }
      }));

      setProposalPreview({
        title: proposal.title,
        summary: proposal.summary,
        nodes: proposedNodes,
        edges: proposedEdges,
        warnings: proposal.warnings
      });
      setNotice("AI proposal is ready for review. The shared diagram has not changed.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "AI schema generation failed.");
    } finally {
      setAiBusy(false);
    }
  }

  function applyAiProposal() {
    if (!proposalPreview || readOnly) return;
    if (!window.confirm("Apply '" + proposalPreview.title + "' to the shared project? This replaces the current diagram for everyone connected.")) return;
    setNodes(proposalPreview.nodes);
    setEdges(proposalPreview.edges);
    setSelectedTableId(null);
    setSelectedEdgeId(null);
    setNotice(proposalPreview.warnings.length
      ? "Proposal applied with " + proposalPreview.warnings.length + " review warning(s)."
      : "AI schema proposal applied to the shared document.");
    setProposalPreview(null);
  }

  async function inviteCollaborator() {
    const email = window.prompt("Email address of the person you want to invite:");
    if (!email) return;
    setInviteBusy(true);
    setInviteUrl("");
    setNotice("");
    try {
      const response = await fetch("/api/projects/" + projectId + "/invites", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + accessToken
        },
        body: JSON.stringify({ email, role: "editor" })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Invitation could not be created.");
      setInviteUrl(body.invitationUrl as string);
      try {
        await navigator.clipboard.writeText(body.invitationUrl as string);
        setNotice("One-time invite link copied. Send it to " + email + "; no email provider is configured.");
      } catch {
        setNotice("Invite link created. Copy it from the link field and send it to " + email + ".");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Invitation could not be created.");
    } finally {
      setInviteBusy(false);
    }
  }

  const nodeTypes = useMemo(() => ({ table: TableCard }), []);
  const onlineCount = collaborators.length;

  return (
    <section className="collaboration-layout">
      <aside className="workspace-sidebar">
        <div className="sidebar-title"><span>SCHEMA COPILOT</span><b>AI</b></div>
        <p className="sidebar-copy">Generate a reviewed schema proposal. Nothing is applied until you approve it.</p>
        <form onSubmit={generateWithAI} className="ai-form">
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={6000} minLength={12} disabled={readOnly} />
          <button className="ai-button" disabled={aiBusy || readOnly}>{aiBusy ? "Designing schema…" : "✦ Generate with OpenAI"}</button>
        </form>
        {proposalPreview && (
          <div className="ai-proposal-preview">
            <div className="proposal-heading">PROPOSAL REVIEW <span>{proposalPreview.nodes.length} TABLES</span></div>
            <b>{proposalPreview.title}</b>
            <p>{proposalPreview.summary}</p>
            <div className="proposal-tables">
              {proposalPreview.nodes.map((node) => (
                <div key={node.id}><span>▦ {node.data.label}</span><small>{node.data.fields.length} fields</small></div>
              ))}
            </div>
            {proposalPreview.warnings.length > 0 && (
              <ul>{proposalPreview.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
            )}
            <button className="ai-button" onClick={applyAiProposal}>Apply to shared canvas</button>
            <button className="proposal-discard" onClick={() => setProposalPreview(null)}>Discard proposal</button>
          </div>
        )}
        <div className="privacy-note"><span>●</span> Server-side AI · scoped project access · 8 requests/minute</div>
        <div className="sidebar-divider" />
        <div className="sidebar-title"><span>PROJECT DATA</span><small>{nodes.length} TABLES</small></div>
        {nodes.map((node) => (
          <button
            type="button"
            className={"table-list-item" + (selectedTableId === node.id ? " selected" : "")}
            key={node.id}
            onClick={() => { setSelectedTableId(node.id); setSelectedEdgeId(null); }}
          >
            <b>{node.data.label}</b><small>{node.data.fields.length} fields</small>
          </button>
        ))}
        <SchemaInspector
          table={selectedTable ? { id: selectedTable.id, label: selectedTable.data.label, fields: selectedTable.data.fields } : null}
          relationship={selectedRelationship}
          sourceTable={relationshipSourceTable ? { label: relationshipSourceTable.data.label, fields: relationshipSourceTable.data.fields } : null}
          targetTable={relationshipTargetTable ? { label: relationshipTargetTable.data.label, fields: relationshipTargetTable.data.fields } : null}
          readOnly={readOnly}
          onSaveTable={saveSelectedTable}
          onDeleteTable={deleteSelectedTable}
          onSaveRelationship={saveSelectedRelationship}
          onDeleteRelationship={deleteSelectedRelationship}
          onClearSelection={() => { setSelectedTableId(null); setSelectedEdgeId(null); }}
        />
        <button className="outline-button" onClick={addTable} disabled={readOnly}>+ Add table</button>
        <div className="sidebar-foot">Yjs CRDT document<br />PostgreSQL persistence</div>
      </aside>

      <div className="canvas-column">
        <div className="canvas-toolbar">
          <div><span className="canvas-project-kicker">LIVE PROJECT</span><b>{projectName}</b></div>
          <div className="presence-area">
            {role === "owner" && <button className="invite-button" onClick={inviteCollaborator} disabled={inviteBusy}>{inviteBusy ? "Creating…" : "＋ Invite"}</button>}
            <span className={"connection-pill " + connection}><i />{synced ? connection : "syncing"}</span>
            <span className="collaborator-count">{onlineCount} online</span>
            <div className="avatar-stack">
              {collaborators.slice(0, 5).map((user) => <span key={user.id} title={user.name} style={{ background: user.color }}>{user.name.slice(0, 1).toUpperCase()}</span>)}
            </div>
          </div>
        </div>

        <div className="flow-wrap">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => { setSelectedTableId(node.id); setSelectedEdgeId(null); }}
            onEdgeClick={(_, edge) => { setSelectedEdgeId(edge.id); setSelectedTableId(null); }}
            onPaneClick={() => { setSelectedTableId(null); setSelectedEdgeId(null); }}
            nodesDraggable={!readOnly}
            nodesConnectable={!readOnly}
            elementsSelectable
            fitView
            minZoom={0.15}
            maxZoom={1.8}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="#25344b" gap={22} size={1} />
            <MiniMap pannable zoomable />
            <Controls />
            <Panel position="top-right"><span className="canvas-hint">{readOnly ? "VIEW ONLY" : "Shared changes sync live"}</span></Panel>
          </ReactFlow>
        </div>
        {inviteUrl && <div className="workspace-invite-link"><span>Copy-only invite URL</span><input readOnly value={inviteUrl} onFocus={(event) => event.currentTarget.select()} /></div>}
        {notice && <div className="workspace-notice" role="status">{notice}</div>}
        <footer className="canvas-footer"><span>Yjs document sync</span><span>Project access: {role}</span><span>{edges.length} relationships · {nodes.reduce((sum, node) => sum + node.data.fields.length, 0)} fields</span></footer>
      </div>
    </section>
  );
}