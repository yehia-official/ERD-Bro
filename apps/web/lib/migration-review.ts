export type ReviewSeverity = "critical" | "high" | "medium" | "info" | "manual";

export type SchemaColumn = {
  name: string;
  type: string;
  nullable: boolean;
  defaultValue: string | null;
  primaryKey: boolean;
  unique: boolean;
};

export type SchemaForeignKey = {
  name: string;
  columns: string[];
  referencedTable: string;
  referencedColumns: string[];
};

export type SchemaIndex = {
  name: string;
  table: string;
  columns: string[];
  unique: boolean;
};

export type SchemaTable = {
  name: string;
  columns: SchemaColumn[];
  foreignKeys: SchemaForeignKey[];
  uniqueConstraints: string[];
};

export type SchemaChange = {
  kind: "added" | "removed" | "modified";
  name: string;
  details: string[];
};

export type TableChange = {
  kind: "added" | "removed" | "modified";
  table: string;
  columns: SchemaChange[];
};

export type ReviewFinding = {
  id: string;
  severity: ReviewSeverity;
  code: string;
  title: string;
  message: string;
  statement: string;
  line: number;
};

export type MigrationReview = {
  dialect: "postgres";
  verdict: "high-risk" | "review-required" | "review-recommended" | "manual-review" | "no-high-risk-detected";
  score: number;
  summary: {
    tablesAdded: number;
    tablesRemoved: number;
    columnsAdded: number;
    columnsRemoved: number;
    columnsModified: number;
    findings: number;
    critical: number;
    high: number;
    medium: number;
    info: number;
    manual: number;
  };
  changes: TableChange[];
  indexChanges: SchemaChange[];
  findings: ReviewFinding[];
  limitations: string[];
};

type Snapshot = {
  tables: SchemaTable[];
  indexes: SchemaIndex[];
};

type SqlStatement = { text: string; line: number };

const MAX_SQL_LENGTH = 100_000;
const LIMITATIONS = [
  "PostgreSQL DDL subset only. This is a static review, not a PostgreSQL parser or execution simulator.",
  "The baseline must be a current CREATE TABLE snapshot. The migration is applied in memory in the order written.",
  "Data-dependent checks (existing NULLs, duplicates, orphaned foreign keys, row counts, table locks, and rewrite cost) require a real database and cannot be proven from SQL text.",
  "Unrecognized statements are reported for manual review and are not applied to the simulated schema. A green result never guarantees a safe production deployment."
];

function fail(message: string): never {
  throw new Error(message);
}

function lower(value: string): string {
  return value.toLocaleLowerCase("en-US");
}

function stripComments(source: string): string {
  let output = "";
  let quote: "'" | '"' | "" = "";
  let dollarTag = "";
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]!;
    const next = source[index + 1] || "";
    if (dollarTag) {
      if (source.startsWith(dollarTag, index)) {
        output += dollarTag;
        index += dollarTag.length - 1;
        dollarTag = "";
      } else output += char;
      continue;
    }
    if (quote) {
      output += char;
      if (char === quote) {
        if (next === quote) {
          output += next;
          index += 1;
        } else quote = "";
      } else if (char === "\\" && quote === "'") {
        output += next;
        index += 1;
      }
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      output += char;
      continue;
    }
    if (char === "$") {
      const match = /^\$[A-Za-z_0-9]*\$/.exec(source.slice(index));
      if (match) {
        dollarTag = match[0];
        output += dollarTag;
        index += dollarTag.length - 1;
        continue;
      }
    }
    if (char === "-" && next === "-") {
      while (index < source.length && source[index] !== "\n") index += 1;
      output += "\n";
      continue;
    }
    if (char === "/" && next === "*") {
      index += 2;
      while (index < source.length && !(source[index] === "*" && source[index + 1] === "/")) index += 1;
      if (index >= source.length) fail("Unclosed block comment in SQL.");
      index += 1;
      output += " ";
      continue;
    }
    output += char;
  }
  return output;
}

function splitStatements(source: string): SqlStatement[] {
  const clean = stripComments(source);
  const statements: SqlStatement[] = [];
  let start = 0;
  let line = 1;
  let startLine = 1;
  let depth = 0;
  let quote: "'" | '"' | "" = "";
  let dollarTag = "";
  for (let index = 0; index < clean.length; index += 1) {
    const char = clean[index]!;
    const next = clean[index + 1] || "";
    if (char === "\n") line += 1;
    if (dollarTag) {
      if (clean.startsWith(dollarTag, index)) {
        index += dollarTag.length - 1;
        dollarTag = "";
      }
      continue;
    }
    if (quote) {
      if (char === quote) {
        if (next === quote) index += 1;
        else quote = "";
      } else if (char === "\\" && quote === "'") index += 1;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === "$") {
      const match = /^\$[A-Za-z_0-9]*\$/.exec(clean.slice(index));
      if (match) {
        dollarTag = match[0];
        index += dollarTag.length - 1;
        continue;
      }
    }
    if (char === "(") depth += 1;
    else if (char === ")") depth = Math.max(0, depth - 1);
    else if (char === ";" && depth === 0) {
      const text = clean.slice(start, index).trim();
      if (text) statements.push({ text, line: startLine });
      start = index + 1;
      startLine = line;
    }
  }
  const finalText = clean.slice(start).trim();
  if (finalText) statements.push({ text: finalText, line: startLine });
  if (quote || dollarTag || depth !== 0) fail("SQL contains an unclosed string, dollar-quoted body, or parenthesis.");
  return statements;
}

