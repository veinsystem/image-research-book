import assert from "node:assert/strict";
import test from "node:test";
import { deleteImageWithRecovery, persistImageAtomically, StorageCommitError } from "../lib/storage-safety.ts";

test("does not create metadata when R2 put fails", async () => {
  const events: string[] = [];
  await assert.rejects(persistImageAtomically({
    putObject: async () => { events.push("put"); throw new Error("R2 unavailable"); },
    insertMetadata: async () => { events.push("insert"); },
    removeObject: async () => { events.push("remove"); },
  }));
  assert.deepEqual(events, ["put"]);
});

test("rolls back R2 when D1 metadata insert fails", async () => {
  const events: string[] = [];
  await assert.rejects(persistImageAtomically({
    putObject: async () => { events.push("put"); },
    insertMetadata: async () => { events.push("insert"); throw new Error("D1 unavailable"); },
    removeObject: async () => { events.push("remove"); },
  }), (error: unknown) => error instanceof StorageCommitError && !error.cleanupPending);
  assert.deepEqual(events, ["put", "insert", "remove"]);
});

test("marks an inaccessible orphan for later reconciliation when rollback also fails", async () => {
  await assert.rejects(persistImageAtomically({
    putObject: async () => {},
    insertMetadata: async () => { throw new Error("D1 unavailable"); },
    removeObject: async () => { throw new Error("R2 unavailable"); },
  }), (error: unknown) => error instanceof StorageCommitError && error.cleanupPending);
});

test("keeps a cleanup checkpoint if object deletion fails", async () => {
  const events: string[] = [];
  const result = await deleteImageWithRecovery({
    checkpointAndDeleteMetadata: async () => { events.push("checkpoint"); },
    removeObject: async () => { events.push("remove"); throw new Error("R2 unavailable"); },
    clearCheckpoint: async () => { events.push("clear"); },
  });
  assert.deepEqual(result, { cleanupPending: true });
  assert.deepEqual(events, ["checkpoint", "remove"]);
});

test("clears the checkpoint only after both stores are consistent", async () => {
  const events: string[] = [];
  const result = await deleteImageWithRecovery({
    checkpointAndDeleteMetadata: async () => { events.push("checkpoint"); },
    removeObject: async () => { events.push("remove"); },
    clearCheckpoint: async () => { events.push("clear"); },
  });
  assert.deepEqual(result, { cleanupPending: false });
  assert.deepEqual(events, ["checkpoint", "remove", "clear"]);
});
