import { cloudEnv } from "./cloud";

let initialization: Promise<void> | null = null;

export function ensureSchema() {
  if (!initialization) {
    initialization = cloudEnv.DB.batch([
      cloudEnv.DB.prepare(`CREATE TABLE IF NOT EXISTS images (
        id text PRIMARY KEY NOT NULL,
        device_id text DEFAULT 'legacy' NOT NULL,
        object_key text NOT NULL,
        title text NOT NULL,
        content_type text NOT NULL,
        tags text DEFAULT '[]' NOT NULL,
        created_at integer NOT NULL
      )`),
      cloudEnv.DB.prepare(`CREATE TABLE IF NOT EXISTS boards (
        id text PRIMARY KEY NOT NULL,
        device_id text DEFAULT 'legacy' NOT NULL,
        name text NOT NULL,
        created_at integer NOT NULL
      )`),
      cloudEnv.DB.prepare(`CREATE TABLE IF NOT EXISTS board_images (
        board_id text NOT NULL,
        image_id text NOT NULL,
        position integer DEFAULT 0 NOT NULL,
        PRIMARY KEY (board_id, image_id),
        FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE,
        FOREIGN KEY (image_id) REFERENCES images(id) ON DELETE CASCADE
      )`),
      cloudEnv.DB.prepare(`CREATE TABLE IF NOT EXISTS invitations (
        token_hash text PRIMARY KEY NOT NULL,
        device_id text NOT NULL UNIQUE,
        display_name text DEFAULT '' NOT NULL,
        created_by_device_id text DEFAULT 'legacy' NOT NULL,
        created_at integer NOT NULL,
        expires_at integer NOT NULL,
        first_used_at integer,
        last_used_at integer,
        revoked_at integer
      )`),
      cloudEnv.DB.prepare(`CREATE TABLE IF NOT EXISTS invite_sessions (
        session_hash text PRIMARY KEY NOT NULL,
        token_hash text NOT NULL,
        device_id text NOT NULL,
        created_at integer NOT NULL,
        expires_at integer NOT NULL,
        last_used_at integer NOT NULL,
        FOREIGN KEY (token_hash) REFERENCES invitations(token_hash) ON DELETE CASCADE
      )`),
      cloudEnv.DB.prepare(`CREATE TABLE IF NOT EXISTS cleanup_jobs (
        object_key text PRIMARY KEY NOT NULL,
        device_id text NOT NULL,
        reason text NOT NULL,
        created_at integer NOT NULL,
        last_error text DEFAULT '' NOT NULL
      )`),
      cloudEnv.DB.prepare("CREATE INDEX IF NOT EXISTS images_created_at_idx ON images(created_at DESC)"),
      cloudEnv.DB.prepare("CREATE INDEX IF NOT EXISTS boards_created_at_idx ON boards(created_at DESC)"),
    ]).then(async () => {
      const [imageColumns, boardColumns, inviteColumns] = await Promise.all([
        cloudEnv.DB.prepare("PRAGMA table_info(images)").all<{ name: string }>(),
        cloudEnv.DB.prepare("PRAGMA table_info(boards)").all<{ name: string }>(),
        cloudEnv.DB.prepare("PRAGMA table_info(invitations)").all<{ name: string }>(),
      ]);
      const statements: D1PreparedStatement[] = [];
      if (!imageColumns.results.some((column) => column.name === "device_id")) {
        statements.push(cloudEnv.DB.prepare("ALTER TABLE images ADD COLUMN device_id text DEFAULT 'legacy' NOT NULL"));
      }
      if (!boardColumns.results.some((column) => column.name === "device_id")) {
        statements.push(cloudEnv.DB.prepare("ALTER TABLE boards ADD COLUMN device_id text DEFAULT 'legacy' NOT NULL"));
      }
      if (!inviteColumns.results.some((column) => column.name === "expires_at")) {
        statements.push(cloudEnv.DB.prepare("ALTER TABLE invitations ADD COLUMN expires_at integer DEFAULT 4102444800000 NOT NULL"));
      }
      if (!inviteColumns.results.some((column) => column.name === "first_used_at")) {
        statements.push(cloudEnv.DB.prepare("ALTER TABLE invitations ADD COLUMN first_used_at integer"));
      }
      if (!inviteColumns.results.some((column) => column.name === "last_used_at")) {
        statements.push(cloudEnv.DB.prepare("ALTER TABLE invitations ADD COLUMN last_used_at integer"));
      }
      if (!inviteColumns.results.some((column) => column.name === "revoked_at")) {
        statements.push(cloudEnv.DB.prepare("ALTER TABLE invitations ADD COLUMN revoked_at integer"));
      }
      statements.push(
        cloudEnv.DB.prepare("CREATE INDEX IF NOT EXISTS images_device_created_at_idx ON images(device_id, created_at DESC)"),
        cloudEnv.DB.prepare("CREATE INDEX IF NOT EXISTS boards_device_created_at_idx ON boards(device_id, created_at DESC)"),
        cloudEnv.DB.prepare("CREATE INDEX IF NOT EXISTS invite_sessions_device_expires_idx ON invite_sessions(device_id, expires_at)"),
        cloudEnv.DB.prepare("CREATE INDEX IF NOT EXISTS invitations_owner_idx ON invitations(created_by_device_id, created_at DESC)"),
      );
      if (statements.length) await cloudEnv.DB.batch(statements);
    });
  }
  return initialization;
}
