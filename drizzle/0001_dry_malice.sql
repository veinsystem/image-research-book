ALTER TABLE `boards` ADD `device_id` text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE `images` ADD `device_id` text DEFAULT 'legacy' NOT NULL;