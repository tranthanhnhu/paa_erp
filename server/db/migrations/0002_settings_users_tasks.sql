CREATE TABLE `settings` (
	`id` varchar(40) NOT NULL,
	`value` longtext NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `settings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `fuel_counts` ADD `readings` longtext;--> statement-breakpoint
ALTER TABLE `tasks` ADD `done_note` varchar(1000);--> statement-breakpoint
ALTER TABLE `tasks` ADD `done_by` varchar(64);--> statement-breakpoint
ALTER TABLE `users` ADD `avatar` varchar(120);--> statement-breakpoint
ALTER TABLE `users` ADD `deleted` boolean DEFAULT false NOT NULL;