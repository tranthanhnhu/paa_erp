CREATE TABLE `animals` (
	`id` varchar(64) NOT NULL,
	`ear_tag` varchar(20) NOT NULL,
	`species` varchar(10) NOT NULL,
	`stage` varchar(10) NOT NULL,
	`pen_id` varchar(10) NOT NULL,
	`sex` varchar(6) NOT NULL,
	`breed` varchar(60) NOT NULL,
	`entry_date` varchar(10) NOT NULL,
	`entry_weight` double NOT NULL,
	`prev_weight` double NOT NULL,
	`prev_weigh_date` varchar(10) NOT NULL,
	`current_weight` double NOT NULL,
	`last_weigh_date` varchar(10) NOT NULL,
	`status` varchar(12) NOT NULL,
	`withdrawal_until` varchar(10),
	`withdrawal_drug` varchar(120),
	`purchase_batch_id` varchar(40) NOT NULL,
	`purchase_cost` bigint NOT NULL DEFAULT 0,
	`age_months` int NOT NULL DEFAULT 0,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `animals_id` PRIMARY KEY(`id`),
	CONSTRAINT `animals_tag_uq` UNIQUE(`ear_tag`)
);
--> statement-breakpoint
CREATE TABLE `approvals` (
	`id` varchar(64) NOT NULL,
	`kind` varchar(12) NOT NULL,
	`title` varchar(200) NOT NULL,
	`requested_by` varchar(64) NOT NULL,
	`at` varchar(19) NOT NULL,
	`status` varchar(14) NOT NULL,
	`animal_ids` longtext,
	`price_per_kg` bigint,
	`buyer` varchar(120),
	`cause` varchar(80),
	`photos` longtext,
	`items_json` longtext,
	`ref_id` varchar(64),
	`note` longtext,
	`history` longtext NOT NULL,
	`decided_by` varchar(64),
	`reason` varchar(500),
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `approvals_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `attendance` (
	`id` varchar(64) NOT NULL,
	`person` varchar(60) NOT NULL,
	`user_id` varchar(64),
	`days` longtext NOT NULL,
	`zone` varchar(12) NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `attendance_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`at` varchar(19) NOT NULL,
	`user_id` varchar(64) NOT NULL,
	`command` varchar(40) NOT NULL,
	`input` longtext,
	`ok` boolean NOT NULL,
	`error` varchar(300),
	CONSTRAINT `audit_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `cash_entries` (
	`id` varchar(64) NOT NULL,
	`type` varchar(4) NOT NULL,
	`amount` double NOT NULL,
	`currency` varchar(4) NOT NULL,
	`amount_lak` bigint NOT NULL,
	`note` varchar(300) NOT NULL,
	`category` varchar(30) NOT NULL,
	`zone` varchar(12) NOT NULL,
	`method` varchar(14) NOT NULL,
	`counterparty` varchar(120),
	`date` varchar(10) NOT NULL,
	`time` varchar(5) NOT NULL,
	`attachments` longtext NOT NULL,
	`status` varchar(10) NOT NULL,
	`created_by` varchar(64) NOT NULL,
	`link` varchar(60),
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `cash_entries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `cash_locks` (
	`month` varchar(7) NOT NULL,
	`by_user` varchar(64) NOT NULL,
	`at` varchar(19) NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `cash_locks_month` PRIMARY KEY(`month`)
);
--> statement-breakpoint
CREATE TABLE `stock_counts` (
	`id` varchar(64) NOT NULL,
	`wh` varchar(4) NOT NULL,
	`date` varchar(10) NOT NULL,
	`by_user` varchar(64) NOT NULL,
	`lines_json` longtext NOT NULL,
	`overview_photos` longtext NOT NULL,
	`status` varchar(10) NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `stock_counts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `feed_checks` (
	`id` varchar(64) NOT NULL,
	`date` varchar(10) NOT NULL,
	`khu_id` varchar(10) NOT NULL,
	`shift` varchar(6) NOT NULL,
	`at` varchar(19) NOT NULL,
	`by_user` varchar(64) NOT NULL,
	`workers` longtext NOT NULL,
	`photos` longtext NOT NULL,
	`note` varchar(500),
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `feed_checks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `fertilizings` (
	`id` varchar(64) NOT NULL,
	`plot_id` varchar(64) NOT NULL,
	`date` varchar(10) NOT NULL,
	`fertilizer` varchar(80) NOT NULL,
	`kg` double NOT NULL,
	`status` varchar(12) NOT NULL,
	`by_user` varchar(80),
	`photos` longtext,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `fertilizings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `fuel_counts` (
	`id` varchar(64) NOT NULL,
	`date` varchar(10) NOT NULL,
	`item_id` varchar(64) NOT NULL,
	`method` varchar(10) NOT NULL,
	`cm` double,
	`liters` double NOT NULL,
	`book` double NOT NULL,
	`photos` longtext NOT NULL,
	`by_user` varchar(64) NOT NULL,
	`note` varchar(300),
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `fuel_counts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `harvest_logs` (
	`id` varchar(64) NOT NULL,
	`plot_id` varchar(64) NOT NULL,
	`date` varchar(10) NOT NULL,
	`time` varchar(5) NOT NULL,
	`kind` varchar(8) NOT NULL,
	`product` varchar(12) NOT NULL,
	`kg` double NOT NULL,
	`dest` varchar(8),
	`khu_id` varchar(10),
	`by_user` varchar(64) NOT NULL,
	`photos` longtext NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `harvest_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `inspections` (
	`id` varchar(64) NOT NULL,
	`plot_id` varchar(64) NOT NULL,
	`date` varchar(10) NOT NULL,
	`at` varchar(19) NOT NULL,
	`by_user` varchar(64) NOT NULL,
	`note` longtext NOT NULL,
	`photos` longtext NOT NULL,
	`workers` int NOT NULL,
	`work` varchar(60) NOT NULL,
	`worker_photos` longtext NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `inspections_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `items` (
	`id` varchar(64) NOT NULL,
	`wh` varchar(4) NOT NULL,
	`name` varchar(120) NOT NULL,
	`item_group` varchar(60) NOT NULL,
	`unit` varchar(16) NOT NULL,
	`min_stock` double NOT NULL DEFAULT 0,
	`opening` double NOT NULL DEFAULT 0,
	`in_qty` double NOT NULL DEFAULT 0,
	`out_qty` double NOT NULL DEFAULT 0,
	`price` bigint NOT NULL DEFAULT 0,
	`location` varchar(80) NOT NULL DEFAULT '',
	`kind` varchar(12) NOT NULL,
	`holder` varchar(60),
	`photo` varchar(255),
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tool_loans` (
	`id` varchar(64) NOT NULL,
	`item_id` varchar(64) NOT NULL,
	`holder` varchar(60) NOT NULL,
	`issue_date` varchar(10) NOT NULL,
	`due_date` varchar(10) NOT NULL,
	`return_date` varchar(10),
	`return_condition` varchar(10),
	`qty` double NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `tool_loans_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stock_lots` (
	`id` varchar(64) NOT NULL,
	`item_id` varchar(64) NOT NULL,
	`lot_no` varchar(40) NOT NULL,
	`expiry` varchar(10) NOT NULL,
	`qty` double NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `stock_lots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `medical_cases` (
	`id` varchar(64) NOT NULL,
	`animal_id` varchar(64) NOT NULL,
	`date` varchar(10) NOT NULL,
	`symptoms` longtext NOT NULL,
	`temp` double NOT NULL,
	`diagnosis` varchar(200) NOT NULL,
	`contagious` boolean NOT NULL,
	`treatments` longtext NOT NULL,
	`withdrawal_days` int NOT NULL,
	`last_dose_date` varchar(10) NOT NULL,
	`outcome` varchar(16) NOT NULL,
	`vet` varchar(64) NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `medical_cases_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `herd_movements` (
	`id` varchar(64) NOT NULL,
	`date` varchar(10) NOT NULL,
	`time` varchar(5) NOT NULL,
	`type` varchar(12) NOT NULL,
	`animal_ids` longtext NOT NULL,
	`from_pen_id` varchar(10),
	`to_pen_id` varchar(10),
	`from_stage` varchar(10),
	`to_stage` varchar(10),
	`reason` varchar(300),
	`created_by` varchar(64) NOT NULL,
	`status` varchar(12) NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `herd_movements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `notification_reads` (
	`id` varchar(140) NOT NULL,
	`user_id` varchar(64) NOT NULL,
	`notif_id` varchar(64) NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `notification_reads_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` varchar(64) NOT NULL,
	`at` varchar(19) NOT NULL,
	`title` varchar(200) NOT NULL,
	`body` varchar(500) NOT NULL,
	`kind` varchar(12) NOT NULL,
	`level` varchar(6) NOT NULL,
	`recipients` longtext NOT NULL,
	`link` varchar(200),
	`link_label` varchar(40),
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `permission_log` (
	`id` varchar(64) NOT NULL,
	`at` varchar(19) NOT NULL,
	`by_user` varchar(64) NOT NULL,
	`user_id` varchar(64) NOT NULL,
	`text` varchar(300) NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `permission_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `permission_sets` (
	`user_id` varchar(64) NOT NULL,
	`template_roles` longtext NOT NULL,
	`modules` longtext NOT NULL,
	`money_limit_lak` bigint NOT NULL DEFAULT 0,
	`data_scope` varchar(30) NOT NULL,
	`can_export` boolean NOT NULL DEFAULT false,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `permission_sets_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `photos` (
	`id` varchar(36) NOT NULL,
	`url` varchar(255) NOT NULL,
	`mime` varchar(40) NOT NULL,
	`size` int NOT NULL,
	`uploaded_by` varchar(64) NOT NULL,
	`at` varchar(19) NOT NULL,
	CONSTRAINT `photos_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `plots` (
	`id` varchar(64) NOT NULL,
	`code` varchar(20) NOT NULL,
	`crop` varchar(10) NOT NULL,
	`crop_name` varchar(80) NOT NULL,
	`area_ha` double NOT NULL,
	`polygon` longtext NOT NULL,
	`variety` varchar(60) NOT NULL,
	`manager` varchar(60) NOT NULL,
	`plant_date` varchar(10) NOT NULL,
	`regrowth_days` int,
	`stage` varchar(80) NOT NULL,
	`stage_key` varchar(16) NOT NULL,
	`irrigated` boolean NOT NULL,
	`note` varchar(300),
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `plots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `work_reports` (
	`id` varchar(64) NOT NULL,
	`user_id` varchar(64) NOT NULL,
	`date` varchar(10) NOT NULL,
	`at` varchar(19) NOT NULL,
	`text` longtext NOT NULL,
	`auto_summary` longtext NOT NULL,
	`photos` longtext NOT NULL,
	`issue` longtext,
	`links` longtext,
	`sent_to` longtext NOT NULL,
	`seen_by` longtext NOT NULL,
	`comments` longtext NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `work_reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `vet_rounds` (
	`id` varchar(64) NOT NULL,
	`date` varchar(10) NOT NULL,
	`khu_id` varchar(10) NOT NULL,
	`at` varchar(19) NOT NULL,
	`by_user` varchar(64) NOT NULL,
	`groups_json` longtext NOT NULL,
	`flagged` longtext NOT NULL,
	`photos` longtext NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `vet_rounds_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `report_schedules` (
	`id` varchar(64) NOT NULL,
	`report_key` varchar(40) NOT NULL,
	`title` varchar(120) NOT NULL,
	`frequency` varchar(60) NOT NULL,
	`recipients` longtext NOT NULL,
	`format` varchar(6) NOT NULL,
	`active` boolean NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `report_schedules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` varchar(64) NOT NULL,
	`title` varchar(200) NOT NULL,
	`assignees` longtext NOT NULL,
	`due` varchar(10) NOT NULL,
	`priority` varchar(4) NOT NULL,
	`checklist` longtext NOT NULL,
	`require_photo` boolean NOT NULL,
	`recurrence` varchar(40),
	`status` varchar(10) NOT NULL,
	`from_report_id` varchar(64),
	`created_by` varchar(64) NOT NULL,
	`done_at` varchar(19),
	`link` varchar(120),
	`done_photos` longtext,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `tasks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stock_txns` (
	`id` varchar(64) NOT NULL,
	`type` varchar(6) NOT NULL,
	`wh` varchar(4) NOT NULL,
	`date` varchar(10) NOT NULL,
	`time` varchar(5),
	`lines_json` longtext NOT NULL,
	`partner` varchar(120) NOT NULL,
	`target` varchar(200),
	`machine` varchar(80),
	`receiver_id` varchar(64),
	`note` varchar(300),
	`status` varchar(14) NOT NULL,
	`created_by` varchar(64) NOT NULL,
	`photos` longtext NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `stock_txns_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(64) NOT NULL,
	`username` varchar(40) NOT NULL,
	`name` varchar(80) NOT NULL,
	`roles` longtext NOT NULL,
	`phone` varchar(30) NOT NULL DEFAULT '',
	`color` varchar(16) NOT NULL DEFAULT '#2563EB',
	`active` boolean NOT NULL DEFAULT true,
	`last_login` varchar(19) NOT NULL DEFAULT '',
	`primary_demo` boolean NOT NULL DEFAULT false,
	`title` varchar(80) NOT NULL DEFAULT '',
	`password_hash` varchar(100) NOT NULL DEFAULT '',
	`token_version` int NOT NULL DEFAULT 0,
	`must_change_password` boolean NOT NULL DEFAULT false,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_username_uq` UNIQUE(`username`)
);
--> statement-breakpoint
CREATE TABLE `vet_schedules` (
	`id` varchar(64) NOT NULL,
	`disease` varchar(120) NOT NULL,
	`vaccine` varchar(120) NOT NULL,
	`pens` longtext NOT NULL,
	`stages` longtext NOT NULL,
	`heads` int NOT NULL,
	`date` varchar(10) NOT NULL,
	`status` varchar(12) NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `vet_schedules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `animals_status_idx` ON `animals` (`status`,`pen_id`);--> statement-breakpoint
CREATE INDEX `ap_status_idx` ON `approvals` (`status`);--> statement-breakpoint
CREATE INDEX `audit_at_idx` ON `audit_log` (`at`);--> statement-breakpoint
CREATE INDEX `cash_date_idx` ON `cash_entries` (`date`);--> statement-breakpoint
CREATE INDEX `fc_date_idx` ON `feed_checks` (`date`,`khu_id`);--> statement-breakpoint
CREATE INDEX `hl_plot_idx` ON `harvest_logs` (`plot_id`);--> statement-breakpoint
CREATE INDEX `mc_animal_idx` ON `medical_cases` (`animal_id`);--> statement-breakpoint
CREATE INDEX `mv_date_idx` ON `herd_movements` (`date`);--> statement-breakpoint
CREATE INDEX `nr_user_idx` ON `notification_reads` (`user_id`);--> statement-breakpoint
CREATE INDEX `wr_date_idx` ON `work_reports` (`date`,`user_id`);--> statement-breakpoint
CREATE INDEX `vr_date_idx` ON `vet_rounds` (`date`);--> statement-breakpoint
CREATE INDEX `tx_date_idx` ON `stock_txns` (`date`);--> statement-breakpoint
CREATE INDEX `tx_receiver_idx` ON `stock_txns` (`receiver_id`,`status`);