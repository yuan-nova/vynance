CREATE TABLE `notification_deliveries` (
	`notification_id` char(26) NOT NULL,
	`device_id` char(26) NOT NULL,
	`book_id` char(26) NOT NULL,
	`user_id` char(26) NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`lease_until` datetime(3) NOT NULL,
	`sent_at` datetime(3),
	CONSTRAINT `notification_deliveries_notification_id_device_id_pk` PRIMARY KEY(`notification_id`,`device_id`)
);
--> statement-breakpoint
ALTER TABLE `agenda_devices` ADD `created_at` datetime(3) DEFAULT (CURRENT_TIMESTAMP(3)) NOT NULL;--> statement-breakpoint
ALTER TABLE `notifications` ADD `advisor_shown_at` datetime(3);--> statement-breakpoint
ALTER TABLE `notifications` ADD `dedupe_key` varchar(100);--> statement-breakpoint
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_dedupe_uq` UNIQUE(`book_id`,`user_id`,`dedupe_key`);--> statement-breakpoint
ALTER TABLE `notification_deliveries` ADD CONSTRAINT `notification_deliveries_notification_id_notifications_id_fk` FOREIGN KEY (`notification_id`) REFERENCES `notifications`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_deliveries` ADD CONSTRAINT `notification_deliveries_device_id_agenda_devices_id_fk` FOREIGN KEY (`device_id`) REFERENCES `agenda_devices`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_deliveries` ADD CONSTRAINT `notification_deliveries_book_id_books_id_fk` FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_deliveries` ADD CONSTRAINT `notification_deliveries_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;