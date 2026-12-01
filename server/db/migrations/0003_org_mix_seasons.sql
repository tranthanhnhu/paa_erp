CREATE TABLE `delegations` (
	`id` varchar(64) NOT NULL,
	`area` varchar(30) NOT NULL,
	`from_user` varchar(64) NOT NULL,
	`to_user` varchar(64) NOT NULL,
	`since` varchar(10) NOT NULL,
	`until` varchar(10),
	`note` varchar(300),
	`status` varchar(10) NOT NULL,
	`at` varchar(19) NOT NULL,
	`revoked_at` varchar(19),
	`revoked_by` varchar(64),
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `delegations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `mix_batches` (
	`id` varchar(64) NOT NULL,
	`date` varchar(10) NOT NULL,
	`at` varchar(19) NOT NULL,
	`recipe_id` varchar(40) NOT NULL,
	`recipe_name` varchar(120) NOT NULL,
	`total_kg` double NOT NULL,
	`lines_json` longtext NOT NULL,
	`pen_ids` longtext NOT NULL,
	`workers` longtext NOT NULL,
	`by_user` varchar(64) NOT NULL,
	`photos` longtext NOT NULL,
	`note` varchar(500),
	`txn_id` varchar(64),
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `mix_batches_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `plot_costs` (
	`id` varchar(64) NOT NULL,
	`plot_id` varchar(64) NOT NULL,
	`season_id` varchar(64),
	`date` varchar(10) NOT NULL,
	`kind` varchar(12) NOT NULL,
	`description` varchar(300) NOT NULL,
	`amount_lak` bigint NOT NULL,
	`by_user` varchar(64) NOT NULL,
	`at` varchar(19) NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `plot_costs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `routine_logs` (
	`id` varchar(80) NOT NULL,
	`routine_id` varchar(64) NOT NULL,
	`date` varchar(10) NOT NULL,
	`by_user` varchar(64) NOT NULL,
	`at` varchar(19) NOT NULL,
	`note` varchar(1000),
	`photos` longtext NOT NULL,
	`workers` longtext,
	`review` longtext,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `routine_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `routines` (
	`id` varchar(64) NOT NULL,
	`title` varchar(200) NOT NULL,
	`area` varchar(30),
	`assignees` longtext NOT NULL,
	`freq` varchar(6) NOT NULL,
	`days` longtext NOT NULL,
	`time` varchar(5),
	`checklist` longtext NOT NULL,
	`require_photo` boolean NOT NULL,
	`link` varchar(120),
	`note` varchar(500),
	`active` boolean NOT NULL,
	`created_by` varchar(64) NOT NULL,
	`at` varchar(19) NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `routines_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `seasons` (
	`id` varchar(64) NOT NULL,
	`plot_id` varchar(64) NOT NULL,
	`crop` varchar(6) NOT NULL,
	`crop_name` varchar(80) NOT NULL,
	`variety` varchar(60) NOT NULL,
	`start_date` varchar(10) NOT NULL,
	`expected_harvest` varchar(10),
	`end_date` varchar(10),
	`status` varchar(12) NOT NULL,
	`note` varchar(300),
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `seasons_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `approvals` ADD `urgent` boolean;--> statement-breakpoint
ALTER TABLE `approvals` ADD `paid_lak` bigint;--> statement-breakpoint
ALTER TABLE `approvals` ADD `cash_id` varchar(64);--> statement-breakpoint
ALTER TABLE `harvest_logs` ADD `season_id` varchar(64);--> statement-breakpoint
ALTER TABLE `harvest_logs` ADD `loads` longtext;--> statement-breakpoint
ALTER TABLE `harvest_logs` ADD `note` varchar(300);--> statement-breakpoint
ALTER TABLE `inspections` ADD `growth` varchar(12);--> statement-breakpoint
ALTER TABLE `inspections` ADD `issues` longtext;--> statement-breakpoint
ALTER TABLE `inspections` ADD `height_cm` double;--> statement-breakpoint
ALTER TABLE `tasks` ADD `done_workers` longtext;--> statement-breakpoint
ALTER TABLE `tasks` ADD `area` varchar(30);--> statement-breakpoint
ALTER TABLE `tasks` ADD `review` longtext;--> statement-breakpoint
ALTER TABLE `users` ADD `manager_id` varchar(64);--> statement-breakpoint
CREATE INDEX `dl_to_idx` ON `delegations` (`to_user`,`status`);--> statement-breakpoint
CREATE INDEX `mx_date_idx` ON `mix_batches` (`date`);--> statement-breakpoint
CREATE INDEX `pc_plot_idx` ON `plot_costs` (`plot_id`);--> statement-breakpoint
CREATE INDEX `rl_date_idx` ON `routine_logs` (`date`);--> statement-breakpoint
CREATE INDEX `ss_plot_idx` ON `seasons` (`plot_id`);