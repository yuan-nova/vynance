CREATE TABLE `agenda_deliveries` (
	`event_key` varchar(191) NOT NULL,
	`book_id` char(26) NOT NULL,
	`user_id` char(26) NOT NULL,
	`sent_at` datetime(3),
	`lease_until` datetime(3) NOT NULL,
	CONSTRAINT `agenda_deliveries_event_key` PRIMARY KEY(`event_key`)
);
--> statement-breakpoint
CREATE TABLE `agenda_devices` (
	`id` char(26) NOT NULL,
	`user_id` char(26) NOT NULL,
	`endpoint_hash` char(64) NOT NULL,
	`subscription` json NOT NULL,
	CONSTRAINT `agenda_devices_id` PRIMARY KEY(`id`),
	CONSTRAINT `agenda_devices_endpoint_uq` UNIQUE(`endpoint_hash`)
);
--> statement-breakpoint
CREATE TABLE `agenda_preferences` (
	`id` char(26) NOT NULL,
	`book_id` char(26) NOT NULL,
	`user_id` char(26) NOT NULL,
	`settings` json NOT NULL,
	CONSTRAINT `agenda_preferences_id` PRIMARY KEY(`id`),
	CONSTRAINT `agenda_preferences_owner_uq` UNIQUE(`book_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `agendas` (
	`id` char(26) NOT NULL,
	`book_id` char(26) NOT NULL,
	`user_id` char(26) NOT NULL,
	`title` varchar(180) NOT NULL,
	`note` text NOT NULL,
	`date` char(10) NOT NULL,
	`time` char(5),
	`kind` varchar(20) NOT NULL,
	`offsets` json NOT NULL,
	`timezone` varchar(80) NOT NULL,
	`completed` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`deleted_at` datetime(3),
	CONSTRAINT `agendas_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `agenda_deliveries` ADD CONSTRAINT `agenda_deliveries_book_id_books_id_fk` FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `agenda_deliveries` ADD CONSTRAINT `agenda_deliveries_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `agenda_devices` ADD CONSTRAINT `agenda_devices_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `agenda_preferences` ADD CONSTRAINT `agenda_preferences_book_id_books_id_fk` FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `agenda_preferences` ADD CONSTRAINT `agenda_preferences_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `agendas` ADD CONSTRAINT `agendas_book_id_books_id_fk` FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `agendas` ADD CONSTRAINT `agendas_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `agendas_owner_date_idx` ON `agendas` (`book_id`,`user_id`,`date`);