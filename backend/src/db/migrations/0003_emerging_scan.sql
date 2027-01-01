CREATE TABLE `feeds` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`publisher_id` integer NOT NULL,
	`url` text NOT NULL,
	`kind` text NOT NULL,
	`name` text,
	`links` text,
	`country` text,
	`enabled` integer DEFAULT true NOT NULL,
	`etag` text,
	`last_modified` text,
	`last_polled_at` integer,
	`last_new_at` integer,
	`last_error` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`publisher_id`) REFERENCES `publishers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `feeds_url_unique` ON `feeds` (`url`);--> statement-breakpoint
CREATE INDEX `ix_feeds_publisher` ON `feeds` (`publisher_id`);--> statement-breakpoint
CREATE TABLE `list_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`week_start` text NOT NULL,
	`position` integer NOT NULL,
	`publication_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`publication_id`) REFERENCES `publications`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `list_entries_publication_id_unique` ON `list_entries` (`publication_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_list_entries_week_position` ON `list_entries` (`week_start`,`position`);--> statement-breakpoint
CREATE TABLE `publications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`url` text NOT NULL,
	`feed_id` integer,
	`publisher_id` integer,
	`via_id` integer,
	`publisher_name` text NOT NULL,
	`publisher_type` text NOT NULL,
	`country` text,
	`language` text,
	`title` text NOT NULL,
	`title_key` text NOT NULL,
	`title_english` text,
	`summary` text DEFAULT '' NOT NULL,
	`page_text` text,
	`needs_page` integer DEFAULT false NOT NULL,
	`published_at` integer,
	`date_kind` text NOT NULL,
	`discovered_at` integer NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`sort_attempts` integer DEFAULT 0 NOT NULL,
	`field` text,
	`technology_id` integer,
	`new_technology` text,
	`stage` text,
	`advance` integer,
	`movement` integer,
	`reach` integer,
	`score` integer,
	`finding` text,
	`check_passed` integer,
	`check_reason` text,
	`checked_at` integer,
	`read_from` text,
	`whats_new` text,
	`application` text,
	`main_limit` text,
	FOREIGN KEY (`feed_id`) REFERENCES `feeds`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`publisher_id`) REFERENCES `publishers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`via_id`) REFERENCES `publications`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`technology_id`) REFERENCES `technologies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `publications_url_unique` ON `publications` (`url`);--> statement-breakpoint
CREATE INDEX `ix_publications_status` ON `publications` (`status`);--> statement-breakpoint
CREATE INDEX `ix_publications_title_key` ON `publications` (`title_key`);--> statement-breakpoint
CREATE INDEX `ix_publications_technology` ON `publications` (`technology_id`);--> statement-breakpoint
CREATE TABLE `publishers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`homepage` text NOT NULL,
	`type` text NOT NULL,
	`country` text NOT NULL,
	`language` text NOT NULL,
	`note` text,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `publishers_name_unique` ON `publishers` (`name`);--> statement-breakpoint
CREATE TABLE `technologies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`field` text NOT NULL,
	`description` text,
	`stage` text NOT NULL,
	`msf_link` text,
	`origin` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`first_seen_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `technologies_name_unique` ON `technologies` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `technologies_name_key_unique` ON `technologies` (`name_key`);