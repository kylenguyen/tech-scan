ALTER TABLE `initiatives` ADD `kind` text DEFAULT 'initiative' NOT NULL;--> statement-breakpoint
ALTER TABLE `initiatives` ADD `tech_areas` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `initiatives` ADD `readiness` text;--> statement-breakpoint
ALTER TABLE `initiatives` ADD `problems` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `initiatives` ADD `use_idea` text;--> statement-breakpoint
ALTER TABLE `queries` ADD `lane` text DEFAULT 'initiative' NOT NULL;--> statement-breakpoint
ALTER TABLE `sources` ADD `lane` text DEFAULT 'initiative' NOT NULL;