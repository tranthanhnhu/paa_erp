CREATE TABLE `trades` (
	`id` varchar(64) NOT NULL,
	`kind` varchar(4) NOT NULL,
	`at` varchar(19) NOT NULL,
	`tag` varchar(40) NOT NULL,
	`breed` varchar(60) NOT NULL,
	`weight_kg` double NOT NULL,
	`amount_lak` bigint NOT NULL,
	`party` varchar(120),
	`phone` varchar(30),
	`address` varchar(200),
	`note` varchar(300),
	`by_user` varchar(64) NOT NULL,
	`created_at` varchar(19) NOT NULL,
	`sort_pos` bigint NOT NULL DEFAULT 0,
	CONSTRAINT `trades_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `tr_tag_idx` ON `trades` (`tag`);--> statement-breakpoint
CREATE INDEX `tr_at_idx` ON `trades` (`at`);