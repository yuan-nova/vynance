CREATE TABLE `advisor_dialogues` (
	`book_id` char(26) NOT NULL,
	`user_id` char(26) NOT NULL,
	`version` int NOT NULL DEFAULT 0,
	`state` json NOT NULL,
	CONSTRAINT `advisor_dialogues_book_id_user_id_pk` PRIMARY KEY(`book_id`,`user_id`)
);
--> statement-breakpoint
ALTER TABLE `advisor_dialogues` ADD CONSTRAINT `advisor_dialogues_book_id_books_id_fk` FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advisor_dialogues` ADD CONSTRAINT `advisor_dialogues_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;