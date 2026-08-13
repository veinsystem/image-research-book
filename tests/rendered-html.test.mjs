import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("keeps the public build independent from production hosting metadata", async () => {
  const [vite, wrangler, gitignore, database, workerTypes] = await Promise.all([
    read("../vite.config.ts"),
    read("../wrangler.example.jsonc"),
    read("../.gitignore"),
    read("../db/index.ts"),
    read("../worker-configuration.d.ts"),
  ]);
  assert.match(vite, /image-research-book-local/);
  assert.match(wrangler, /replace-with-your-d1-name/);
  assert.match(wrangler, /00000000-0000-4000-8000-000000000000/);
  assert.match(gitignore, /\.env\*/);
  assert.match(gitignore, /!\.env\.example/);
  assert.match(database, /wrangler\.example\.jsonc/);
  assert.match(workerTypes, /interface Env/);
  assert.match(workerTypes, /DB: D1Database/);
  assert.doesNotMatch(`${vite}\n${wrangler}\n${database}`, /\.openai\/hosting\.json|custom_domain|routes\s*:/);
});

test("applies no-referrer and browser security headers at the Worker boundary", async () => {
  const worker = await read("../worker/index.ts");
  assert.match(worker, /Referrer-Policy/);
  assert.match(worker, /no-referrer/);
  assert.match(worker, /Content-Security-Policy/);
  assert.match(worker, /X-Content-Type-Options/);
  assert.match(worker, /withSecurityHeaders\(await handler\.fetch/);
});

test("uses one server-resolved Library scope across every data route", async () => {
  const files = await Promise.all([
    read("../app/api/library/route.ts"),
    read("../app/api/images/route.ts"),
    read("../app/api/images/[id]/route.ts"),
    read("../app/api/boards/route.ts"),
    read("../app/api/boards/[id]/route.ts"),
  ]);
  for (const source of files) assert.match(source, /resolve(?:View|Capture)Scope\(request\)/);
  assert.match(files.join("\n"), /scope\.libraryId/);
  assert.doesNotMatch(files.join("\n"), /payload\.libraryId|body\.libraryId/);
});

test("exchanges browser invite tokens for HttpOnly sessions and removes the query", async () => {
  const [client, exchange, session] = await Promise.all([
    read("../app/ResearchBook.tsx"),
    read("../app/api/session/exchange/route.ts"),
    read("../lib/session.ts"),
  ]);
  assert.match(client, /fetch\("\/api\/session\/exchange"/);
  assert.match(client, /removeCredentialQuery\(window\.location\.href\)/);
  assert.match(client, /window\.history\.replaceState/);
  assert.match(exchange, /hashInviteToken\(token\)/);
  assert.match(session, /HttpOnly/);
  assert.match(session, /SameSite=Strict/);
  assert.match(session, /Secure/);
});

test("checks magic bytes, dimensions, timeout, and strips location-bearing metadata", async () => {
  const source = await read("../lib/image-validation.ts");
  for (const term of ["MAX_IMAGE_BYTES", "MAX_IMAGE_DIMENSION", "MAX_IMAGE_PIXELS", "IMAGE_READ_TIMEOUT_MS", "eXIf", "0xe1", "0xed"]) {
    assert.match(source, new RegExp(term));
  }
});

test("limits destructive actions to the Library owner", async () => {
  const files = await Promise.all([
    read("../app/api/images/[id]/route.ts"),
    read("../app/api/boards/[id]/route.ts"),
    read("../app/api/invites/route.ts"),
    read("../app/api/invites/[id]/route.ts"),
  ]);
  for (const source of files) assert.match(source, /canManageLibrary\(scope\)/);
});

test("required public documentation files exist", async () => {
  await Promise.all(["../README.md", "../LICENSE", "../SECURITY.md", "../CONTRIBUTING.md"].map((path) => access(new URL(path, import.meta.url))));
});
