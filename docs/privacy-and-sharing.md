# Privacy and sharing

## What is shared

An invite grants access to one dedicated Library. The guest can view that Library, upload JPEG/PNG images, edit titles and tags, search, and create boards. The guest cannot view other Libraries, delete content, create another invite, or revoke an invite.

A board is a selected view of images already inside the same Library. The current implementation does not create a public, unauthenticated board URL.

## Image privacy

- Uploads are private R2 objects, not public bucket URLs.
- The scoped API reads an object only after finding its D1 row in the current Library.
- Location-bearing EXIF/IPTC/comment metadata is stripped from JPEG. EXIF and text metadata chunks are removed from PNG.
- Original filenames are used only as private descriptive metadata and never as object keys.
- Fixture and screenshot assets are fictional, self-authored SVG shapes.

## Token handling

The owner receives a raw invite once. D1 stores its SHA-256 hash. Browser use exchanges the raw value for a short HttpOnly session and removes it from the visible URL. Expired or revoked invites and sessions receive the same private response as unknown values.

Apple Shortcuts cannot use a browser cookie, so its upload URL retains an invite query. Share it only with the intended person, keep expiry short, and revoke it if the URL is forwarded. Deployments should omit query strings from edge and analytics logs.

## Deletion and recovery

Only an owner can delete. D1 first records a cleanup checkpoint and removes the reachable metadata. R2 deletion then runs; success clears the checkpoint, while failure leaves a retryable record. This favors preventing a broken public reference over immediately erasing an unreachable object.

Operators can inspect `cleanup_jobs`, retry the exact R2 object key, and clear the row only after read-back confirms the object no longer exists. No cross-Library scan is required for the normal repair path.
