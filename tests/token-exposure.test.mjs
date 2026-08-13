import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("database schema stores invite and session hashes, never raw secrets", async () => {
  const schema = await read("../db/schema.ts");
  assert.match(schema, /tokenHash: text\("token_hash"\)/);
  assert.match(schema, /sessionHash: text\("session_hash"\)/);
  assert.doesNotMatch(schema, /inviteToken|sessionSecret|rawToken/);
});

test("application source has no request or credential logging", async () => {
  const sources = await Promise.all([
    read("../lib/cloud.ts"),
    read("../lib/request-scope.ts"),
    read("../app/api/invites/route.ts"),
    read("../app/api/session/exchange/route.ts"),
    read("../app/ResearchBook.tsx"),
  ]);
  assert.doesNotMatch(sources.join("\n"), /console\.(?:log|info|debug|warn|error)/);
  assert.doesNotMatch(sources.join("\n"), /console\.[a-z]+\([^)]*(?:request\.url|inviteToken|sessionSecret)/i);
});

test("raw invite URLs are copied, not rendered into HTML text", async () => {
  const client = await read("../app/ResearchBook.tsx");
  assert.doesNotMatch(client, />\s*\{inviteResult\.inviteUrl\}\s*</);
  assert.match(client, /navigator\.clipboard\.writeText\(result\.inviteUrl\)/);
});
