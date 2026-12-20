ALTER TABLE `installed_apps` ADD `latest_version` text;--> statement-breakpoint
ALTER TABLE `installed_apps` ADD `checked_at` integer;--> statement-breakpoint
ALTER TABLE `installed_versions` ADD `activated_at` integer DEFAULT 0 NOT NULL;