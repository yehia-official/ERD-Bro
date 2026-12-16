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
  console.log('DEBUG parsed composite schema:', JSON.stringify(schema, null, 2));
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
