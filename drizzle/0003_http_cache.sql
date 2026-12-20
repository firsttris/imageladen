CREATE TABLE `http_cache` (
	`url` text PRIMARY KEY NOT NULL,
	`etag` text,
	`body` text NOT NULL,
	`fetched_at` integer NOT NULL
);
