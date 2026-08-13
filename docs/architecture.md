# Architecture

## Product flow

Image Research Book connects four moments that are often split across camera roll, chat, notes, and slide tools:

1. Collect a JPEG/PNG from mobile photos, camera, or an Apple Shortcut.
2. Organize it with a title and tags inside one Library.
3. Select only the images that support a research direction.
4. Save and share that selection as a board.

## Runtime shape

```mermaid
flowchart LR
  Mobile["Mobile browser / Shortcut"] --> Guard["Server scope + upload guard"]
  Guard --> App["Next.js 16 routes on vinext"]
  App --> D1["D1: metadata, tags, boards, invite hashes"]
  App --> R2["R2: sanitized image bytes"]
  Owner["Owner credential"] --> Scope["Resolve Library"]
  Invite["Invite hash / short session"] --> Scope
  Scope --> Guard
```

No current production resource is described or referenced by this repository. `vite.config.ts` uses local Miniflare bindings; `wrangler.example.jsonc` contains placeholders only.

## Request scope

Every data route calls `resolveViewScope` or `resolveCaptureScope`. The returned `libraryId` is the only Library key used in D1 filters and R2 object paths. JSON bodies and query fields cannot override it.

Priority is deliberate:

1. An explicit `invite` is validated first and wins over `access` and `device`.
2. With no invite, valid owner access opens `legacy` or the compatible explicit `device`.
3. With neither, a valid invite session cookie opens its linked Library.
4. Invalid credentials return the same private response and do not fall through.

The D1 column remains named `device_id` to keep legacy rows readable; application code calls the concept a Library.

## Invite lifecycle

```mermaid
sequenceDiagram
  participant O as Owner
  participant A as API
  participant D as D1
  participant G as Guest browser
  O->>A: Create invite
  A->>D: Store SHA-256(token), Library, expiry
  A-->>O: Return raw token once
  G->>A: Open ?invite=token
  A->>D: Validate hash, expiry, revocation
  A-->>G: HttpOnly short session
  G->>G: Remove token from visible URL
  G->>A: Read/write with cookie
```

Raw invite tokens are never stored in D1, HTML, logs, or error messages. The Shortcut-specific upload URL is the documented exception to URL removal; it is protected by no-referrer responses, first-party-only resources, short expiry, and revocation.

## Consistency between R2 and D1

Upload follows `R2 put → D1 insert`. If D1 fails, the R2 object is removed. If that rollback also fails, the object has no D1 pointer and cannot be retrieved through the app; an R2 inventory repair can remove it.

Deletion follows `D1 cleanup checkpoint + metadata delete → R2 delete → checkpoint clear`. If R2 fails, the metadata is already inaccessible and the checkpoint records the exact object for retry. See `docs/product-decisions.md` for the trade-off.

## Trust boundaries

- The browser is untrusted: Library IDs, filenames, MIME labels, image IDs, tags, and board membership are validated server-side.
- D1 is authoritative for ownership and reachability.
- R2 objects are private and reachable only through a scoped image route.
- GitHub Actions receives read-only repository contents except the built-in token required by the gitleaks action.
