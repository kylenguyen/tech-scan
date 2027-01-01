CREATE TABLE `__new_llm_calls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`purpose` text NOT NULL,
	`model` text NOT NULL,
	`prompt_version` text NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`ok` integer DEFAULT true NOT NULL,
	`error` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_llm_calls`("id", "purpose", "model", "prompt_version", "input_tokens", "output_tokens", "ok", "error", "created_at") SELECT "id", "purpose", "model", "prompt_version", "input_tokens", "output_tokens", "ok", "error", "created_at" FROM `llm_calls`;--> statement-breakpoint
DROP TABLE `llm_calls`;--> statement-breakpoint
ALTER TABLE `__new_llm_calls` RENAME TO `llm_calls`;--> statement-breakpoint
DROP TABLE `queue_items`;--> statement-breakpoint
DROP TABLE `labels`;--> statement-breakpoint
DROP TABLE `initiative_events`;--> statement-breakpoint
DROP TABLE `extractions`;--> statement-breakpoint
DROP TABLE `initiatives`;--> statement-breakpoint
DROP TABLE `documents`;--> statement-breakpoint
DROP TABLE `queries`;--> statement-breakpoint
DROP TABLE `sources`;--> statement-breakpoint
DELETE FROM `runs`;