function splitTopLevel(source: string, delimiter = ","): string[] {
  const parts: string[] = [];
  let start = 0;
  let depth = 0;
  let quote: "'" | '"' | "" = "";
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]!;
    const next = source[index + 1] || "";
    if (quote) {
      if (char === quote) {
        if (next === quote) index += 1;
        else quote = "";
      } else if (char === "\\" && quote === "'") index += 1;
      continue;
    }
    if (char === "'" || char === '"') quote = char;
    else if (char === "(") depth += 1;
    else if (char === ")") depth = Math.max(0, depth - 1);
    else if (char === delimiter && depth === 0) {
      parts.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }
  const tail = source.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function readIdentifier(source: string, start = 0): { value: string; end: number } | null {
  let index = start;
  while (/\s/.test(source[index] || "")) index += 1;
  const first = source[index];
  if (first === '"') {
    index += 1;
    let value = "";
    while (index < source.length) {
      if (source[index] === '"') {
        if (source[index + 1] === '"') {
          value += '"';
          index += 2;
          continue;
        }
        return { value, end: index + 1 };
      }
      value += source[index]!;
      index += 1;
    }
    fail("Unclosed quoted identifier.");
  }
  const match = /^[A-Za-z_][A-Za-z0-9_$]*/.exec(source.slice(index));
  return match ? { value: match[0], end: index + match[0].length } : null;
}

function readQualifiedIdentifier(source: string, start = 0): { value: string; end: number } | null {
  const first = readIdentifier(source, start);
  if (!first) return null;
  const parts = [first.value];
  let cursor = first.end;
  while (true) {
    let next = cursor;
    while (/\s/.test(source[next] || "")) next += 1;
    if (source[next] !== ".") break;
    const part = readIdentifier(source, next + 1);
    if (!part) fail("Expected an identifier after the schema qualifier.");
    parts.push(part.value);
    cursor = part.end;
  }
  return { value: parts.join("."), end: cursor };
}

function matchingParen(source: string, open: number): number {
  let depth = 0;
  let quote: "'" | '"' | "" = "";
  for (let index = open; index < source.length; index += 1) {
    const char = source[index]!;
    const next = source[index + 1] || "";
    if (quote) {
      if (char === quote) {
        if (next === quote) index += 1;
        else quote = "";
      } else if (char === "\\" && quote === "'") index += 1;
      continue;
    }
    if (char === "'" || char === '"') quote = char;
    else if (char === "(") depth += 1;
    else if (char === ")" && --depth === 0) return index;
  }
  fail("Unclosed parenthesis in table or constraint definition.");
}

function firstTopLevelKeyword(source: string, patterns: RegExp[]): number {
  let depth = 0;
  let quote: "'" | '"' | "" = "";
  let first = -1;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]!;
    const next = source[index + 1] || "";
    if (quote) {
      if (char === quote) {
        if (next === quote) index += 1;
        else quote = "";
      } else if (char === "\\" && quote === "'") index += 1;
      continue;
    }
    if (char === "'" || char === '"') quote = char;
    else if (char === "(") depth += 1;
    else if (char === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0 && (first < 0 || index < first)) {
      for (const pattern of patterns) {
        const match = pattern.exec(source.slice(index));
        if (match?.index === 0) {
          first = index;
          break;
        }
      }
    }
    if (first >= 0 && index >= first) break;
  }
  return first;
}

function identifierList(source: string): string[] {
  return splitTopLevel(source).map((part) => readIdentifier(part)?.value || "").filter(Boolean);
}

function readColumnType(rest: string): { type: string; nullable: boolean; defaultValue: string | null; primaryKey: boolean; unique: boolean; reference?: { table: string; columns: string[] } } {
  const markers = [
    /\bNOT\s+NULL\b/i, /\bNULL\b/i, /\bDEFAULT\b/i, /\bPRIMARY\s+KEY\b/i,
    /\bUNIQUE\b/i, /\bREFERENCES\b/i, /\bCHECK\b/i, /\bCOLLATE\b/i,
    /\bGENERATED\b/i, /\bCONSTRAINT\b/i
  ];
  const boundary = firstTopLevelKeyword(rest, markers);
  const type = (boundary < 0 ? rest : rest.slice(0, boundary)).trim() || "TEXT";
  const modifiers = boundary < 0 ? "" : rest.slice(boundary);
  const notNull = /\bNOT\s+NULL\b/i.test(modifiers);
  const primaryKey = /\bPRIMARY\s+KEY\b/i.test(modifiers);
  const unique = /\bUNIQUE\b/i.test(modifiers);
  const defaultMatch = /\bDEFAULT\b\s+((?:'(?:(?:''|\\.)|[^'])*')|(?:\$\$[\s\S]*?\$\$)|(?:[^\s,]+(?:\s*\([^)]*\))?))/i.exec(modifiers);
  const referencesMatch = /\bREFERENCES\b/i.exec(modifiers);
  let reference: { table: string; columns: string[] } | undefined;
  if (referencesMatch) {
    const target = readQualifiedIdentifier(modifiers, referencesMatch.index + referencesMatch[0].length);
    if (target) {
      let cursor = target.end;
      while (/\s/.test(modifiers[cursor] || "")) cursor += 1;
      let columns: string[] = [];
      if (modifiers[cursor] === "(") {
        const end = matchingParen(modifiers, cursor);
        columns = identifierList(modifiers.slice(cursor + 1, end));
      }
      reference = { table: target.value, columns };
    }
  }
  return {
    type: type.replace(/\s+/g, " ").trim(),
    nullable: !(notNull || primaryKey),
    defaultValue: defaultMatch?.[1]?.trim() || null,
    primaryKey,
    unique,
    ...(reference ? { reference } : {})
  };
}

