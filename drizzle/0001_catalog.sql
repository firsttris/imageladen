CREATE TABLE `catalog_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`summary` text NOT NULL,
	`repo` text NOT NULL,
	`category` text NOT NULL,
	`stars` integer NOT NULL,
	`last_release` text,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `catalog_category` ON `catalog_entries` (`category`);--> statement-breakpoint
CREATE INDEX `catalog_repo` ON `catalog_entries` (`repo`);--> statement-breakpoint
CREATE TABLE `catalog_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
