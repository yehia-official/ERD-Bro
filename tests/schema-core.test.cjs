const assert = require('node:assert/strict');
const { test } = require('node:test');
const Core = require('../js/schema-core.js');

test('imports quoted identifiers, nested types, and foreign keys declared before parent tables', () => {
  const sql = [
    '-- Child table intentionally comes first.',
    'CREATE TABLE "order line" (',
    '  "order_id" BIGINT NOT NULL,',
    '  "account_id" BIGINT NOT NULL,',
    '  "amount" DECIMAL(10, 2) DEFAULT 0,',
    '  CONSTRAINT "pk_order_line" PRIMARY KEY ("order_id", "account_id"),',
    '  CONSTRAINT "fk_order_line_order" FOREIGN KEY ("order_id", "account_id")',
    '    REFERENCES "orders" ("id", "account_id")',
    ');',
    'CREATE TABLE "orders" (',
    '  "id" BIGINT NOT NULL,',
    '  "account_id" BIGINT NOT NULL,',
    '  PRIMARY KEY ("id", "account_id")',
    ');'
  ].join('\n');

  const schema = Core.parseSQL(sql);
  assert.equal(schema.tables.length, 2);
  assert.equal(schema.relations.length, 1);

  const child = schema.tables.find(table => table.name === 'order line');
  const parent = schema.tables.find(table => table.name === 'orders');
  assert.ok(child);
  assert.ok(parent);
  assert.equal(child.fields.find(field => field.n === 'amount').t, 'DECIMAL(10, 2)');
  assert.deepEqual(child.fields.filter(field => field.k === 'PK').map(field => field.n), ['order_id', 'account_id']);
  assert.deepEqual(parent.fields.filter(field => field.k === 'PK').map(field => field.n), ['id', 'account_id']);

  assert.equal(schema.relations[0].from, parent.id);
  assert.equal(schema.relations[0].to, child.id);
  assert.deepEqual(schema.relations[0].fromFields, ['id', 'account_id']);
  assert.deepEqual(schema.relations[0].toFields, ['order_id', 'account_id']);
});

test('imports inline references and infers links from field declarations', () => {
  const schema = Core.parseSQL([
    'CREATE TABLE purchase (',
    ' id INTEGER PRIMARY KEY,',
    ' customer_id INTEGER REFERENCES customer(id),',
    ' total DECIMAL(10,2)',
    ');',
    'CREATE TABLE customer (',
    ' id INTEGER PRIMARY KEY,',
    ' email VARCHAR(255) UNIQUE',
    ');'
  ].join('\n'));

  assert.equal(schema.tables.length, 2);
  assert.equal(schema.relations.length, 1);
  assert.deepEqual(schema.relations[0].fromFields, ['id']);
  assert.deepEqual(schema.relations[0].toFields, ['customer_id']);
});

test('exports mapped relationships as actual foreign-key constraints in each dialect', () => {
  const schema = Core.parseSQL([
    'CREATE TABLE customer (id INTEGER PRIMARY KEY, email TEXT UNIQUE);',
    'CREATE TABLE purchase (id INTEGER PRIMARY KEY, customer_id INTEGER REFERENCES customer(id));'
  ].join('\n'));

  const postgres = Core.buildSQL(schema, 'postgres');
  const mysql = Core.buildSQL(schema, 'mysql');
  const sqlite = Core.buildSQL(schema, 'sqlite');

  assert.ok(postgres.includes('FOREIGN KEY ("customer_id") REFERENCES "customer" ("id")'));
  assert.ok(mysql.includes("FOREIGN KEY (`customer_id`) REFERENCES `customer` (`id`)"));
  assert.ok(sqlite.includes('FOREIGN KEY ("customer_id") REFERENCES "customer" ("id")'));
  assert.ok(postgres.includes('PRIMARY KEY ("id")'));
  assert.ok(postgres.includes('"email" TEXT UNIQUE'));
});

