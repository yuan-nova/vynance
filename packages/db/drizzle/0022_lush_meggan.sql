CREATE TABLE `advisor_files` (
	`id` char(26) NOT NULL,
	`book_id` char(26) NOT NULL,
	`user_id` char(26) NOT NULL,
	`name` varchar(180) NOT NULL,
	`mime` varchar(120) NOT NULL,
	`size` int NOT NULL,
	`text` text NOT NULL,
	`data` mediumblob NOT NULL,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `advisor_files_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `advisor_files` ADD CONSTRAINT `advisor_files_book_id_books_id_fk` FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advisor_files` ADD CONSTRAINT `advisor_files_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `advisor_files_owner_idx` ON `advisor_files` (`book_id`,`user_id`);