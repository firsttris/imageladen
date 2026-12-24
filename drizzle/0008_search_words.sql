-- The words of the full-text index with the number of apps they stand in, to correct a mistyped one (PLAN.md, "Search")
CREATE VIRTUAL TABLE `catalog_words` USING fts5vocab('catalog_fts', 'row');
