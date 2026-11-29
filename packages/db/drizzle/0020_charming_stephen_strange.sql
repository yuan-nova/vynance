CREATE TABLE `advisor_actions` (
	`id` char(26) NOT NULL,
	`turn_id` char(26) NOT NULL,
	`book_id` char(26) NOT NULL,
	`user_id` char(26) NOT NULL,
	`name` varchar(80) NOT NULL,
	`title` varchar(200) NOT NULL,
	`args` json NOT NULL,
	`status` enum('pending','running','done','failed','cancelled') NOT NULL DEFAULT 'pending',
	`error` text,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `advisor_actions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `advisor_turns` (
	`id` char(26) NOT NULL,
	`book_id` char(26) NOT NULL,
	`user_id` char(26) NOT NULL,
	`question` text NOT NULL,
	`answer` text NOT NULL,
	`attachments` json NOT NULL,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `advisor_turns_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `advisor_actions` ADD CONSTRAINT `advisor_actions_turn_id_advisor_turns_id_fk` FOREIGN KEY (`turn_id`) REFERENCES `advisor_turns`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advisor_actions` ADD CONSTRAINT `advisor_actions_book_id_books_id_fk` FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advisor_actions` ADD CONSTRAINT `advisor_actions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advisor_turns` ADD CONSTRAINT `advisor_turns_book_id_books_id_fk` FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advisor_turns` ADD CONSTRAINT `advisor_turns_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `advisor_actions_owner_idx` ON `advisor_actions` (`book_id`,`user_id`,`turn_id`);--> statement-breakpoint
CREATE INDEX `advisor_turns_owner_idx` ON `advisor_turns` (`book_id`,`user_id`,`created_at`);