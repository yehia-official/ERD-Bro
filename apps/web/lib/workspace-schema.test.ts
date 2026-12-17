import assert from "node:assert/strict";
import { test } from "node:test";
import { fieldColumnName, validateRelationshipDraft, validateTableDraft } from "./workspace-schema";

test("accepts a valid table draft and preserves readable column definitions", () => {
  const result = validateTableDraft(" class_enrollments ", [
    "id · UUID · PK",
    "student_id · UUID · FK",
    "created_at · TIMESTAMP"
  ].join("\n"));

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.name, "class_enrollments");
    assert.equal(result.value.fields.length, 3);
  }
});

test("rejects invalid table and column identifiers", () => {
  assert.equal(validateTableDraft("bad table", "id · UUID").ok, false);
  assert.equal(validateTableDraft("valid_table", "bad column · TEXT").ok, false);
});

test("rejects empty tables, duplicate columns, and oversized column lists", () => {
  const empty = validateTableDraft("users", "");
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.error, /at least one column/i);
  const duplicate = validateTableDraft("users", "ID · UUID\nid · TEXT");
  assert.equal(duplicate.ok, false);
  const tooMany = Array.from({ length: 81 }, (_, index) => "field_" + index + " · TEXT").join("\n");
  assert.equal(validateTableDraft("users", tooMany).ok, false);
});

test("extracts column names from existing editor labels and SQL-like lines", () => {
  assert.equal(fieldColumnName("owner_id · UUID · FK"), "owner_id");
  assert.equal(fieldColumnName("created_at TIMESTAMPTZ NOT NULL"), "created_at");
  assert.equal(fieldColumnName("invalid name · TEXT"), null);
});

const sourceFields = ["id · UUID · PK", "tenant_id · UUID"];
const targetFields = ["id · UUID · PK", "tenant_id · UUID", "owner_id · UUID · FK"];

test("accepts matching composite relationship mappings that exist on both tables", () => {
  const result = validateRelationshipDraft(
    "tenant ownership",
    "1m",
    "id, tenant_id",
    "owner_id, tenant_id",
    sourceFields,
    targetFields
  );
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.value.fromFields, ["id", "tenant_id"]);
    assert.deepEqual(result.value.toFields, ["owner_id", "tenant_id"]);
  }
});

test("rejects mismatched or unknown relationship mappings", () => {
  const mismatch = validateRelationshipDraft("owns", "1m", "id", "", sourceFields, targetFields);
  assert.equal(mismatch.ok, false);
  const missingSource = validateRelationshipDraft("owns", "1m", "missing", "owner_id", sourceFields, targetFields);
  assert.equal(missingSource.ok, false);
  const missingTarget = validateRelationshipDraft("owns", "1m", "id", "missing", sourceFields, targetFields);
  assert.equal(missingTarget.ok, false);
});

test("requires a known cardinality and bounds relationship metadata", () => {
  assert.equal(validateRelationshipDraft("rel", "many", "", "", sourceFields, targetFields).ok, false);
  assert.equal(validateRelationshipDraft("x".repeat(81), "1m", "", "", sourceFields, targetFields).ok, false);
});