test('preserves composite UNIQUE constraints as a group', () => {
  const schema = Core.parseSQL([
    'CREATE TABLE account (',
    ' id INTEGER PRIMARY KEY,',
    ' tenant_id INTEGER NOT NULL,',
    ' email TEXT NOT NULL,',
    ' CONSTRAINT uq_tenant_email UNIQUE (tenant_id, email)',
    ');'
  ].join('\n'));

  const account = schema.tables[0];
  assert.deepEqual(account.uniqueConstraints, [['tenant_id', 'email']]);
  assert.equal(account.fields.find(field => field.n === 'tenant_id').k, '');
  assert.equal(account.fields.find(field => field.n === 'email').k, '');
  const sql = Core.buildSQL(schema, 'postgres');
  assert.ok(sql.includes('UNIQUE ("tenant_id", "email")'));
  assert.doesNotMatch(sql, /"tenant_id" INTEGER UNIQUE/);
  assert.doesNotMatch(sql, /"email" TEXT UNIQUE/);
});

test('defers PostgreSQL and MySQL foreign keys until all referenced tables exist', () => {
  const schema = Core.parseSQL([
    'CREATE TABLE purchase_item (',
    ' id INTEGER PRIMARY KEY,',
    ' purchase_id INTEGER REFERENCES purchase(id)',
    ');',
    'CREATE TABLE purchase (id INTEGER PRIMARY KEY);'
  ].join('\n'));

  for (const dialect of ['postgres', 'mysql']) {
    const sql = Core.buildSQL(schema, dialect);
    const childCreate = sql.indexOf('CREATE TABLE ' + (dialect === 'mysql' ? '`purchase_item`' : '"purchase_item"'));
    const parentCreate = sql.indexOf('CREATE TABLE ' + (dialect === 'mysql' ? '`purchase`' : '"purchase"'));
    const fk = sql.indexOf('ALTER TABLE ' + (dialect === 'mysql' ? '`purchase_item`' : '"purchase_item"'));
    assert.ok(childCreate >= 0 && parentCreate > childCreate);
    assert.ok(fk > parentCreate, dialect + ' FK should be added after all CREATE TABLE statements');
    assert.match(sql.slice(fk), /FOREIGN KEY/);
  }

  const sqlite = Core.buildSQL(schema, 'sqlite');
  assert.ok(sqlite.includes('FOREIGN KEY ("purchase_id") REFERENCES "purchase" ("id")'));
  assert.doesNotMatch(sqlite, /ALTER TABLE/);
});

test('maps SERIAL and UUID types to supported dialect representations', () => {
  const schema = Core.normalizeSchema({
    tables: [{
      id: 'accounts',
      name: 'accounts',
      fields: [
        { k: 'PK', n: 'id', t: 'SERIAL' },
        { k: '', n: 'external_id', t: 'UUID' }
      ]
    }],
    relations: []
  });

  const postgres = Core.buildSQL(schema, 'postgres');
  const mysql = Core.buildSQL(schema, 'mysql');
  const sqlite = Core.buildSQL(schema, 'sqlite');

  assert.ok(postgres.includes('"id" SERIAL NOT NULL'));
  assert.ok(postgres.includes('"external_id" UUID'));
  assert.ok(mysql.includes('`id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT'));
  assert.ok(mysql.includes('`external_id` CHAR(36)'));
  assert.ok(sqlite.includes('"id" INTEGER NOT NULL'));
  assert.ok(sqlite.includes('"external_id" TEXT'));
});

