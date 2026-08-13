ALTER TABLE `invitations` ADD `expires_at` integer DEFAULT 4102444800000 NOT NULL;--> statement-breakpoint
ALTER TABLE `invitations` ADD `first_used_at` integer;--> statement-breakpoint
ALTER TABLE `invitations` ADD `last_used_at` integer;--> statement-breakpoint
ALTER TABLE `invitations` ADD `revoked_at` integer;--> statement-breakpoint
CREATE TABLE `invite_sessions` (
  `session_hash` text PRIMARY KEY NOT NULL,
  `token_hash` text NOT NULL,
  `device_id` text NOT NULL,
  `created_at` integer NOT NULL,
  `expires_at` integer NOT NULL,
  `last_used_at` integer NOT NULL,
  FOREIGN KEY (`token_hash`) REFERENCES `invitations`(`token_hash`) ON UPDATE no action ON DELETE cascade
);--> statement-breakpoint
CREATE TABLE `cleanup_jobs` (
  `object_key` text PRIMARY KEY NOT NULL,
  `device_id` text NOT NULL,
  `reason` text NOT NULL,
  `created_at` integer NOT NULL,
  `last_error` text DEFAULT '' NOT NULL
);--> statement-breakpoint
CREATE INDEX `invite_sessions_device_expires_idx` ON `invite_sessions` (`device_id`,`expires_at`);--> statement-breakpoint
CREATE INDEX `invitations_owner_idx` ON `invitations` (`created_by_device_id`,`created_at`);
