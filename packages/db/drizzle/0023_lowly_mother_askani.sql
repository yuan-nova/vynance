ALTER TABLE `users` ADD `ai_instructions` text;--> statement-breakpoint
ALTER TABLE `users` ADD `ai_execution_mode` enum('confirm','direct') DEFAULT 'confirm' NOT NULL;