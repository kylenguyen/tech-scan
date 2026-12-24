CREATE TABLE `documents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`url` text NOT NULL,
	`source_id` integer,
	`query_id` integer,
	`title` text,
	`published_at` integer,
	`language` text,
	`discovered_at` integer NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`status_detail` text,
	`content_hash` text,
	`content_type` text,
	`snapshot_path` text,
	`fetched_at` integer,
	`text` text,
	FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`query_id`) REFERENCES `queries`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `documents_url_unique` ON `documents` (`url`);--> statement-breakpoint
CREATE INDEX `ix_documents_status` ON `documents` (`status`);--> statement-breakpoint
CREATE INDEX `ix_documents_content_hash` ON `documents` (`content_hash`);--> statement-breakpoint
CREATE TABLE `extractions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`document_id` integer NOT NULL,
	`initiative_id` integer,
	`data` text NOT NULL,
	`dropped_fields` text NOT NULL,
	`model` text NOT NULL,
	`prompt_version` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`initiative_id`) REFERENCES `initiatives`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_extractions_document` ON `extractions` (`document_id`);--> statement-breakpoint
CREATE INDEX `ix_extractions_initiative` ON `extractions` (`initiative_id`);--> statement-breakpoint
CREATE TABLE `initiative_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`initiative_id` integer NOT NULL,
	`kind` text NOT NULL,
	`from_stage` text,
	`to_stage` text,
	`document_id` integer,
	`occurred_at` integer NOT NULL,
	FOREIGN KEY (`initiative_id`) REFERENCES `initiatives`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_events_initiative` ON `initiative_events` (`initiative_id`);--> statement-breakpoint
CREATE TABLE `initiatives` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`country` text,
	`implementing_org` text,
	`summary` text,
	`problem_addressed` text,
	`target_population` text,
	`pillars` text NOT NULL,
	`areas` text NOT NULL,
	`professional_tasks` text NOT NULL,
	`ecosystem_mechanisms` text NOT NULL,
	`tech_types` text NOT NULL,
	`partners` text NOT NULL,
	`vendors` text NOT NULL,
	`funders` text NOT NULL,
	`risks` text NOT NULL,
	`stage` text,
	`evidence_level` text,
	`start_date` text,
	`scale` text,
	`funding` text,
	`outcomes_claimed` text,
	`embedding` blob,
	`scores` text NOT NULL,
	`score_reasons` text NOT NULL,
	`checklist` text NOT NULL,
	`risk_level` text,
	`risk_reasons` text NOT NULL,
	`priority` real,
	`suggested_label` text,
	`suggested_confidence` real,
	`suggested_reason` text,
	`label` text,
	`labelled_at` integer,
	`needs_scoring` integer DEFAULT true NOT NULL,
	`first_seen_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ix_initiatives_priority` ON `initiatives` (`priority`);--> statement-breakpoint
CREATE INDEX `ix_initiatives_label` ON `initiatives` (`label`);--> statement-breakpoint
CREATE TABLE `labels` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`initiative_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	`label` text NOT NULL,
	`reason_code` text,
	`note` text,
	`suggested_label` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`initiative_id`) REFERENCES `initiatives`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_labels_initiative` ON `labels` (`initiative_id`);--> statement-breakpoint
CREATE TABLE `llm_calls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`purpose` text NOT NULL,
	`model` text NOT NULL,
	`prompt_version` text NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`ok` integer DEFAULT true NOT NULL,
	`error` text,
	`document_id` integer,
	`initiative_id` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`initiative_id`) REFERENCES `initiatives`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `queries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`text` text NOT NULL,
	`pillar` text NOT NULL,
	`language` text NOT NULL,
	`engines` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`last_run_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `queries_text_unique` ON `queries` (`text`);--> statement-breakpoint
CREATE TABLE `queue_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`week_start` text NOT NULL,
	`initiative_id` integer NOT NULL,
	`position` integer NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	FOREIGN KEY (`initiative_id`) REFERENCES `initiatives`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_queue_items_week_initiative` ON `queue_items` (`week_start`,`initiative_id`);--> statement-breakpoint
CREATE INDEX `ix_queue_items_week` ON `queue_items` (`week_start`);--> statement-breakpoint
CREATE TABLE `runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`status` text DEFAULT 'running' NOT NULL,
	`stats` text NOT NULL,
	`error` text
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`token_hash` text NOT NULL,
	`user_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_hash_unique` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE TABLE `sources` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`kind` text DEFAULT 'rss' NOT NULL,
	`country` text NOT NULL,
	`language` text NOT NULL,
	`tier` integer NOT NULL,
	`pillars` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`etag` text,
	`last_modified` text,
	`last_polled_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sources_url_unique` ON `sources` (`url`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);