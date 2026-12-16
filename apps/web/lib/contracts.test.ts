import assert from "node:assert/strict";
import { test } from "node:test";
import { SchemaProposalSchema, toCollaborativeModel } from "./contracts";

const validProposal = {
  title: "School platform",
  summary: "Students enroll into courses and instructors publish lessons.",
  tables: [
    {
      name: "students",
      description: "Learner accounts",
      fields: [
        { name: "id", type: "UUID", key: "PK", nullable: false, description: "Primary key" },
        { name: "email", type: "TEXT", key: "UK", nullable: false, description: "Login email" }
      ]
    },
    {
      name: "enrollments",
      description: "Student course registrations",
      fields: [
        { name: "student_id", type: "UUID", key: "FK", nullable: false, description: "Student reference" },
        { name: "course_id", type: "UUID", key: "FK", nullable: false, description: "Course reference" }
      ]
    }
  ],
  relationships: [
    {
      fromTable: "students",
      toTable: "enrollments",
      fromColumns: ["id"],
      toColumns: ["student_id"],
      cardinality: "1m",
      label: "enrolls"
    }
  ],
  warnings: []
};

test("accepts a structurally valid schema proposal", () => {
  const parsed = SchemaProposalSchema.parse(validProposal);
  assert.equal(parsed.tables.length, 2);
  assert.equal(parsed.relationships.length, 1);
});

test("rejects a relationship that references a missing field", () => {
  const invalid = structuredClone(validProposal);
  invalid.relationships[0]!.fromColumns = ["missing_id"];
  assert.throws(() => SchemaProposalSchema.parse(invalid), /Relationship columns must exist/);
});

test("rejects duplicate table names case-insensitively", () => {
  const invalid = structuredClone(validProposal);
  invalid.tables.push({ ...invalid.tables[0]!, name: "Students" });
  assert.throws(() => SchemaProposalSchema.parse(invalid), /Table names must be unique/);
});

test("converts approved proposals into collaborative document entities", () => {
  const proposal = SchemaProposalSchema.parse(validProposal);
  const model = toCollaborativeModel(proposal);
  assert.equal(model.tables.length, 2);
  assert.equal(model.relationships.length, 1);
  assert.equal(model.relationships[0]!.from, model.tables[0]!.id);
  assert.equal(model.relationships[0]!.to, model.tables[1]!.id);
  assert.deepEqual(model.relationships[0]!.fromFields, ["id"]);
  assert.deepEqual(model.relationships[0]!.toFields, ["student_id"]);
});
