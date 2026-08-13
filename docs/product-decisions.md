# Product decisions

## Problem hypothesis

Designers, planners, and researchers often discover references on a phone, then lose the connection between the image, its theme, and the decision it supported. The product hypothesis is that one continuous flow—collect, tag, select, board, share—reduces that fragmentation.

This repository does not claim a verified user count, business result, or processing volume. The next research step is to test the workflow with fashion and brand-planning teams and measure time-to-find, board completion, and accidental oversharing.

## Why a Library is the isolation boundary

A shared account folder makes invitation easy but increases the chance of showing unrelated research. Each invite therefore creates an empty Library. Every read and write derives its Library on the server, so a guest can contribute without seeing another guest's or the owner's material.

## Why preserve `access` and `device`

Replacing the legacy URL shape would break existing Shortcuts and saved links. The safer migration is additive: keep owner compatibility, make `invite` higher priority, and add a short browser session. The trade-off is a documented legacy query credential that new clients should replace with an Authorization header.

## Why R2 plus D1

Image bytes and searchable relationships have different workloads. R2 provides object storage for the sanitized file. D1 provides Library filters, tags, ordered board membership, invite state, and cleanup checkpoints. The split adds consistency work, so upload rollback and deletion repair are explicit code paths and tests.

## Why guests cannot delete

A shared board benefits from contribution and organization, but deletion and re-sharing have a larger blast radius. Guests can upload, tag, search, and create boards. Owners retain invite creation, invite revocation, image deletion, and board deletion.

## Why JPEG and PNG only

Accepting every `image/*` label would make content inspection and metadata removal unreliable. JPEG and PNG have deterministic parsers in this repository. HEIC and other formats are a roadmap item after an isolated, tested conversion path exists.

## Fashion and brand-planning uses

- Moodboards for a season, campaign, or store concept.
- Competitor research grouped by silhouette, color, typography, or interaction.
- Material and trim studies gathered on mobile during field research.
- A focused board that shares only the references needed for one decision.

## Roadmap

1. Conduct task-based research with designers and planners using fictional or licensed material.
2. Add owner-visible invite management and cleanup retry UI.
3. Add audited HEIC conversion and thumbnail generation.
4. Add board-level read-only sharing distinct from Library contribution.
5. Add export with source/rights notes per image.
