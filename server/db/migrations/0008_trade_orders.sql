ALTER TABLE `trades` ADD `species` varchar(6);--> statement-breakpoint
ALTER TABLE `trades` ADD `price_mode` varchar(4);--> statement-breakpoint
ALTER TABLE `trades` ADD `price_per_kg` double;--> statement-breakpoint
ALTER TABLE `trades` ADD `order_no` varchar(40);--> statement-breakpoint
ALTER TABLE `trades` ADD `weighs` longtext;--> statement-breakpoint
CREATE INDEX `tr_order_idx` ON `trades` (`order_no`);