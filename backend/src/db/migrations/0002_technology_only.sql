-- The scan keeps technologies only: remove the programmes, everything recorded about them, and the pages, feeds and
-- searches they came from. Model calls stay, without their links, so the token history is complete.
-- Search results still waiting without text came from the news search, which is gone.
DELETE FROM `queue_items` WHERE `initiative_id` IN (SELECT `id` FROM `initiatives` WHERE `kind` <> 'technology');--> statement-breakpoint
DELETE FROM `labels` WHERE `initiative_id` IN (SELECT `id` FROM `initiatives` WHERE `kind` <> 'technology');--> statement-breakpoint
DELETE FROM `initiative_events` WHERE `initiative_id` IN (SELECT `id` FROM `initiatives` WHERE `kind` <> 'technology');--> statement-breakpoint
DELETE FROM `extractions` WHERE `initiative_id` IN (SELECT `id` FROM `initiatives` WHERE `kind` <> 'technology') OR (`initiative_id` IS NULL AND coalesce(json_extract(`data`, '$.kind'), 'initiative') <> 'technology');--> statement-breakpoint
UPDATE `llm_calls` SET `initiative_id` = NULL WHERE `initiative_id` IN (SELECT `id` FROM `initiatives` WHERE `kind` <> 'technology');--> statement-breakpoint
DELETE FROM `initiatives` WHERE `kind` <> 'technology';--> statement-breakpoint
CREATE TEMP TABLE `programme_documents` AS SELECT `d`.`id` FROM `documents` `d` LEFT JOIN `sources` `s` ON `s`.`id` = `d`.`source_id` LEFT JOIN `queries` `q` ON `q`.`id` = `d`.`query_id` WHERE coalesce(`s`.`lane`, `q`.`lane`, 'initiative') <> 'technology' AND `d`.`id` NOT IN (SELECT `document_id` FROM `extractions`) AND `d`.`id` NOT IN (SELECT `document_id` FROM `initiative_events` WHERE `document_id` IS NOT NULL);--> statement-breakpoint
UPDATE `llm_calls` SET `document_id` = NULL WHERE `document_id` IN (SELECT `id` FROM `programme_documents`);--> statement-breakpoint
DELETE FROM `documents` WHERE `id` IN (SELECT `id` FROM `programme_documents`);--> statement-breakpoint
DROP TABLE `programme_documents`;--> statement-breakpoint
DELETE FROM `documents` WHERE `status` = 'new' AND `query_id` IS NOT NULL AND `text` IS NULL;--> statement-breakpoint
DELETE FROM `sources` WHERE `lane` <> 'technology' AND `id` NOT IN (SELECT `source_id` FROM `documents` WHERE `source_id` IS NOT NULL);--> statement-breakpoint
DELETE FROM `queries` WHERE `lane` <> 'technology' AND `id` NOT IN (SELECT `query_id` FROM `documents` WHERE `query_id` IS NOT NULL);--> statement-breakpoint
UPDATE `initiatives` SET `checklist` = replace(`checklist`, '"pillar_fit"', '"practical_use"');--> statement-breakpoint
ALTER TABLE `initiatives` DROP COLUMN `kind`;--> statement-breakpoint
ALTER TABLE `initiatives` DROP COLUMN `pillars`;--> statement-breakpoint
ALTER TABLE `initiatives` DROP COLUMN `areas`;--> statement-breakpoint
ALTER TABLE `initiatives` DROP COLUMN `professional_tasks`;--> statement-breakpoint
ALTER TABLE `initiatives` DROP COLUMN `ecosystem_mechanisms`;--> statement-breakpoint
ALTER TABLE `initiatives` DROP COLUMN `tech_types`;--> statement-breakpoint
ALTER TABLE `initiatives` DROP COLUMN `stage`;--> statement-breakpoint
ALTER TABLE `initiative_events` RENAME COLUMN `from_stage` TO `from_readiness`;--> statement-breakpoint
ALTER TABLE `initiative_events` RENAME COLUMN `to_stage` TO `to_readiness`;--> statement-breakpoint
ALTER TABLE `queue_items` DROP COLUMN `reason`;--> statement-breakpoint
ALTER TABLE `sources` DROP COLUMN `kind`;--> statement-breakpoint
ALTER TABLE `sources` DROP COLUMN `tier`;--> statement-breakpoint
ALTER TABLE `sources` DROP COLUMN `pillars`;--> statement-breakpoint
ALTER TABLE `sources` DROP COLUMN `lane`;--> statement-breakpoint
ALTER TABLE `queries` DROP COLUMN `pillar`;--> statement-breakpoint
ALTER TABLE `queries` DROP COLUMN `engines`;--> statement-breakpoint
ALTER TABLE `queries` DROP COLUMN `lane`;
