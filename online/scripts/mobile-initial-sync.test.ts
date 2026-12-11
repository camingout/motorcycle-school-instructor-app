import test from "node:test";
import assert from "node:assert/strict";
import { getMobileSyncMappingAction } from "../src/lib/mobile-initial-sync.ts";

test("keeps an existing local-to-remote mapping unchanged", () => {
  assert.equal(getMobileSyncMappingAction({
    localRemoteId: "remote-1",
    remoteLocalId: "local-1",
  }, "remote-1"), "already-mapped");
});

test("does not create a second local mapping for an already mapped remote record", () => {
  assert.equal(getMobileSyncMappingAction({
    localRemoteId: null,
    remoteLocalId: "previous-local-id",
  }, "remote-1"), "already-mapped");
});

test("rejects a local ID that is already linked to a different remote record", () => {
  assert.equal(getMobileSyncMappingAction({
    localRemoteId: "remote-other",
    remoteLocalId: null,
  }, "remote-1"), "conflict");
});

test("inserts a mapping only when neither side is mapped", () => {
  assert.equal(getMobileSyncMappingAction({}, "remote-1"), "insert");
});
