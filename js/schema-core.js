(function (root) {
  "use strict";
  const BACKTICK = String.fromCharCode(96);
  const LIMITS = { schemaBytes: 2 * 1024 * 1024, tables: 500, fields: 300, relations: 2000 };
  const FIELD_KEYS = new Set(["", "PK", "FK", "UK", "IDX"]);
  const RELATION_TYPES = new Set(["1m", "11", "mm"]);
  const TABLE_BADGES = new Set(["content", "crm", "session", "system", "junction", "custom"]);

  function fail(message) { throw new Error(message); }
  function record(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
  function text(value, label, max, required) {
    if (typeof value !== "string") {
      if (required) fail(label + " must be text.");
      return "";
    }
    const result = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
    if (required && !result) fail(label + " cannot be empty.");
    if (result.length > max) fail(label + " exceeds " + max + " characters.");
    return result;
  }
  const RESERVED_IDS = new Set(["__proto__", "prototype", "constructor", "tostring", "valueof", "hasownproperty"]);
  function slug(value, fallback) {
    const result = String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 96);
    return result && !RESERVED_IDS.has(result) ? result : fallback;
  }
  function idValue(value, fallback) {
    return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value) && !RESERVED_IDS.has(value.toLowerCase())
      ? value : fallback;
  }

  function normalizeSchema(input) {
    if (!record(input)) fail("Schema must be a JSON object.");
    let serialized;
    try { serialized = JSON.stringify(input); } catch { fail("Schema cannot be serialized."); }
    if (!serialized || serialized.length > LIMITS.schemaBytes) fail("Schema exceeds the 2 MB limit.");

    const rawTables = Array.isArray(input.tables) ? input.tables : input.nodes;
    const rawRelations = Array.isArray(input.relations) ? input.relations : (input.edges || []);
    if (!Array.isArray(rawTables)) fail("Schema must contain a tables array.");
    if (!Array.isArray(rawRelations)) fail("Schema relations must be an array.");
    if (rawTables.length > LIMITS.tables) fail("A schema can contain up to 500 tables.");
    if (rawRelations.length > LIMITS.relations) fail("A schema can contain up to 2,000 relationships.");

    const usedIds = new Set();
    const usedNames = new Set();
    const tables = rawTables.map((raw, index) => {
      if (!record(raw)) fail("Table " + (index + 1) + " must be an object.");
      const name = text(raw.name, "Table name", 128, true);
      const id = idValue(raw.id, slug(name, "table_" + (index + 1)));
      if (usedIds.has(id)) fail("Duplicate table id: " + id);
      if (usedNames.has(name.toLowerCase())) fail("Duplicate table name: " + name);
      usedIds.add(id); usedNames.add(name.toLowerCase());

      const rawFields = Array.isArray(raw.fields) ? raw.fields : [];
      if (rawFields.length > LIMITS.fields) fail("Table " + name + " has more than 300 fields.");
      const fieldNames = new Set();
      const fields = rawFields.map((field) => {
        if (!record(field)) fail("Fields in " + name + " must be objects.");
        const n = text(field.n, "Field name", 128, true);
        if (fieldNames.has(n.toLowerCase())) fail("Duplicate field " + n + " in " + name + ".");
        fieldNames.add(n.toLowerCase());
        const k = typeof field.k === "string" && FIELD_KEYS.has(field.k.toUpperCase()) ? field.k.toUpperCase() : "";
        const t = text(typeof field.t === "string" ? field.t : "TEXT", "Field type", 100, false) || "TEXT";
        const d = text(typeof field.d === "string" ? field.d : "", "Field description", 500, false);
        return { k, n, t, d };
      });
      const rawUniqueConstraints = Array.isArray(raw.uniqueConstraints) ? raw.uniqueConstraints : [];
      if (rawUniqueConstraints.length > 100) fail("Table " + name + " has too many composite unique constraints.");
      const uniqueConstraints = rawUniqueConstraints.map((group) => {
        if (!Array.isArray(group) || group.length < 2 || group.length > LIMITS.fields) {
          fail("Composite unique constraints must reference between 2 and 300 fields.");
        }
        const columns = group.map(value => text(value, "Unique field", 128, true));
        const uniqueColumns = new Set(columns.map(value => value.toLowerCase()));
        if (uniqueColumns.size !== columns.length) fail("A composite unique constraint repeats a field.");
        if (columns.some(column => !fieldNames.has(column.toLowerCase()))) {
          fail("A composite unique constraint references a missing field in " + name + ".");
        }
        return columns;
      });
      const x = Number.isFinite(Number(raw.x)) ? Number(raw.x) : 0;
      const y = Number.isFinite(Number(raw.y)) ? Number(raw.y) : 0;
      if (Math.abs(x) > 1000000 || Math.abs(y) > 1000000) fail("Table coordinates exceed the canvas safety limit.");
      const badge = typeof raw.badge === "string" && TABLE_BADGES.has(raw.badge.toLowerCase()) ? raw.badge.toLowerCase() : "custom";
      const ico = text(typeof raw.ico === "string" ? raw.ico : "", "Table icon", 16, false) || "📄";
      return { id, name, ico, badge, x, y, fields, uniqueConstraints };
    });

    const tableIds = new Set(tables.map(table => table.id));
    const relationIds = new Set();
    const relations = rawRelations.map((raw, index) => {
      if (!record(raw)) fail("Relationships must be objects.");
      const from = idValue(raw.from, "");
      const to = idValue(raw.to, "");
      if (!from || !to || !tableIds.has(from) || !tableIds.has(to)) fail("A relationship points to a missing table.");
      let id = idValue(raw.id, "relation_" + (index + 1));
      if (relationIds.has(id)) id = "relation_" + (index + 1);
      if (relationIds.has(id)) fail("Duplicate relationship id.");
      relationIds.add(id);
      const fromFields = Array.isArray(raw.fromFields) ? raw.fromFields.map(v => text(v, "Referenced field", 128, true)) : [];
      const toFields = Array.isArray(raw.toFields) ? raw.toFields.map(v => text(v, "Foreign-key field", 128, true)) : [];
      if (fromFields.length !== toFields.length) fail("Foreign-key mappings need matching field counts.");
      const parent = tables.find(table => table.id === from);
      const child = tables.find(table => table.id === to);
      if (fromFields.some(v => !parent.fields.some(field => field.n.toLowerCase() === v.toLowerCase()))) fail("A relationship references a missing parent field.");
      if (toFields.some(v => !child.fields.some(field => field.n.toLowerCase() === v.toLowerCase()))) fail("A relationship references a missing child field.");
      const col = typeof raw.col === "string" && /^#[0-9a-f]{6}$/i.test(raw.col) ? raw.col : "#7dd87d";
      const type = typeof raw.type === "string" && RELATION_TYPES.has(raw.type) ? raw.type : "1m";
      const label = text(typeof raw.label === "string" ? raw.label : "", "Relationship label", 80, false);
      return { id, from, to, type, label, col, fromFields, toFields };
    });
    return { tables, relations };
  }

  function stripComments(source) {
    let out = "", quote = "";
    for (let i = 0; i < source.length; i += 1) {
      const ch = source[i], next = source[i + 1];
      if (quote) {
        out += ch;
        if (ch === quote) {
          if (next === quote && quote !== "]") { out += next; i += 1; }
          else quote = "";
        }
        continue;
      }
      if (ch === "'" || ch === '"' || ch === BACKTICK) { quote = ch; out += ch; continue; }
      if (ch === "[") { quote = "]"; out += ch; continue; }
      if (ch === "-" && next === "-") { while (i < source.length && source[i] !== "\n") i += 1; out += "\n"; continue; }
      if (ch === "/" && next === "*") { i += 2; while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i += 1; i += 1; out += " "; continue; }
      out += ch;
    }
    return out;
  }

  function readIdentifier(source, start) {
    let i = start;
    while (/\s/.test(source[i] || "")) i += 1;
    const first = source[i];
    if (first === '"' || first === BACKTICK || first === "[") {
      const close = first === "[" ? "]" : first;
      i += 1;
      let value = "";
      while (i < source.length) {
        if (source[i] === close) {
          if (source[i + 1] === close) { value += close; i += 2; continue; }
          return { value, end: i + 1 };
        }
        value += source[i++];
      }
      fail("Unclosed quoted identifier in SQL.");
    }
    const match = /^[A-Za-z_][A-Za-z0-9_$]*/.exec(source.slice(i));
    return match ? { value: match[0], end: i + match[0].length } : null;
  }

  function readQualified(source, start) {
    const parts = [];
    let first = readIdentifier(source, start);
    if (!first) return null;
    parts.push(first.value);
    let cursor = first.end;
    while (true) {
      let i = cursor;
      while (/\s/.test(source[i] || "")) i += 1;
      if (source[i] !== ".") break;
      first = readIdentifier(source, i + 1);
      if (!first) fail("Expected an identifier after schema qualifier.");
      parts.push(first.value); cursor = first.end;
    }
    return { value: parts.join("."), end: cursor };
  }

  function closeParen(source, open) {
    let depth = 0, quote = "";
    for (let i = open; i < source.length; i += 1) {
      const ch = source[i];
      if (quote) {
        if (ch === quote) {
          if (source[i + 1] === quote && quote !== "]") i += 1;
          else quote = "";
        }
        continue;
      }
      if (ch === "'" || ch === '"' || ch === BACKTICK) quote = ch;
      else if (ch === "[") quote = "]";
      else if (ch === "(") depth += 1;
      else if (ch === ")" && --depth === 0) return i;
    }
    fail("Unclosed parenthesis in CREATE TABLE statement.");
  }

  function splitTopLevel(source, delimiter) {
    const out = [];
    let start = 0, depth = 0, quote = "";
    for (let i = 0; i < source.length; i += 1) {
      const ch = source[i];
      if (quote) {
        if (ch === quote) {
          if (source[i + 1] === quote && quote !== "]") i += 1;
          else quote = "";
        }
        continue;
      }
      if (ch === "'" || ch === '"' || ch === BACKTICK) quote = ch;
      else if (ch === "[") quote = "]";
      else if (ch === "(") depth += 1;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      else if (ch === delimiter && depth === 0) { out.push(source.slice(start, i).trim()); start = i + 1; }
    }
    const last = source.slice(start).trim();
    if (last) out.push(last);
    return out;
  }

  function topKeyword(source, pattern) {
    let depth = 0, quote = "";
    for (let i = 0; i < source.length; i += 1) {
      const ch = source[i];
      if (quote) {
        if (ch === quote) {
          if (source[i + 1] === quote && quote !== "]") i += 1;
          else quote = "";
        }
        continue;
      }
      if (ch === "'" || ch === '"' || ch === BACKTICK) quote = ch;
      else if (ch === "[") quote = "]";
      else if (ch === "(") depth += 1;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      else if (depth === 0) {
        const found = pattern.exec(source.slice(i));
        if (found && found.index === 0) return { index: i, text: found[0] };
      }
    }
    return null;
  }

  function identifierList(source) {
    return splitTopLevel(source, ",").map(part => {
      const value = readIdentifier(part, 0);
      return value ? value.value : "";
    }).filter(Boolean);
  }

  function references(source) {
    const keyword = topKeyword(source, /\bREFERENCES\b/i);
    if (!keyword) return null;
    const table = readQualified(source, keyword.index + keyword.text.length);
    if (!table) return null;
    let cursor = table.end;
    while (/\s/.test(source[cursor] || "")) cursor += 1;
    let fields = [];
    if (source[cursor] === "(") {
      const end = closeParen(source, cursor);
      fields = identifierList(source.slice(cursor + 1, end));
    }
    return { table: table.value, fields };
  }

  function constraintColumns(source, keyword) {
    const match = topKeyword(source, keyword);
    if (!match) return [];
    const open = source.indexOf("(", match.index + match.text.length);
    if (open < 0) return [];
    const end = closeParen(source, open);
    return identifierList(source.slice(open + 1, end));
  }

  function typePrefix(source) {
    const rules = [
      /\bNOT\s+NULL\b/i, /\bNULL\b/i, /\bDEFAULT\b/i, /\bPRIMARY\s+KEY\b/i,
      /\bUNIQUE\b/i, /\bREFERENCES\b/i, /\bCHECK\b/i, /\bCOLLATE\b/i,
      /\bGENERATED\b/i, /\bAUTO_INCREMENT\b/i, /\bAUTOINCREMENT\b/i, /\bCONSTRAINT\b/i
    ];
    let first = null;
    for (const rule of rules) {
      const match = topKeyword(source, rule);
      if (match && (first === null || match.index < first)) first = match.index;
    }
    return (first === null ? source : source.slice(0, first)).trim() || "TEXT";
  }

  function uniqueId(name, used, index) {
    const base = slug(name, "table_" + index);
    let id = base, suffix = 2;
    while (used.has(id)) { id = base.slice(0, 88) + "_" + suffix++; }
    used.add(id);
    return id;
  }

  function parseSQL(sql) {
    if (typeof sql !== "string" || !sql.trim()) fail("Paste a SQL schema to import.");
    if (sql.length > 1024 * 1024) fail("SQL import is limited to 1 MB.");
    const source = stripComments(sql);
    const pattern = /\bCREATE\s+TABLE\b/ig;
    const tables = [], pending = [], warnings = [], usedIds = new Set();
    let match;

    while ((match = pattern.exec(source)) !== null) {
      let cursor = pattern.lastIndex;
      while (/\s/.test(source[cursor] || "")) cursor += 1;
      const optional = /^IF\s+NOT\s+EXISTS\b/i.exec(source.slice(cursor));
      if (optional) cursor += optional[0].length;
      const tableId = readQualified(source, cursor);
      if (!tableId) { warnings.push("Skipped a CREATE TABLE statement with an unsupported name."); continue; }
      cursor = tableId.end;
      while (/\s/.test(source[cursor] || "")) cursor += 1;
      if (source[cursor] !== "(") { warnings.push("Skipped " + tableId.value + ": column list not found."); continue; }
      const end = closeParen(source, cursor);
      const body = source.slice(cursor + 1, end);
      const fields = [], constraints = [], uniqueConstraints = [];

      for (let definition of splitTopLevel(body, ",")) {
        if (/^CONSTRAINT\b/i.test(definition)) {
          const constraintName = readIdentifier(definition, "CONSTRAINT".length);
          if (constraintName) definition = definition.slice(constraintName.end).trim();
        }
        if (/^PRIMARY\s+KEY\b/i.test(definition)) {
          constraints.push({ type: "PK", fields: constraintColumns(definition, /\bPRIMARY\s+KEY\b/i) });
          continue;
        }
        if (/^UNIQUE\b/i.test(definition)) {
          constraints.push({ type: "UK", fields: constraintColumns(definition, /\bUNIQUE\b/i) });
          continue;
        }
        if (/^FOREIGN\s+KEY\b/i.test(definition)) {
          const localFields = constraintColumns(definition, /\bFOREIGN\s+KEY\b/i);
          const open = definition.indexOf("(");
          const localEnd = open >= 0 ? closeParen(definition, open) : -1;
          const ref = localEnd >= 0 ? references(definition.slice(localEnd + 1)) : null;
          if (localFields.length && ref) constraints.push({ type: "FK", fields: localFields, references: ref });
          else warnings.push("Skipped an unsupported foreign-key constraint in " + tableId.value + ".");
          continue;
        }
        if (/^(CHECK|INDEX|KEY)\b/i.test(definition)) continue;

        const fieldId = readIdentifier(definition, 0);
        if (!fieldId) { warnings.push("Skipped an unsupported column in " + tableId.value + "."); continue; }
        const rest = definition.slice(fieldId.end).trim();
        const field = { k: "", n: fieldId.value, t: typePrefix(rest), d: "" };
        if (topKeyword(rest, /\bPRIMARY\s+KEY\b/i)) field.k = "PK";
        else if (topKeyword(rest, /\bUNIQUE\b/i)) field.k = "UK";
        const ref = references(rest);
        if (ref) {
          if (field.k !== "PK" && field.k !== "UK") field.k = "FK";
          pending.push({ childName: tableId.value, localFields: [field.n], references: ref });
        }
        fields.push(field);
      }

      for (const constraint of constraints) {
        if (constraint.type === "PK") {
          constraint.fields.forEach(name => {
            const field = fields.find(item => item.n.toLowerCase() === name.toLowerCase());
            if (field) field.k = "PK";
            else warnings.push("Constraint in " + tableId.value + " refers to missing field " + name + ".");
          });
        } else if (constraint.type === "UK") {
          if (constraint.fields.length > 1) {
            const valid = constraint.fields.every(name => fields.some(item => item.n.toLowerCase() === name.toLowerCase()));
            if (valid) uniqueConstraints.push(constraint.fields);
            else warnings.push("Composite unique constraint in " + tableId.value + " refers to a missing field.");
          } else {
            const field = fields.find(item => item.n.toLowerCase() === constraint.fields[0]?.toLowerCase());
            if (field) field.k = "UK";
            else warnings.push("Constraint in " + tableId.value + " refers to missing field " + (constraint.fields[0] || "") + ".");
          }
        } else {
          constraint.fields.forEach(name => {
            const field = fields.find(item => item.n.toLowerCase() === name.toLowerCase());
            if (field && field.k !== "PK" && field.k !== "UK") field.k = "FK";
          });
          pending.push({ childName: tableId.value, localFields: constraint.fields, references: constraint.references });
        }
      }

      tables.push({
        id: uniqueId(tableId.value, usedIds, tables.length + 1),
        name: tableId.value, ico: "📄", badge: "custom",
        x: 60 + (tables.length % 4) * 260,
        y: 60 + Math.floor(tables.length / 4) * 300,
        fields,
        uniqueConstraints
      });
      pattern.lastIndex = end + 1;
    }

    if (!tables.length) fail("No supported CREATE TABLE statements were found.");
    const byName = new Map();
    tables.forEach(table => {
      byName.set(table.name.toLowerCase(), table);
      const shortName = table.name.split(".").pop().toLowerCase();
      if (!byName.has(shortName)) byName.set(shortName, table);
    });
    const relations = [], seen = new Set();
    for (const item of pending) {
      const child = byName.get(item.childName.toLowerCase()) || byName.get(item.childName.split(".").pop().toLowerCase());
      const parentName = item.references.table;
      const parent = byName.get(parentName.toLowerCase()) || byName.get(parentName.split(".").pop().toLowerCase());
      if (!child || !parent) { warnings.push("Could not resolve reference from " + item.childName + " to " + parentName + "."); continue; }
      const local = item.localFields;
      const remote = item.references.fields.length ? item.references.fields : parent.fields.filter(f => f.k === "PK").map(f => f.n).slice(0, local.length);
      if (!remote.length || remote.length !== local.length) { warnings.push("Could not map foreign-key fields from " + child.name + " to " + parent.name + "."); continue; }
      const key = parent.id + "|" + child.id + "|" + remote.join(",") + "|" + local.join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      relations.push({ id: "rel_" + (relations.length + 1), from: parent.id, to: child.id, type: "1m", label: "", col: "#7dd87d", fromFields: remote, toFields: local });
    }

    const result = normalizeSchema({ tables, relations });
    return { tables: result.tables, relations: result.relations, warnings };
  }

  function quoteIdentifier(name, dialect) {
    const quote = dialect === "mysql" ? BACKTICK : '"';
    return String(name).split(".").map(part => quote + part.split(quote).join(quote + quote) + quote).join(".");
  }
  function safeType(value, dialect) {
    const type = String(value || "TEXT").trim();
    if (type.length > 100 || !/^[A-Za-z][A-Za-z0-9_ ]*(?:\(\s*\d+(?:\s*,\s*\d+)?\s*\))?(?:\s*\[\])?$/.test(type)) {
      return "TEXT";
    }
    const normalized = type.toUpperCase();
    if (normalized === "SERIAL") {
      if (dialect === "mysql") return "BIGINT UNSIGNED";
      if (dialect === "sqlite") return "INTEGER";
      return "SERIAL";
    }
    if (normalized === "UUID") {
      if (dialect === "mysql") return "CHAR(36)";
      if (dialect === "sqlite") return "TEXT";
      return "UUID";
    }
    return normalized;
  }

  function buildSQL(input, dialect) {
    const schema = normalizeSchema(input);
    const selected = ["postgres", "mysql", "sqlite"].includes(dialect) ? dialect : "postgres";
    const quote = name => quoteIdentifier(name, selected);
    const byId = new Map(schema.tables.map(table => [table.id, table]));
    const deferredConstraints = [];
    const notes = [];
    const out = [
      "-- ERD Craft generated schema",
      "-- Dialect: " + ({ postgres: "PostgreSQL", mysql: "MySQL 8", sqlite: "SQLite 3" }[selected]),
      ""
    ];
    if (selected === "mysql") out.push("SET FOREIGN_KEY_CHECKS=0;", "");

    for (const table of schema.tables) {
      out.push("-- " + table.name.replace(/[\r\n]/g, " "));
      out.push("CREATE TABLE " + quote(table.name) + " (");
      const definitions = [];
      const primary = table.fields.filter(field => field.k === "PK");
      const indexes = [];
      for (const field of table.fields) {
        let definition = "  " + quote(field.n) + " " + safeType(field.t, selected);
        if (selected === "mysql" && String(field.t).trim().toUpperCase() === "SERIAL" && field.k === "PK") {
          definition += " NOT NULL AUTO_INCREMENT";
        } else if (field.k === "PK") {
          definition += " NOT NULL";
        }
        if (field.k === "UK") definition += " UNIQUE";
        definitions.push(definition);
        if (field.k === "IDX") indexes.push(field);
      }
      if (primary.length) definitions.push("  PRIMARY KEY (" + primary.map(field => quote(field.n)).join(", ") + ")");
      for (const group of table.uniqueConstraints || []) {
        if (group.length > 1) definitions.push("  UNIQUE (" + group.map(quote).join(", ") + ")");
      }

      for (const relation of schema.relations.filter(item => item.to === table.id)) {
        const parent = byId.get(relation.from);
        if (!parent) continue;

        if (relation.type === "mm") {
          notes.push("-- NOTE: many-to-many relationship between " +
            parent.name.replace(/[\r\n]/g, " ") + " and " +
            table.name.replace(/[\r\n]/g, " ") +
            " is diagram-only; implement it with a junction table.");
          continue;
        }

        let local = relation.toFields, remote = relation.fromFields;
        if (!local.length && !remote.length) {
          const parentName = parent.name.split(".").pop().toLowerCase();
          const inferred = table.fields.filter(field =>
            field.k === "FK" && field.n.toLowerCase() === parentName + "_id"
          );
          const keys = parent.fields.filter(field => field.k === "PK");
          if (inferred.length && inferred.length === keys.length) {
            local = inferred.map(field => field.n);
            remote = keys.map(field => field.n);
          }
        }

        if (!local.length || local.length !== remote.length) {
          notes.push("-- NOTE: visual relationship from " +
            table.name.replace(/[\r\n]/g, " ") + " to " +
            parent.name.replace(/[\r\n]/g, " ") +
            " has no field mapping; no FK constraint was generated.");
          continue;
        }

        const foreignKey = "FOREIGN KEY (" + local.map(quote).join(", ") +
          ") REFERENCES " + quote(parent.name) + " (" + remote.map(quote).join(", ") + ")";
        if (selected === "sqlite") {
          definitions.push("  " + foreignKey);
          if (relation.type === "11") {
            definitions.push("  UNIQUE (" + local.map(quote).join(", ") + ")");
          }
        } else {
          const constraintName = slug("fk_" + table.id + "_" + parent.id + "_" + relation.id, "fk_" + relation.id).slice(0, 60);
          deferredConstraints.push("ALTER TABLE " + quote(table.name) +
            " ADD CONSTRAINT " + quote(constraintName) + " " + foreignKey + ";");
          if (relation.type === "11") {
            const uniqueName = slug("uq_" + table.id + "_" + relation.id, "uq_" + relation.id).slice(0, 60);
            deferredConstraints.push("ALTER TABLE " + quote(table.name) +
              " ADD CONSTRAINT " + quote(uniqueName) +
              " UNIQUE (" + local.map(quote).join(", ") + ");");
          }
        }
      }
      if (!definitions.length) definitions.push("  " + quote("_placeholder") + " TEXT");
      out.push(definitions.join(",\n"), ");", "");
      for (const field of indexes) {
        out.push("CREATE INDEX " + quote(slug("idx_" + table.id + "_" + field.n, "idx_" + table.id)) +
          " ON " + quote(table.name) + " (" + quote(field.n) + ");");
      }
      if (indexes.length) out.push("");
    }

    if (notes.length) out.push(...notes, "");
    if (deferredConstraints.length) out.push("-- Deferred relationship constraints", ...deferredConstraints, "");
    if (selected === "mysql") out.push("SET FOREIGN_KEY_CHECKS=1;");
    return out.join("\n").trim() + "\n";
  }

  const api = Object.freeze({ LIMITS, normalizeSchema, parseSQL, buildSQL });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ERDCraftCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