function findTable(snapshot: Snapshot, name: string): SchemaTable | undefined {
  const exact = lower(name);
  const short = lower(name.split(".").pop() || name);
  return snapshot.tables.find((table) => lower(table.name) === exact || lower(table.name.split(".").pop() || table.name) === short);
}

function parseCreateTable(statement: string, snapshot: Snapshot, allowExisting = false): SchemaTable | null {
  const prefix = /^CREATE\s+TABLE\s+(IF\s+NOT\s+EXISTS\s+)?/i.exec(statement);
  if (!prefix) return null;
  const tableName = readQualifiedIdentifier(statement, prefix[0].length);
  if (!tableName) fail("Could not read the CREATE TABLE name.");
  const existing = findTable(snapshot, tableName.value);
  if (existing) {
    if (allowExisting || prefix[1]) return null;
    fail("Table " + tableName.value + " already exists in the simulated schema.");
  }
  let cursor = tableName.end;
  while (/\s/.test(statement[cursor] || "")) cursor += 1;
  if (statement[cursor] !== "(") fail("CREATE TABLE " + tableName.value + " has no column definition list.");
  const end = matchingParen(statement, cursor);
  const definitions = splitTopLevel(statement.slice(cursor + 1, end));
  const table: SchemaTable = { name: tableName.value, columns: [], foreignKeys: [], uniqueConstraints: [] };
  const pendingReferences: Array<{ columns: string[]; referencedTable: string; referencedColumns: string[]; name: string }> = [];

  for (let definition of definitions) {
    let constraintName = "";
    const namedConstraint = /^CONSTRAINT\s+/i.exec(definition);
    if (namedConstraint) {
      const identifier = readIdentifier(definition, namedConstraint[0].length);
      if (!identifier) fail("Could not parse a named table constraint.");
      constraintName = identifier.value;
      definition = definition.slice(identifier.end).trim();
    }
    if (/^PRIMARY\s+KEY\b/i.test(definition)) {
      const open = definition.indexOf("(");
      if (open < 0) continue;
      const close = matchingParen(definition, open);
      for (const name of identifierList(definition.slice(open + 1, close))) {
        const column = table.columns.find((item) => lower(item.name) === lower(name));
        if (column) {
          column.primaryKey = true;
          column.nullable = false;
        }
      }
      continue;
    }
    if (/^UNIQUE\b/i.test(definition)) {
      const open = definition.indexOf("(");
      if (open >= 0) {
        const close = matchingParen(definition, open);
        table.uniqueConstraints.push((constraintName || identifierList(definition.slice(open + 1, close)).join("_")) + ":" + identifierList(definition.slice(open + 1, close)).join(","));
      }
      continue;
    }
    if (/^FOREIGN\s+KEY\b/i.test(definition)) {
      const open = definition.indexOf("(");
      if (open < 0) continue;
      const close = matchingParen(definition, open);
      const columns = identifierList(definition.slice(open + 1, close));
      const referenceMatch = /\bREFERENCES\b/i.exec(definition.slice(close + 1));
      if (!referenceMatch) continue;
      const referenceText = definition.slice(close + 1);
      const target = readQualifiedIdentifier(referenceText, referenceMatch.index + referenceMatch[0].length);
      if (!target) continue;
      let targetCursor = target.end;
      while (/\s/.test(referenceText[targetCursor] || "")) targetCursor += 1;
      const targetColumns = referenceText[targetCursor] === "("
        ? identifierList(referenceText.slice(targetCursor + 1, matchingParen(referenceText, targetCursor)))
        : [];
      pendingReferences.push({ columns, referencedTable: target.value, referencedColumns: targetColumns, name: constraintName || "fk_" + table.name + "_" + columns.join("_") });
      continue;
    }
    if (/^(CHECK|EXCLUDE)\b/i.test(definition)) continue;

    const name = readIdentifier(definition);
    if (!name) fail("Could not parse a column in CREATE TABLE " + table.name + ".");
    const parsed = readColumnType(definition.slice(name.end).trim());
    table.columns.push({
      name: name.value,
      type: parsed.type,
      nullable: parsed.nullable,
      defaultValue: parsed.defaultValue,
      primaryKey: parsed.primaryKey,
      unique: parsed.unique
    });
    if (parsed.reference) {
      pendingReferences.push({
        columns: [name.value],
        referencedTable: parsed.reference.table,
        referencedColumns: parsed.reference.columns,
        name: "fk_" + table.name + "_" + name.value
      });
    }
  }

  const seen = new Set<string>();
  for (const item of pendingReferences) {
    const key = item.columns.map(lower).join(",") + "->" + lower(item.referencedTable);
    if (seen.has(key)) continue;
    seen.add(key);
    table.foreignKeys.push({
      name: item.name,
      columns: item.columns,
      referencedTable: item.referencedTable,
      referencedColumns: item.referencedColumns
    });
  }
  snapshot.tables.push(table);
  return table;
}

