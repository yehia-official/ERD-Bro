"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  validateRelationshipDraft,
  validateTableDraft,
  type RelationshipCardinality
} from "@/lib/workspace-schema";

type SelectedTable = { id: string; label: string; fields: string[] };
type SelectedRelationship = {
  id: string;
  source: string;
  target: string;
  label: string;
  fromFields: string[];
  toFields: string[];
  cardinality: string;
};

export function SchemaInspector({
  table,
  relationship,
  sourceTable,
  targetTable,
  readOnly,
  onSaveTable,
  onDeleteTable,
  onSaveRelationship,
  onDeleteRelationship,
  onClearSelection
}: {
  table: SelectedTable | null;
  relationship: SelectedRelationship | null;
  sourceTable: { label: string; fields: string[] } | null;
  targetTable: { label: string; fields: string[] } | null;
  readOnly: boolean;
  onSaveTable: (name: string, fields: string[]) => void;
  onDeleteTable: () => void;
  onSaveRelationship: (draft: {
    label: string;
    cardinality: RelationshipCardinality;
    fromFields: string[];
    toFields: string[];
  }) => void;
  onDeleteRelationship: () => void;
  onClearSelection: () => void;
}) {
  const [tableName, setTableName] = useState("");
  const [fieldsText, setFieldsText] = useState("");
  const [relationshipLabel, setRelationshipLabel] = useState("");
  const [cardinality, setCardinality] = useState<RelationshipCardinality>("1m");
  const [fromFieldsText, setFromFieldsText] = useState("");
  const [toFieldsText, setToFieldsText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setTableName(table?.label || "");
    setFieldsText(table?.fields.join("\n") || "");
    setRelationshipLabel(relationship?.label || "");
    setCardinality(
      relationship?.cardinality === "11" || relationship?.cardinality === "mm"
        ? relationship.cardinality
        : "1m"
    );
    setFromFieldsText(relationship?.fromFields.join(", ") || "");
    setToFieldsText(relationship?.toFields.join(", ") || "");
    setError("");
  }, [
    table?.id,
    table?.label,
    table?.fields.join("\n"),
    relationship?.id,
    relationship?.label,
    relationship?.cardinality,
    relationship?.fromFields.join(","),
    relationship?.toFields.join(",")
  ]);

  function saveTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly) return;
    const result = validateTableDraft(tableName, fieldsText);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaveTable(result.value.name, result.value.fields);
    setError("");
  }

  function saveRelationship(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly || !relationship || !sourceTable || !targetTable) return;
    const result = validateRelationshipDraft(
      relationshipLabel,
      cardinality,
      fromFieldsText,
      toFieldsText,
      sourceTable.fields,
      targetTable.fields
    );
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaveRelationship(result.value);
    setError("");
  }

  if (table) {
    return (
      <section className="schema-inspector" aria-label="Table inspector">
        <div className="inspector-heading">
          <div><span>TABLE INSPECTOR</span><b>{table.label}</b></div>
          <button type="button" className="inspector-close" onClick={onClearSelection} aria-label="Close inspector">×</button>
        </div>
        <form onSubmit={saveTable}>
          <label>Table name
            <input value={tableName} onChange={(event) => setTableName(event.target.value)} maxLength={63} disabled={readOnly} />
          </label>
          <label>Columns <small>one column per line</small>
            <textarea
              value={fieldsText}
              onChange={(event) => setFieldsText(event.target.value)}
              rows={6}
              maxLength={10_000}
              spellCheck={false}
              disabled={readOnly}
            />
          </label>
          <p className="inspector-hint">Keep the format <code>column_name · TYPE · KEY</code>, for example <code>id · UUID · PK</code>.</p>
          {error && <p className="inspector-error" role="alert">{error}</p>}
          <div className="inspector-actions">
            <button type="submit" className="inspector-save" disabled={readOnly}>Save table</button>
            <button type="button" className="inspector-delete" onClick={onDeleteTable} disabled={readOnly}>Delete</button>
          </div>
        </form>
        {readOnly && <p className="inspector-hint">Viewer access is read-only.</p>}
      </section>
    );
  }

  if (relationship) {
    return (
      <section className="schema-inspector" aria-label="Relationship inspector">
        <div className="inspector-heading">
          <div><span>RELATIONSHIP INSPECTOR</span><b>{sourceTable?.label || "Source"} → {targetTable?.label || "Target"}</b></div>
          <button type="button" className="inspector-close" onClick={onClearSelection} aria-label="Close inspector">×</button>
        </div>
        <form onSubmit={saveRelationship}>
          <label>Relationship label
            <input value={relationshipLabel} onChange={(event) => setRelationshipLabel(event.target.value)} maxLength={80} disabled={readOnly} />
          </label>
          <label>Cardinality
            <select value={cardinality} onChange={(event) => setCardinality(event.target.value as RelationshipCardinality)} disabled={readOnly}>
              <option value="1m">One to many (1:M)</option>
              <option value="11">One to one (1:1)</option>
              <option value="mm">Many to many (M:M)</option>
            </select>
          </label>
          <label>Parent key columns <small>comma-separated</small>
            <input value={fromFieldsText} onChange={(event) => setFromFieldsText(event.target.value)} placeholder="id, tenant_id" disabled={readOnly} />
          </label>
          <label>Child foreign-key columns <small>comma-separated</small>
            <input value={toFieldsText} onChange={(event) => setToFieldsText(event.target.value)} placeholder="user_id, tenant_id" disabled={readOnly} />
          </label>
          <p className="inspector-hint">Mapped columns must exist in their respective tables. Leave both mapping fields empty for a visual-only relationship.</p>
          {error && <p className="inspector-error" role="alert">{error}</p>}
          <div className="inspector-actions">
            <button type="submit" className="inspector-save" disabled={readOnly || !sourceTable || !targetTable}>Save relationship</button>
            <button type="button" className="inspector-delete" onClick={onDeleteRelationship} disabled={readOnly}>Delete</button>
          </div>
        </form>
        {readOnly && <p className="inspector-hint">Viewer access is read-only.</p>}
      </section>
    );
  }

  return (
    <section className="schema-inspector schema-inspector-empty">
      <span>SCHEMA INSPECTOR</span>
      <p>Select a table or relationship on the canvas to edit its definition. Changes sync to everyone in the project.</p>
    </section>
  );
}
