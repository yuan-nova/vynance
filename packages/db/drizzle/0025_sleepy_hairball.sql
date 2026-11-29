ALTER TABLE `advisor_dialogues` ADD `context` json;--> statement-breakpoint
ALTER TABLE `advisor_dialogues` ADD `context_version` int DEFAULT 0 NOT NULL;