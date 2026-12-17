import assert from "node:assert/strict";
import { test } from "node:test";
import * as Y from "yjs";

test("concurrent edits to separate fields merge without replacing the shared graph", () => {
  const seed = new Y.Doc();
  const seedNodes = seed.getMap<Y.Map<unknown>>("nodes");
  const table = new Y.Map<unknown>();
  table.set("label", "users");
  table.set("x", 0);
  table.set("fields", JSON.stringify(["id · UUID · PK"]));
  seedNodes.set("table-users", table);
  const initialState = Y.encodeStateAsUpdate(seed);

  const alice = new Y.Doc();
  const bob = new Y.Doc();
  Y.applyUpdate(alice, initialState);
  Y.applyUpdate(bob, initialState);

  const aliceTable = alice.getMap<Y.Map<unknown>>("nodes").get("table-users")!;
  const bobTable = bob.getMap<Y.Map<unknown>>("nodes").get("table-users")!;

  aliceTable.set("x", 320);
  bobTable.set("label", "accounts");

  const aliceUpdate = Y.encodeStateAsUpdate(alice, Y.encodeStateVector(bob));
  const bobUpdate = Y.encodeStateAsUpdate(bob, Y.encodeStateVector(alice));

  Y.applyUpdate(alice, bobUpdate);
  Y.applyUpdate(bob, aliceUpdate);

  const left = alice.getMap<Y.Map<unknown>>("nodes").get("table-users")!;
  const right = bob.getMap<Y.Map<unknown>>("nodes").get("table-users")!;

  assert.equal(left.get("x"), 320);
  assert.equal(right.get("x"), 320);
  assert.equal(left.get("label"), "accounts");
  assert.equal(right.get("label"), "accounts");
  assert.equal(left.get("fields"), JSON.stringify(["id · UUID · PK"]));
  assert.equal(right.get("fields"), JSON.stringify(["id · UUID · PK"]));

  seed.destroy();
  alice.destroy();
  bob.destroy();
});
