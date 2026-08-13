import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { LocalResearchBookMock, type FixtureLibrary } from "../lib/local-mock.ts";

const inviteToken = "ab".repeat(32);

async function fixture() {
  const data = JSON.parse(await readFile(new URL("../fixtures/library.json", import.meta.url), "utf8")) as { libraries: FixtureLibrary[] };
  return new LocalResearchBookMock(data.libraries);
}

test("fixture starts with isolated Library A and B data", async () => {
  const mock = await fixture();
  assert.deepEqual(mock.list(mock.owner("legacy")).images.map((image) => image.id), ["img-surface-01", "img-color-02"]);
  assert.deepEqual(mock.list(mock.owner("fixture-library-b")).images.map((image) => image.id), ["img-type-03"]);
});

test("server scope ignores a client-injected Library id on upload", async () => {
  const mock = await fixture();
  mock.upload(mock.owner("legacy"), { id: "img-new", title: "New study", tags: ["shape"], libraryId: "fixture-library-b" });
  assert.ok(mock.list(mock.owner("legacy")).images.some((image) => image.id === "img-new"));
  assert.ok(!mock.list(mock.owner("fixture-library-b")).images.some((image) => image.id === "img-new"));
});

test("search and tag edits never cross Library boundaries", async () => {
  const mock = await fixture();
  mock.updateTags(mock.owner("legacy"), "img-surface-01", ["fabric", "structure"]);
  assert.equal(mock.list(mock.owner("legacy"), "fabric").images.length, 1);
  assert.equal(mock.list(mock.owner("fixture-library-b"), "fabric").images.length, 0);
  assert.throws(() => mock.updateTags(mock.owner("fixture-library-b"), "img-surface-01", ["x"]), /not found/);
});

test("foreign reads and deletes are indistinguishable from missing ids", async () => {
  const mock = await fixture();
  assert.ok(!mock.list(mock.owner("fixture-library-b")).images.some((image) => image.id === "img-surface-01"));
  assert.throws(() => mock.deleteImage(mock.owner("fixture-library-b"), "img-surface-01"), /not found/);
  assert.throws(() => mock.deleteImage(mock.owner("fixture-library-b"), "missing-image"), /not found/);
});

test("a board cannot include image ids from another Library", async () => {
  const mock = await fixture();
  assert.throws(() => mock.createBoard(mock.owner("legacy"), { id: "bad-board", name: "Bad", imageIds: ["img-type-03"], libraryId: "fixture-library-b" }), /not found/);
});

test("invite issuance creates an empty dedicated Library and stores only the hash", async () => {
  const mock = await fixture();
  const issued = await mock.issueInvite(mock.owner("legacy"), {
    token: inviteToken,
    libraryId: "invite-library-01",
    displayName: "Guest",
    now: 1_000,
    ttlMs: 10_000,
  });
  assert.equal(mock.list(mock.owner("invite-library-01")).images.length, 0);
  assert.notEqual(issued.tokenHash, inviteToken);
  assert.doesNotMatch(mock.databaseSnapshot(), new RegExp(inviteToken));
});

test("valid invite writes only to the Library fixed by its token", async () => {
  const mock = await fixture();
  await mock.issueInvite(mock.owner("legacy"), { token: inviteToken, libraryId: "invite-library-01", displayName: "Guest", now: 1_000, ttlMs: 10_000 });
  const scope = await mock.useInvite(inviteToken, 2_000);
  assert.ok(scope);
  mock.upload(scope!, { id: "guest-image", title: "Guest study", tags: ["guest"], libraryId: "legacy" });
  assert.equal(mock.list(scope!).images.length, 1);
  assert.ok(!mock.list(mock.owner("legacy")).images.some((image) => image.id === "guest-image"));
});

test("invalid, expired, and revoked invites resolve identically", async () => {
  const mock = await fixture();
  const issued = await mock.issueInvite(mock.owner("legacy"), { token: inviteToken, libraryId: "invite-library-01", displayName: "Guest", now: 1_000, ttlMs: 1_000 });
  assert.equal(await mock.useInvite("cd".repeat(32), 1_500), null);
  assert.equal(await mock.useInvite(inviteToken, 2_000), null);
  await mock.revokeInvite(mock.owner("legacy"), issued.tokenHash, 2_100);
  assert.equal(await mock.useInvite(inviteToken, 2_200), null);
});

test("invite users can add and organize but cannot delete or issue invites", async () => {
  const mock = await fixture();
  await mock.issueInvite(mock.owner("legacy"), { token: inviteToken, libraryId: "invite-library-01", displayName: "Guest", now: 1_000, ttlMs: 10_000 });
  const scope = (await mock.useInvite(inviteToken, 2_000))!;
  mock.upload(scope, { id: "guest-image", title: "Guest study", tags: ["guest"] });
  mock.createBoard(scope, { id: "guest-board", name: "Guest board", imageIds: ["guest-image"] });
  assert.throws(() => mock.deleteImage(scope, "guest-image"), /not allowed/);
  await assert.rejects(mock.issueInvite(scope, { token: "cd".repeat(32), libraryId: "x", displayName: "x", now: 2_000, ttlMs: 1_000 }), /not allowed/);
});

test("only the issuing owner can revoke an invite", async () => {
  const mock = await fixture();
  const issued = await mock.issueInvite(mock.owner("legacy"), { token: inviteToken, libraryId: "invite-library-01", displayName: "Guest", now: 1_000, ttlMs: 10_000 });
  await assert.rejects(mock.revokeInvite(mock.owner("fixture-library-b"), issued.tokenHash, 2_000), /not found/);
  await mock.revokeInvite(mock.owner("legacy"), issued.tokenHash, 2_000);
  assert.equal(await mock.useInvite(inviteToken, 2_100), null);
});
