export type RelationshipCardinality = "1m" | "11" | "mm";

export type TableDraft = {
  name: string;
  fields: string[];
};

export type RelationshipDraft = {
  label: string;
  cardinality: RelationshipCardinality;
  fromFields: string[];
  toFields: string[];
};

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;

export function fieldColumnName(value: string): string | null {
  const firstPart = (value.includes("·") ? value.split("·", 1)[0] : value.trim().split(/\s+/, 1)[0]) ?? "";
  const name = firstPart.trim();
  return IDENTIFIER.test(name) ? name : null;
}

export function validateTableDraft(nameInput: string, fieldsInput: string): ValidationResult<TableDraft> {
  const name = nameInput.trim();
  if (!IDENTIFIER.test(name)) {
    return { ok: false, error: "Use a valid table name: letters, numbers, and underscores; it must start with a letter or underscore." };
  }

  const fields = fieldsInput.split(/\r?\n/).map((field) => field.trim()).filter(Boolean);
  if (fields.length === 0) return { ok: false, error: "Add at least one column before saving the table." };
  if (fields.length > 80) return { ok: false, error: "A table can contain at most 80 columns in this workspace." };

  const seen = new Set<string>();
  for (const [index, field] of fields.entries()) {
    if (field.length > 120) {
      return { ok: false, error: "Column " + (index + 1) + " is longer than 120 characters." };
    }
    const columnName = fieldColumnName(field);
    if (!columnName) {
      return { ok: false, error: "Column " + (index + 1) + " needs a valid identifier at the start of the line." };
    }
    const normalized = columnName.toLowerCase();
    if (seen.has(normalized)) {
      return { ok: false, error: "Column names must be unique within a table: " + columnName + "." };
    }
    seen.add(normalized);
  }

  return { ok: true, value: { name, fields } };
}

function parseColumnList(input: string): string[] {
  return input.split(",").map((value) => value.trim()).filter(Boolean);
}

export function validateRelationshipDraft(
  labelInput: string,
  cardinalityInput: string,
  fromFieldsInput: string,
  toFieldsInput: string,
  sourceFields: string[],
  targetFields: string[]
): ValidationResult<RelationshipDraft> {
  if (!["1m", "11", "mm"].includes(cardinalityInput)) {
    return { ok: false, error: "Choose a supported relationship cardinality." };
  }

  const label = labelInput.trim() || "relationship";
  if (label.length > 80) return { ok: false, error: "Relationship labels must be 80 characters or fewer." };

  const fromFields = parseColumnList(fromFieldsInput);
  const toFields = parseColumnList(toFieldsInput);
  if (fromFields.length !== toFields.length) {
    return { ok: false, error: "Map the same number of parent and child columns, or leave both mappings empty." };
  }
  if (fromFields.length > 8) return { ok: false, error: "A relationship can map at most 8 column pairs." };

  const sourceNames = new Set(sourceFields.map((field) => fieldColumnName(field)?.toLowerCase()).filter(Boolean));
  const targetNames = new Set(targetFields.map((field) => fieldColumnName(field)?.toLowerCase()).filter(Boolean));

  for (const [index, field] of fromFields.entries()) {
    if (!IDENTIFIER.test(field)) return { ok: false, error: "Parent mapping " + (index + 1) + " is not a valid column name." };
    if (!sourceNames.has(field.toLowerCase())) {
      return { ok: false, error: "Parent column '" + field + "' does not exist in the source table." };
    }
  }
  for (const [index, field] of toFields.entries()) {
    if (!IDENTIFIER.test(field)) return { ok: false, error: "Child mapping " + (index + 1) + " is not a valid column name." };
    if (!targetNames.has(field.toLowerCase())) {
      return { ok: false, error: "Child column '" + field + "' does not exist in the target table." };
    }
  }

  return {
    ok: true,
    value: {
      label,
      cardinality: cardinalityInput as RelationshipCardinality,
      fromFields,
      toFields
    }
  };
}
