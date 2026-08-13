# Contributing

Thank you for improving Image Research Book.

## Development

1. Use Node.js 22.13 or newer.
2. Run `npm ci`.
3. Copy `.env.example` to `.env.local` and use local-only placeholder credentials.
4. Run `npm run dev` for the Miniflare-backed D1/R2 environment.
5. Before a pull request, run `npm run test:ci`.

## Pull requests

- Use fictional images, tags, people, Libraries, and URLs in tests and screenshots.
- Add a regression test for changes to authorization, invite handling, upload validation, R2/D1 consistency, or deletion.
- Do not commit `.env` files, Wrangler state, generated build output, account identifiers, binding identifiers, or deployed URLs.
- Explain the customer problem and product trade-off, not only the code change.
- Keep error responses uniform when a difference could reveal whether an object exists in another Library.

## Images and other assets

Only submit assets you created or assets whose license permits redistribution. Record the source and license in `THIRD_PARTY_NOTICES.md`. The current screenshots and favicon are original SVG artwork made for this repository.
