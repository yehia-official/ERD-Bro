import { z } from "zod";

const Identifier = z.string().min(1).max(80).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/);

export const SchemaProposalSchema = z.object({
  title: z.string().min(1).max(100),
  summary: z.string().min(1).max(1200),
  tables: z.array(z.object({
    name: Identifier,
    description: z.string().max(300),
    fields: z.array(z.object({
      name: Identifier,
      type: z.string().min(1).max(80),
      key: z.enum(["PK", "FK", "UK", "IDX", ""]),
      nullable: z.boolean(),
      description: z.string().max(240)
    })).min(1).max(80)
  })).min(1).max(50),
  relationships: z.array(z.object({
    fromTable: Identifier,
    toTable: Identifier,
    fromColumns: z.array(Identifier).min(1).max(8),
    toColumns: z.array(Identifier).min(1).max(8),
    cardinality: z.enum(["1m", "11", "mm"]),
    label: z.string().max(80)
  })).max(200),
  warnings: z.array(z.string().max(300)).max(30)
}).superRefine((proposal, context) => {
  const tableNames = new Set(proposal.tables.map((table) => table.name.toLowerCase()));
  if (tableNames.size !== proposal.tables.length) {
    context.addIssue({ code: "custom", message: "Table names must be unique." });
  }

  const fieldsByTable = new Map(proposal.tables.map((table) => [
    table.name.toLowerCase(),
    new Set(table.fields.map((field) => field.name.toLowerCase()))
  ]));

  for (const table of proposal.tables) {
    const fieldNames = table.fields.map((field) => field.name.toLowerCase());
    if (new Set(fieldNames).size !== fieldNames.length) {
      context.addIssue({ code: "custom", message: "Field names must be unique within each table." });
    }
  }

  for (const relationship of proposal.relationships) {
    const sourceName = relationship.fromTable.toLowerCase();
    const targetName = relationship.toTable.toLowerCase();
    if (!tableNames.has(sourceName) || !tableNames.has(targetName)) {
      context.addIssue({ code: "custom", message: "Every relationship must reference a proposed table." });
      continue;
    }
    if (relationship.fromColumns.length !== relationship.toColumns.length) {
      context.addIssue({ code: "custom", message: "Composite relationship columns must have matching lengths." });
      continue;
    }
    const sourceFields = fieldsByTable.get(sourceName)!;
    const targetFields = fieldsByTable.get(targetName)!;
    if (relationship.fromColumns.some((field) => !sourceFields.has(field.toLowerCase())) ||
        relationship.toColumns.some((field) => !targetFields.has(field.toLowerCase()))) {
      context.addIssue({ code: "custom", message: "Relationship columns must exist on the referenced tables." });
    }
  }
});

export type SchemaProposal = z.infer<typeof SchemaProposalSchema>;

export function toCollaborativeModel(proposal: SchemaProposal) {
  const ids = new Map<string, string>();
  const tables = proposal.tables.map((table, index) => {
    const id = crypto.randomUUID();
    ids.set(table.name.toLowerCase(), id);
    return {
      id,
      name: table.name,
      description: table.description,
      x: 120 + (index % 3) * 320,
      y: 120 + Math.floor(index / 3) * 260,
      fields: table.fields.map((field) => ({
        id: crypto.randomUUID(),
        n: field.name,
        t: field.type,
        k: field.key,
        d: field.description,
        nullable: field.nullable
      }))
    };
  });

  const relationships = proposal.relationships.map((relation) => ({
    id: crypto.randomUUID(),
    from: ids.get(relation.fromTable.toLowerCase())!,
    to: ids.get(relation.toTable.toLowerCase())!,
    fromFields: relation.fromColumns,
    toFields: relation.toColumns,
    type: relation.cardinality,
    label: relation.label
  }));

  return { title: proposal.title, summary: proposal.summary, tables, relationships, warnings: proposal.warnings };
}