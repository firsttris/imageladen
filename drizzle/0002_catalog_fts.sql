-- Full-text search over name, description and repository (PLAN.md, "Search"); filled by server/catalog/store.ts
CREATE VIRTUAL TABLE `catalog_fts` USING fts5(`id` UNINDEXED, `name`, `summary`, `repo`, tokenize = 'unicode61 remove_diacritics 2');
