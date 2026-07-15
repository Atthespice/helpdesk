-- Up Migration

ALTER TABLE tickets ADD COLUMN summary text;

-- Down Migration

ALTER TABLE tickets DROP COLUMN summary;