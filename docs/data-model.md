# Data model

## Storage split

R2 stores sanitized binary image bytes. D1 stores searchable and relational information. This avoids inflating SQL rows with image blobs while keeping tags, boards, permissions, and recovery state queryable.

```mermaid
erDiagram
  LIBRARY ||--o{ IMAGE : contains
  LIBRARY ||--o{ BOARD : contains
  BOARD ||--o{ BOARD_IMAGE : orders
  IMAGE ||--o{ BOARD_IMAGE : appears_in
  INVITATION ||--o{ INVITE_SESSION : creates
  LIBRARY ||--o{ INVITATION : owns
  LIBRARY ||--o{ CLEANUP_JOB : repairs

  IMAGE {
    text id PK
    text device_id "Library key"
    text object_key
    text title
    text tags "JSON array"
    text content_type
    integer created_at
  }
  INVITATION {
    text token_hash PK
    text device_id "invited Library"
    text created_by_device_id "owner Library"
    integer expires_at
    integer first_used_at
    integer last_used_at
    integer revoked_at
  }
  INVITE_SESSION {
    text session_hash PK
    text token_hash FK
    text device_id
    integer expires_at
  }
  CLEANUP_JOB {
    text object_key PK
    text device_id
    text reason
    integer created_at
  }
```

## Compatibility

Older data used `legacy` and later a `device_id`. The public implementation keeps those columns and defaults, treating each resolved `device_id` as a Library. New invite and session tables add isolation without rewriting existing image or board rows. Existing owner and Shortcut URLs continue to resolve the same Library.

## Enumeration resistance

Image and board lookups always filter by both object ID and the server-resolved Library. Missing and foreign IDs return the same `not found` response. Board creation rejects a set if every image does not belong to the current Library, without identifying which ID failed.

## Fixture

`fixtures/library.json` contains two fictional Libraries, three fictional image records, and one fictional board. Tests use that file only; it contains no image bytes, people, accounts, or deployed identifiers.