function parseIndex(statement: string, snapshot: Snapshot, allowExisting = false): SchemaIndex | null {
  const match = /^CREATE\s+(UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(IF\s+NOT\s+EXISTS\s+)?/i.exec(statement);
  if (!match) return null;
  const name = readQualifiedIdentifier(statement, match[0].length);
  if (!name) fail("Could not read index name.");
  const on = /\bON\b/i.exec(statement.slice(name.end));
  if (!on) fail("Could not find the table for index " + name.value + ".");
  const tableStart = name.end + on.index + on[0].length;
  const tableName = readQualifiedIdentifier(statement, tableStart);
  if (!tableName) fail("Could not read the table name for index " + name.value + ".");
  const open = statement.indexOf("(", tableName.end);
  if (open < 0) fail("Could not read indexed columns for " + name.value + ".");
  const columns = identifierList(statement.slice(open + 1, matchingParen(statement, open)));
  const existing = snapshot.indexes.find((item) => lower(item.name) === lower(name.value));
  if (existing) {
    if (allowExisting || match[2]) return null;
    fail("Index " + name.value + " already exists.");
  }
  if (!findTable(snapshot, tableName.value)) fail("Index " + name.value + " references missing table " + tableName.value + ".");
  const index = { name: name.value, table: tableName.value, columns, unique: Boolean(match[1]) };
  snapshot.indexes.push(index);
  return index;
}

function removeColumn(table: SchemaTable, columnName: string): boolean {
  const index = table.columns.findIndex((column) => lower(column.name) === lower(columnName));
  if (index < 0) return false;
  table.columns.splice(index, 1);
  table.foreignKeys = table.foreignKeys.filter((key) => !key.columns.some((name) => lower(name) === lower(columnName)));
  return true;
}

function parseForeignKey(definition: string, table: SchemaTable, name: string): SchemaForeignKey | null {
  const match = /\bFOREIGN\s+KEY\b/i.exec(definition);
  if (!match) return null;
  const open = definition.indexOf("(", match.index + match[0].length);
  if (open < 0) return null;
  const close = matchingParen(definition, open);
  const columns = identifierList(definition.slice(open + 1, close));
  const reference = /\bREFERENCES\b/i.exec(definition.slice(close + 1));
  if (!reference) return null;
  const rest = definition.slice(close + 1);
  const target = readQualifiedIdentifier(rest, reference.index + reference[0].length);
  if (!target) return null;
  let cursor = target.end;
  while (/\s/.test(rest[cursor] || "")) cursor += 1;
  const referencedColumns = rest[cursor] === "(" ? identifierList(rest.slice(cursor + 1, matchingParen(rest, cursor))) : [];
  return { name: name || "fk_" + table.name + "_" + columns.join("_"), columns, referencedTable: target.value, referencedColumns };
}

function applyAlterTable(operation: string, table: SchemaTable, snapshot: Snapshot, statement: SqlStatement, addFinding: (severity: ReviewSeverity, code: string, title: string, message: string) => void): void {
  const renameTable = /^RENAME\s+TO\s+/i.exec(operation);
  if (renameTable) {
    const next = readQualifiedIdentifier(operation, renameTable[0].length);
    if (!next) fail("Could not read the new table name.");
    const oldName = table.name;
    if (findTable(snapshot, next.value)) fail("Cannot rename " + oldName + ": " + next.value + " already exists.");
    table.name = next.value;
    for (const candidate of snapshot.tables) {
      for (const key of candidate.foreignKeys) if (lower(key.referencedTable) === lower(oldName)) key.referencedTable = next.value;
    }
    for (const index of snapshot.indexes) if (lower(index.table) === lower(oldName)) index.table = next.value;
    addFinding("high", "table_renamed", "Table renamed", "Renaming a table can break application queries, ORM mappings, reports, and database views that still use " + oldName + ".");
    return;
  }

  const renameColumn = /^RENAME\s+COLUMN\s+/i.exec(operation);
  if (renameColumn) {
    const oldColumn = readIdentifier(operation, renameColumn[0].length);
    if (!oldColumn) fail("Could not read the old column name.");
    const to = /\bTO\b/i.exec(operation.slice(oldColumn.end));
    if (!to) fail("Could not find TO in RENAME COLUMN.");
    const next = readIdentifier(operation, oldColumn.end + to.index + to[0].length);
    if (!next) fail("Could not read the new column name.");
    const column = table.columns.find((item) => lower(item.name) === lower(oldColumn.value));
    if (!column) fail("Column " + oldColumn.value + " does not exist in " + table.name + ".");
    if (table.columns.some((item) => lower(item.name) === lower(next.value))) fail("Column " + next.value + " already exists in " + table.name + ".");
    column.name = next.value;
    for (const key of table.foreignKeys) key.columns = key.columns.map((name) => lower(name) === lower(oldColumn.value) ? next.value : name);
    for (const candidate of snapshot.tables) {
      for (const key of candidate.foreignKeys) {
        if (lower(key.referencedTable) === lower(table.name)) {
          key.referencedColumns = key.referencedColumns.map((name) => lower(name) === lower(oldColumn.value) ? next.value : name);
        }
      }
    }
    addFinding("high", "column_renamed", "Column renamed", "Renaming " + table.name + "." + oldColumn.value + " can break queries, generated clients, indexes, and application code.");
    return;
  }

  const addColumn = /^ADD\s+(?:COLUMN\s+)?(IF\s+NOT\s+EXISTS\s+)?/i.exec(operation);
  if (addColumn) {
    const columnName = readIdentifier(operation, addColumn[0].length);
    if (!columnName) fail("Could not read the new column name.");
    if (table.columns.some((item) => lower(item.name) === lower(columnName.value))) {
      if (addColumn[1]) return;
      fail("Column " + columnName.value + " already exists in " + table.name + ".");
    }
    const parsed = readColumnType(operation.slice(columnName.end).trim());
    const column: SchemaColumn = {
      name: columnName.value,
      type: parsed.type,
      nullable: parsed.nullable,
      defaultValue: parsed.defaultValue,
      primaryKey: parsed.primaryKey,
      unique: parsed.unique
    };
    table.columns.push(column);
    if (parsed.reference) {
      table.foreignKeys.push({
        name: "fk_" + table.name + "_" + column.name,
        columns: [column.name],
        referencedTable: parsed.reference.table,
        referencedColumns: parsed.reference.columns
      });
      addFinding("high", "foreign_key_added", "Foreign key validation required", "The new reference may fail if existing rows in " + table.name + " contain values with no matching parent row.");
    }
    if (!column.nullable && !column.defaultValue) {
      addFinding("high", "not_null_column_added", "Required column added without a default", "Adding " + table.name + "." + column.name + " as NOT NULL without a default can fail on a populated table because existing rows have no value.");
    } else if (!column.nullable) {
      addFinding("medium", "required_column_added", "Required column added", "Verify the default is valid for existing rows and that new writes provide the intended value.");
    } else {
      addFinding("info", "column_added", "Nullable column added", "Adding a nullable column is usually compatible, but update application reads and writes before depending on it.");
    }
    return;
  }

  const dropColumn = /^DROP\s+(?:COLUMN\s+)?(IF\s+EXISTS\s+)?/i.exec(operation);
  if (dropColumn) {
    const columnName = readIdentifier(operation, dropColumn[0].length);
    if (!columnName) fail("Could not read the column to drop.");
    const removed = removeColumn(table, columnName.value);
    if (!removed && !dropColumn[1]) fail("Column " + columnName.value + " does not exist in " + table.name + ".");
    if (removed) addFinding("critical", "column_dropped", "Column drop causes data loss", "Dropping " + table.name + "." + columnName.value + " permanently removes the column and its stored values. Check application dependencies and backups first.");
    return;
  }

  const alterColumn = /^ALTER\s+(?:COLUMN\s+)?/i.exec(operation);
  if (alterColumn) {
    const columnName = readIdentifier(operation, alterColumn[0].length);
    if (!columnName) fail("Could not read the column to alter.");
    const column = table.columns.find((item) => lower(item.name) === lower(columnName.value));
    if (!column) fail("Column " + columnName.value + " does not exist in " + table.name + ".");
    const tail = operation.slice(columnName.end).trim();
    const typeChange = /^(?:SET\s+DATA\s+TYPE|TYPE)\s+/i.exec(tail);
    if (typeChange) {
      const typeSource = tail.slice(typeChange[0].length);
      const using = /\bUSING\b/i.exec(typeSource);
      const nextType = (using ? typeSource.slice(0, using.index) : typeSource).trim().replace(/\s+/g, " ");
      if (!nextType) fail("The target data type is missing.");
      if (lower(nextType) !== lower(column.type)) {
        const fromLength = /\b(?:VAR)?CHARACTER?\s+VARYING\s*\(\s*(\d+)\s*\)|\bVARCHAR\s*\(\s*(\d+)\s*\)/i.exec(column.type);
        const toLength = /\b(?:VAR)?CHARACTER?\s+VARYING\s*\(\s*(\d+)\s*\)|\bVARCHAR\s*\(\s*(\d+)\s*\)/i.exec(nextType);
        const oldSize = Number(fromLength?.[1] || fromLength?.[2] || 0);
        const newSize = Number(toLength?.[1] || toLength?.[2] || 0);
        const narrowing = (oldSize > 0 && newSize > 0 && newSize < oldSize) ||
          (/\bBIGINT\b/i.test(column.type) && /\bSMALLINT\b/i.test(nextType)) ||
          (/\bINTEGER\b/i.test(column.type) && /\bSMALLINT\b/i.test(nextType));
        column.type = nextType;
        addFinding(narrowing ? "high" : "medium", "column_type_changed", narrowing ? "Potentially narrowing type change" : "Column type changed", narrowing
          ? "Changing " + table.name + "." + column.name + " from " + (fromLength ? fromLength[0] : "a wider type") + " to " + nextType + " may truncate or reject existing values. Inspect the data and conversion expression."
          : "Changing " + table.name + "." + column.name + " from " + (fromLength ? fromLength[0] : "the previous type") + " to " + nextType + " may rewrite the table, fail on incompatible values, or hold locks depending on PostgreSQL version and data.");
      }
      return;
    }
    if (/^SET\s+NOT\s+NULL\b/i.test(tail)) {
      if (column.nullable) {
        column.nullable = false;
        addFinding("high", "not_null_enforced", "NOT NULL may fail on existing rows", "PostgreSQL will reject this change while any existing row in " + table.name + "." + column.name + " is NULL. Validate and backfill before enforcing it.");
      }
      return;
    }
    if (/^DROP\s+NOT\s+NULL\b/i.test(tail)) {
      if (!column.nullable) {
        column.nullable = true;
        addFinding("medium", "not_null_removed", "NOT NULL constraint removed", "The column can now contain NULL values. Check application assumptions and downstream consumers.");
      }
      return;
    }
    if (/^SET\s+DEFAULT\b/i.test(tail)) {
      column.defaultValue = tail.replace(/^SET\s+DEFAULT\s+/i, "").trim() || null;
      addFinding("info", "default_changed", "Column default changed", "A new default affects future inserts; it does not backfill existing rows.");
      return;
    }
    if (/^DROP\s+DEFAULT\b/i.test(tail)) {
      column.defaultValue = null;
      addFinding("info", "default_removed", "Column default removed", "Future inserts must provide a value when the column is required.");
      return;
    }
    fail("Unsupported ALTER COLUMN operation: " + tail);
  }

  const addConstraint = /^ADD\s+(?:CONSTRAINT\s+)?/i.exec(operation);
  if (addConstraint) {
    let rest = operation.slice(addConstraint[0].length);
    let constraintName = "";
    if (/^CONSTRAINT\b/i.test(rest)) {
      const parsedName = readIdentifier(rest, "CONSTRAINT".length);
      if (parsedName) {
        constraintName = parsedName.value;
        rest = rest.slice(parsedName.end).trim();
      }
    } else {
      const possibleName = readIdentifier(rest);
      if (possibleName && !/^(FOREIGN|UNIQUE|PRIMARY|CHECK|EXCLUDE)$/i.test(possibleName.value)) {
        const afterName = rest.slice(possibleName.end).trim();
        if (/^(FOREIGN|UNIQUE|PRIMARY|CHECK|EXCLUDE)\b/i.test(afterName)) {
          constraintName = possibleName.value;
          rest = afterName;
        }
      }
    }
    const foreignKey = parseForeignKey(rest, table, constraintName);
    if (foreignKey) {
      if (table.foreignKeys.some((item) => lower(item.name) === lower(foreignKey.name))) fail("Constraint " + foreignKey.name + " already exists.");
      table.foreignKeys.push(foreignKey);
      addFinding("high", "foreign_key_added", "Foreign key validation required", "Adding this foreign key can fail if existing rows contain orphaned values. Validate the data and consider a staged NOT VALID / VALIDATE CONSTRAINT rollout.");
      return;
    }
    if (/^UNIQUE\b/i.test(rest) || /^PRIMARY\s+KEY\b/i.test(rest)) {
      addFinding("medium", "key_constraint_added", "Key constraint added", "The constraint can fail if existing rows contain duplicates or NULL values. Validate the data before applying it.");
      table.uniqueConstraints.push(constraintName || "unnamed:" + rest.slice(0, 80));
      return;
    }
    fail("Unsupported ADD CONSTRAINT operation.");
  }

  const dropConstraint = /^DROP\s+CONSTRAINT\s+(IF\s+EXISTS\s+)?/i.exec(operation);
  if (dropConstraint) {
    const name = readIdentifier(operation, dropConstraint[0].length);
    if (!name) fail("Could not read the constraint name.");
    const index = table.foreignKeys.findIndex((item) => lower(item.name) === lower(name.value));
    if (index >= 0) {
      table.foreignKeys.splice(index, 1);
      addFinding("medium", "foreign_key_dropped", "Foreign-key protection removed", "Dropping " + name.value + " removes referential-integrity enforcement between tables.");
    } else {
      const uniqueIndex = table.uniqueConstraints.findIndex((item) => lower(item.split(":")[0] || item) === lower(name.value));
      if (uniqueIndex >= 0) table.uniqueConstraints.splice(uniqueIndex, 1);
      addFinding("medium", "constraint_dropped", "Constraint removed", "Dropping constraint " + name.value + " may remove a uniqueness or integrity guarantee. Confirm the application still enforces the intended rule.");
    }
    return;
  }

  fail("Unsupported ALTER TABLE operation: " + operation);
}

function applyMigrationStatement(statement: SqlStatement, snapshot: Snapshot, addFinding: (severity: ReviewSeverity, code: string, title: string, message: string, item?: SqlStatement) => void): void {
  const sql = statement.text.trim();
  if (/^(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)\b/i.test(sql)) return;
  if (/^CREATE\s+TABLE\b/i.test(sql)) {
    const table = parseCreateTable(sql, snapshot);
    if (table) addFinding("info", "table_added", "Table created", "A new table " + table.name + " is introduced.", statement.text && statement);
    return;
  }
  if (/^CREATE\s+(?:UNIQUE\s+)?INDEX\b/i.test(sql)) {
    const index = parseIndex(sql, snapshot);
    if (index) addFinding(index.unique ? "medium" : "info", index.unique ? "unique_index_added" : "index_added", index.unique ? "Unique index added" : "Index added", index.unique
      ? "A unique index can fail if duplicate values already exist in " + index.table + "."
      : "The index may improve reads but adds write overhead and consumes storage.", statement);
    return;
  }
  const dropTable = /^DROP\s+TABLE\s+(IF\s+EXISTS\s+)?/i.exec(sql);
  if (dropTable) {
    const name = readQualifiedIdentifier(sql, dropTable[0].length);
    if (!name) fail("Could not read the table to drop.");
    const index = snapshot.tables.findIndex((item) => lower(item.name) === lower(name.value));
    if (index < 0 && !dropTable[1]) fail("Table " + name.value + " does not exist.");
    if (index >= 0) {
      snapshot.tables.splice(index, 1);
      snapshot.indexes = snapshot.indexes.filter((item) => lower(item.table) !== lower(name.value));
      addFinding("critical", "table_dropped", "Table drop causes data loss", "Dropping " + name.value + " removes the table and all stored rows. Verify backups, dependencies, retention rules, and a recovery plan.", statement);
    }
    return;
  }
  const dropIndex = /^DROP\s+INDEX\s+(?:CONCURRENTLY\s+)?(IF\s+EXISTS\s+)?/i.exec(sql);
  if (dropIndex) {
    const name = readQualifiedIdentifier(sql, dropIndex[0].length);
    if (!name) fail("Could not read the index to drop.");
    const index = snapshot.indexes.findIndex((item) => lower(item.name) === lower(name.value));
    if (index < 0 && !dropIndex[1]) fail("Index " + name.value + " does not exist.");
    if (index >= 0) snapshot.indexes.splice(index, 1);
    addFinding("medium", "index_dropped", "Index removed", "Dropping an index may slow queries or remove a uniqueness guarantee. Check query plans and constraints before applying.", statement);
    return;
  }
  const truncate = /^TRUNCATE\s+(?:TABLE\s+)?/i.exec(sql);
  if (truncate) {
    const name = readQualifiedIdentifier(sql, truncate[0].length);
    addFinding("critical", "table_truncated", "TRUNCATE removes table data", "TRUNCATE permanently removes rows from " + (name?.value || "the target table") + ". Confirm this is an intentional data operation and that rollback requirements are understood.", statement);
    return;
  }
  const alter = /^ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?/i.exec(sql);
  if (alter) {
    const tableName = readQualifiedIdentifier(sql, alter[0].length);
    if (!tableName) fail("Could not read the ALTER TABLE target.");
    const table = findTable(snapshot, tableName.value);
    if (!table) fail("ALTER TABLE references missing table " + tableName.value + ".");
    const operations = splitTopLevel(sql.slice(tableName.end));
    for (const operation of operations) {
      applyAlterTable(operation, table, snapshot, statement, (severity, code, title, message) => {
        addFinding(severity, code, title, message, statement);
      });
    }
    return;
  }
  if (/^(INSERT|UPDATE|DELETE|MERGE)\b/i.test(sql)) {
    addFinding("manual", "data_migration", "Data migration requires manual review", "This migration changes row data. The static schema review cannot inspect predicates, affected row counts, locks, or rollback behavior.", statement);
    return;
  }
  addFinding("manual", "unsupported_statement", "Statement not analyzed", "ERD Craft does not analyze this statement yet. Review its data, locking, permission, extension, and rollback effects manually before deployment.", statement);
}

function compareSnapshots(before: Snapshot, after: Snapshot): { changes: TableChange[]; indexChanges: SchemaChange[] } {
  const changes: TableChange[] = [];
  const beforeTables = new Map(before.tables.map((table) => [lower(table.name), table]));
  const afterTables = new Map(after.tables.map((table) => [lower(table.name), table]));
  for (const [key, table] of afterTables) {
    const previous = beforeTables.get(key);
    if (!previous) {
      changes.push({ kind: "added", table: table.name, columns: table.columns.map((column) => ({ kind: "added", name: column.name, details: [column.type, column.nullable ? "nullable" : "not null"] })) });
      continue;
    }
    const columnChanges: SchemaChange[] = [];
    const oldColumns = new Map(previous.columns.map((column) => [lower(column.name), column]));
    const newColumns = new Map(table.columns.map((column) => [lower(column.name), column]));
    for (const [columnKey, column] of newColumns) {
      const old = oldColumns.get(columnKey);
      if (!old) {
        columnChanges.push({ kind: "added", name: column.name, details: [column.type, column.nullable ? "nullable" : "not null"] });
        continue;
      }
      const details: string[] = [];
      if (old.type !== column.type) details.push("Type: " + old.type + " → " + column.type);
      if (old.nullable !== column.nullable) details.push(column.nullable ? "Now nullable" : "Now NOT NULL");
      if (old.defaultValue !== column.defaultValue) details.push("Default changed");
      if (old.primaryKey !== column.primaryKey) details.push(column.primaryKey ? "Primary key added" : "Primary key removed");
      if (old.unique !== column.unique) details.push(column.unique ? "Unique constraint added" : "Unique constraint removed");
      if (details.length) columnChanges.push({ kind: "modified", name: column.name, details });
    }
    for (const [columnKey, column] of oldColumns) {
      if (!newColumns.has(columnKey)) columnChanges.push({ kind: "removed", name: column.name, details: [column.type] });
    }
    const oldForeignKeys = new Set(previous.foreignKeys.map((item) => lower(item.name) + ":" + lower(item.referencedTable) + ":" + item.columns.join(",") + ":" + item.referencedColumns.join(",")));
    const newForeignKeys = new Set(table.foreignKeys.map((item) => lower(item.name) + ":" + lower(item.referencedTable) + ":" + item.columns.join(",") + ":" + item.referencedColumns.join(",")));
    for (const item of newForeignKeys) if (!oldForeignKeys.has(item)) columnChanges.push({ kind: "modified", name: "Foreign key", details: ["Added " + item] });
    for (const item of oldForeignKeys) if (!newForeignKeys.has(item)) columnChanges.push({ kind: "modified", name: "Foreign key", details: ["Removed " + item] });
    if (columnChanges.length) changes.push({ kind: "modified", table: table.name, columns: columnChanges });
  }
  for (const [key, table] of beforeTables) {
    if (!afterTables.has(key)) {
      changes.push({ kind: "removed", table: table.name, columns: table.columns.map((column) => ({ kind: "removed", name: column.name, details: [column.type] })) });
    }
  }

  const oldIndexes = new Map(before.indexes.map((index) => [lower(index.name), index]));
  const newIndexes = new Map(after.indexes.map((index) => [lower(index.name), index]));
  const indexChanges: SchemaChange[] = [];
  for (const [key, index] of newIndexes) {
    if (!oldIndexes.has(key)) indexChanges.push({ kind: "added", name: index.name, details: [index.unique ? "Unique" : "Non-unique", index.table + "(" + index.columns.join(", ") + ")"] });
  }
  for (const [key, index] of oldIndexes) {
    if (!newIndexes.has(key)) indexChanges.push({ kind: "removed", name: index.name, details: [index.table + "(" + index.columns.join(", ") + ")"] });
  }
  return { changes, indexChanges };
}

export function reviewMigration(baselineSql: string, migrationSql: string): MigrationReview {
  if (typeof baselineSql !== "string" || !baselineSql.trim()) fail("Paste the current schema snapshot before reviewing a migration.");
  if (typeof migrationSql !== "string" || !migrationSql.trim()) fail("Paste the proposed migration SQL.");
  if (baselineSql.length > MAX_SQL_LENGTH || migrationSql.length > MAX_SQL_LENGTH) fail("Each SQL input is limited to 100 KB.");
  const baseline = splitStatements(baselineSql);
  const migration = splitStatements(migrationSql);
  if (baseline.length === 0) fail("The baseline schema is empty.");
  if (migration.length === 0) fail("The migration contains no SQL statements.");

  const before: Snapshot = { tables: [], indexes: [] };
  for (const statement of baseline) {
    const sql = statement.text.trim();
    if (/^CREATE\s+TABLE\b/i.test(sql)) parseCreateTable(sql, before);
    else if (/^CREATE\s+(?:UNIQUE\s+)?INDEX\b/i.test(sql)) parseIndex(sql, before);
    else fail("The baseline supports CREATE TABLE and CREATE [UNIQUE] INDEX statements only. Unsupported baseline statement at line " + statement.line + ".");
  }
  if (!before.tables.length) fail("The baseline must contain at least one supported CREATE TABLE statement.");

  const after: Snapshot = structuredClone(before);
  const findings: ReviewFinding[] = [];
  let findingId = 0;
  const addFinding = (severity: ReviewSeverity, code: string, title: string, message: string, statement?: SqlStatement) => {
    findings.push({
      id: "finding-" + (++findingId),
      severity,
      code,
      title,
      message,
      statement: statement?.text || "",
      line: statement?.line || 1
    });
  };

  for (const statement of migration) {
    try {
      applyMigrationStatement(statement, after, (severity, code, title, message, source) => addFinding(severity, code, title, message, source || statement));
    } catch (error) {
      addFinding("manual", "statement_parse_error", "Could not safely analyze statement", (error instanceof Error ? error.message : "Unknown SQL parsing error") + " This statement was not applied to the simulated schema.", statement);
    }
  }

  const comparison = compareSnapshots(before, after);
  const counts = {
    tablesAdded: comparison.changes.filter((item) => item.kind === "added").length,
    tablesRemoved: comparison.changes.filter((item) => item.kind === "removed").length,
    columnsAdded: comparison.changes.reduce((sum, table) => sum + table.columns.filter((column) => column.kind === "added").length, 0),
    columnsRemoved: comparison.changes.reduce((sum, table) => sum + table.columns.filter((column) => column.kind === "removed").length, 0),
    columnsModified: comparison.changes.reduce((sum, table) => sum + table.columns.filter((column) => column.kind === "modified").length, 0),
    findings: findings.length,
    critical: findings.filter((item) => item.severity === "critical").length,
    high: findings.filter((item) => item.severity === "high").length,
    medium: findings.filter((item) => item.severity === "medium").length,
    info: findings.filter((item) => item.severity === "info").length,
    manual: findings.filter((item) => item.severity === "manual").length
  };
  const weights: Record<ReviewSeverity, number> = { critical: 40, high: 24, medium: 12, manual: 16, info: 2 };
  const score = Math.min(100, findings.reduce((sum, finding) => sum + weights[finding.severity], 0));
  const verdict: MigrationReview["verdict"] = counts.critical > 0
    ? "high-risk"
    : counts.high > 0
      ? "review-required"
      : counts.manual > 0
        ? "manual-review"
        : counts.medium > 0
          ? "review-recommended"
          : "no-high-risk-detected";

  const severityOrder: Record<ReviewSeverity, number> = { critical: 0, high: 1, medium: 2, manual: 3, info: 4 };
  findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || a.line - b.line);
  return {
    dialect: "postgres",
    verdict,
    score,
    summary: counts,
    changes: comparison.changes,
    indexChanges: comparison.indexChanges,
    findings,
    limitations: LIMITATIONS
  };
}

export const MIGRATION_REVIEW_LIMITS = Object.freeze({ maxSqlCharacters: MAX_SQL_LENGTH });