test('exports one-to-one relationships with uniqueness in all supported dialects', () => {
  const schema = Core.normalizeSchema({
    tables: [
      { id: 'parent', name: 'parent', fields: [{ k: 'PK', n: 'id', t: 'INTEGER' }] },
      { id: 'child', name: 'child', fields: [
        { k: 'PK', n: 'id', t: 'INTEGER' },
        { k: 'FK', n: 'parent_id', t: 'INTEGER' }
      ] }
    ],
    relations: [{
      id: 'parent_child',
      from: 'parent',
      to: 'child',
      type: '11',
      fromFields: ['id'],
      toFields: ['parent_id']
    }]
  });

  const postgres = Core.buildSQL(schema, 'postgres');
  const mysql = Core.buildSQL(schema, 'mysql');
  const sqlite = Core.buildSQL(schema, 'sqlite');

  assert.ok(postgres.includes('FOREIGN KEY ("parent_id") REFERENCES "parent" ("id")'));
  assert.ok(postgres.includes('UNIQUE ("parent_id")'));
  assert.ok(mysql.includes('FOREIGN KEY (`parent_id`) REFERENCES `parent` (`id`)'));
  assert.ok(mysql.includes('UNIQUE (`parent_id`)'));
  assert.ok(sqlite.includes('FOREIGN KEY ("parent_id") REFERENCES "parent" ("id")'));
  assert.ok(sqlite.includes('UNIQUE ("parent_id")'));
});

test('keeps many-to-many lines visual and asks for a junction table', () => {
  const schema = Core.normalizeSchema({
    tables: [
      { id: 'student', name: 'student', fields: [{ k: 'PK', n: 'id', t: 'INTEGER' }] },
      { id: 'course', name: 'course', fields: [{ k: 'PK', n: 'id', t: 'INTEGER' }] }
    ],
    relations: [{
      id: 'student_course',
      from: 'student',
      to: 'course',
      type: 'mm',
      fromFields: [],
      toFields: []
    }]
  });

  for (const dialect of ['postgres', 'mysql', 'sqlite']) {
    const sql = Core.buildSQL(schema, dialect);
    assert.match(sql, /many-to-many relationship/i);
    assert.match(sql, /junction table/i);
    assert.doesNotMatch(sql, /FOREIGN KEY/);
  }
});

test('normalizes unsafe identifiers and preserves imported names as plain data', () => {
  const dangerousName = '<img src=x onerror="window.__erdcraftXss=1">';
  const schema = Core.normalizeSchema({
    tables: [{
      id: 'constructor',
      name: dangerousName,
      fields: [{ k: 'PK', n: '<svg onload="alert(1)">', t: 'INTEGER', d: '<b>not markup</b>' }]
    }],
    relations: []
  });

  assert.match(schema.tables[0].id, /^[a-z0-9_-]+$/);
  assert.equal(schema.tables[0].name, dangerousName);
  assert.equal(schema.tables[0].fields[0].n, '<svg onload="alert(1)">');
  assert.equal(schema.tables[0].fields[0].d, '<b>not markup</b>');
});

test('rejects malformed relations and oversized schemas', () => {
  assert.throws(() => Core.normalizeSchema({
    tables: [{ id: 'a', name: 'alpha', fields: [{ k: 'PK', n: 'id', t: 'INTEGER' }] }],
    relations: [{ id: 'r1', from: 'missing', to: 'a' }]
  }), /missing table/i);

  assert.throws(() => Core.normalizeSchema({
    tables: Array.from({ length: 501 }, (_, index) => ({ id: 't' + index, name: 'table_' + index, fields: [] })),
    relations: []
  }), /500 tables/i);

  assert.throws(() => Core.parseSQL('SELECT * FROM users;'), /CREATE TABLE/i);
});

test('escapes unusual SQL identifiers and refuses unsafe type fragments', () => {
  const schema = Core.normalizeSchema({
    tables: [{
      id: 'table_1',
      name: 'sales schema.orders',
      fields: [
        { k: 'PK', n: 'order"id', t: 'INTEGER' },
        { k: '', n: 'payload', t: 'INTEGER); DROP TABLE users;--' }
      ]
    }],
    relations: []
  });
  const sql = Core.buildSQL(schema, 'postgres');
  assert.match(sql, /"sales schema"."orders"/);
  assert.match(sql, /"order""id" INTEGER/);
  assert.match(sql, /"payload" TEXT/);
  assert.doesNotMatch(sql, /DROP TABLE/);
});
