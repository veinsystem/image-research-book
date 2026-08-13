# Security policy

## Supported version

Security fixes target the latest commit on `main`. This repository is a reference implementation; it is not connected to a hosted production environment.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting for this repository. Do not include live credentials, personal images, or access URLs in a public issue. A report should include the affected route, impact, and a minimal reproduction using fictional data.

## Security model

- The server determines the Library from an authenticated owner request, a validated invite, or a short-lived invite session. Client-supplied Library fields are ignored.
- If `invite`, `access`, and `device` are present together, `invite` wins. An invalid invite never falls back to owner access. Without an invite, valid owner access selects the compatible `device`; otherwise a valid invite session is used.
- Invite secrets contain 256 bits of randomness. D1 stores only SHA-256 hashes, expiry, first/last use, and revocation state.
- A browser exchanges the first invite URL for a 12-hour `Secure`, `HttpOnly`, `SameSite=Strict` cookie. The client then removes `invite`, `access`, and `device` from the visible URL.
- The Apple Shortcut upload endpoint can still use an invite query because Shortcuts cannot read an HttpOnly browser cookie. Responses set `Referrer-Policy: no-referrer`; the app has no third-party resources and does not log request URLs. A deployment should also disable query-string logging at its edge and rotate or revoke any invite accidentally shared.
- Invite users may read, upload, edit tags, search, and create boards in their assigned Library. Only an owner may create/revoke invites or delete images and boards.
- JPEG and PNG uploads are checked by magic bytes, payload size, decoded dimensions, pixel count, corruption, and read timeout. EXIF, IPTC, comments, and PNG text metadata are removed before R2 storage.
- Object keys are generated from the server-resolved Library and a server UUID; filenames never select an R2 key.
- D1 contains metadata and R2 contains image bytes. Failed D1 writes trigger R2 rollback. Deletion records a D1 cleanup checkpoint before R2 removal so a repair job can safely finish an interrupted delete.

## Deployment checklist

1. Create new D1 and R2 resources; never reuse a production binding from another application.
2. Copy `wrangler.example.jsonc` to an ignored local file and replace placeholders.
3. Store owner credentials as Cloudflare secrets, not repository variables or URLs shared in chat.
4. Apply least-privilege Cloudflare and GitHub permissions.
5. Run `npm run test:ci` and a history-level secret scanner before every public release.
6. Configure edge logs to omit query strings and set a retention period appropriate for the data.

## Known constraints

- Legacy `access` query URLs remain accepted to preserve existing clients. New clients should send owner access in the `Authorization` header.
- Browser invite sessions last 12 hours. Shortcut endpoints retain the invite until it expires or is revoked.
- JPEG/PNG are intentionally the only accepted formats. HEIC conversion is left to a trusted client-side or isolated future service.
- Cleanup checkpoints require an operator or scheduled repair worker to retry objects whose `cleanupPending` result is true.
