CREATE TABLE `invitations` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`device_id` text NOT NULL,
	`display_name` text DEFAULT '' NOT NULL,
	`created_by_device_id` text DEFAULT 'legacy' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invitations_device_id_unique` ON `invitations` (`device_id`);