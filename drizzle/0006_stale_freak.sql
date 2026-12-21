ALTER TABLE `catalog_entries` ADD `created` text;--> statement-breakpoint
-- The catalog stored before has no creation dates: it is loaded again on the next check, even if unchanged
UPDATE `catalog_meta` SET `value` = '' WHERE `key` = 'generatedAt';--> statement-breakpoint
DELETE FROM `catalog_meta` WHERE `key` = 'checkedAt';
