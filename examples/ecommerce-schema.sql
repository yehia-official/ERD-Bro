-- Synthetic e-commerce schema for ERD Craft's guided browser demo.
-- Import this file from the editor's Import SQL action.
-- Uses inline REFERENCES and matching *_id field names supported by the
-- current relationship inference logic.

CREATE TABLE customer (
  id INTEGER PRIMARY KEY,
  email VARCHAR(255) UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  created_at TIMESTAMP
);

CREATE TABLE product (
  id INTEGER PRIMARY KEY,
  sku VARCHAR(64) UNIQUE,
  name VARCHAR(160) NOT NULL,
  price DECIMAL(10,2)
);

CREATE TABLE purchase (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER REFERENCES customer(id),
  status VARCHAR(24),
  placed_at TIMESTAMP
);

CREATE TABLE purchase_item (
  id INTEGER PRIMARY KEY,
  purchase_id INTEGER REFERENCES purchase(id),
  product_id INTEGER REFERENCES product(id),
  quantity INTEGER,
  unit_price DECIMAL(10,2)
);
