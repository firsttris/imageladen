CREATE TABLE `installed_apps` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`repo` text NOT NULL,
	`source` text NOT NULL,
	`active_version` text NOT NULL,
	`mode` text DEFAULT 'auto' NOT NULL,
	`desktop_file` text NOT NULL,
	`icon_files` text DEFAULT '[]' NOT NULL,
	`installed_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `installed_versions` (
	`app_id` text NOT NULL,
	`version` text NOT NULL,
	`file` text NOT NULL,
	`asset` text NOT NULL,
	`size` integer NOT NULL,
	`digest` text NOT NULL,
	`pinned` integer DEFAULT false NOT NULL,
	`installed_at` integer NOT NULL,
	PRIMARY KEY(`app_id`, `version`),
	FOREIGN KEY (`app_id`) REFERENCES `installed_apps`(`id`) ON UPDATE no action ON DELETE cascade
);
