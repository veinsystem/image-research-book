# Third-party notices

The repository's original application code and the SVG artwork in `public/` and `docs/screenshots/` are released under the MIT License in this repository.

Direct dependencies retain their own licenses:

| Package | License |
|---|---|
| Next.js, React, React DOM, vinext, Vite, Cloudflare Vite plugin | MIT |
| Drizzle ORM, TypeScript | Apache-2.0 |
| Lucide React | ISC |
| Wrangler, Cloudflare Workers Types | MIT OR Apache-2.0 |

The exact dependency tree and versions are locked in `package-lock.json`. Run `npm query .license` before redistributing a modified dependency bundle. Drizzle Kit is not bundled; `drizzle.config.ts` is a plain reference configuration.
