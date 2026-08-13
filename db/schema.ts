import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const images = sqliteTable("images", {
  id: text("id").primaryKey(),
  deviceId: text("device_id").notNull().default("legacy"),
  objectKey: text("object_key").notNull(),
  title: text("title").notNull(),
  contentType: text("content_type").notNull(),
  tags: text("tags").notNull().default("[]"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const boards = sqliteTable("boards", {
  id: text("id").primaryKey(),
  deviceId: text("device_id").notNull().default("legacy"),
  name: text("name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const invitations = sqliteTable("invitations", {
  tokenHash: text("token_hash").primaryKey(),
  deviceId: text("device_id").notNull().unique(),
  displayName: text("display_name").notNull().default(""),
  createdByDeviceId: text("created_by_device_id").notNull().default("legacy"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  firstUsedAt: integer("first_used_at", { mode: "timestamp_ms" }),
  lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
  revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
});

export const inviteSessions = sqliteTable("invite_sessions", {
  sessionHash: text("session_hash").primaryKey(),
  tokenHash: text("token_hash").notNull().references(() => invitations.tokenHash, { onDelete: "cascade" }),
  deviceId: text("device_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }).notNull(),
});

export const cleanupJobs = sqliteTable("cleanup_jobs", {
  objectKey: text("object_key").primaryKey(),
  deviceId: text("device_id").notNull(),
  reason: text("reason").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  lastError: text("last_error").notNull().default(""),
});

export const boardImages = sqliteTable(
  "board_images",
  {
    boardId: text("board_id").notNull().references(() => boards.id, { onDelete: "cascade" }),
    imageId: text("image_id").notNull().references(() => images.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.boardId, table.imageId] })],
);
