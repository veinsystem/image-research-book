// Public example bindings from wrangler.example.jsonc.
// Keep this declaration aligned with that placeholder-only configuration.
declare namespace Cloudflare {
  interface Env {
    ASSETS: Fetcher;
    DB: D1Database;
    BUCKET: R2Bucket;
  }
}
