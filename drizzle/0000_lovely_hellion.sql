-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
/*
CREATE TABLE `accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`currency` text DEFAULT 'EUR' NOT NULL,
	`balance` real DEFAULT 0 NOT NULL,
	`color` text DEFAULT '#00FF88' NOT NULL,
	`icon` text DEFAULT '💳' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`notes` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `accounts_active_idx` ON `accounts` (`is_active`);--> statement-breakpoint
CREATE INDEX `accounts_type_idx` ON `accounts` (`type`);--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_name_unique` ON `accounts` (`name`);--> statement-breakpoint
CREATE TABLE `budgets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category_id` integer NOT NULL,
	`account_id` integer,
	`month` text NOT NULL,
	`amount` real NOT NULL,
	`rollover` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `budgets_month_idx` ON `budgets` (`month`);--> statement-breakpoint
CREATE UNIQUE INDEX `budgets_unique_idx` ON `budgets` (`category_id`,`account_id`,`month`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`parent_id` integer,
	`color` text DEFAULT '#AAAAAA' NOT NULL,
	`icon` text DEFAULT '📦' NOT NULL,
	`budget_type` text DEFAULT 'expense' NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `categories_type_idx` ON `categories` (`budget_type`);--> statement-breakpoint
CREATE INDEX `categories_parent_idx` ON `categories` (`parent_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `categories_name_unique` ON `categories` (`name`);--> statement-breakpoint
CREATE TABLE `categorization_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pattern` text NOT NULL,
	`category_id` integer NOT NULL,
	`priority` integer DEFAULT 0 NOT NULL,
	`is_regex` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `rules_category_idx` ON `categorization_rules` (`category_id`);--> statement-breakpoint
CREATE INDEX `rules_priority_idx` ON `categorization_rules` (`priority`);--> statement-breakpoint
CREATE TABLE `import_profiles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`col_date` text DEFAULT 'date' NOT NULL,
	`col_amount` text DEFAULT 'amount' NOT NULL,
	`col_description` text DEFAULT 'description' NOT NULL,
	`date_format` text DEFAULT 'yyyy-MM-dd' NOT NULL,
	`delimiter` text DEFAULT ',' NOT NULL,
	`skip_rows` integer DEFAULT 0 NOT NULL,
	`amount_negate` integer DEFAULT false NOT NULL,
	`col_type` text,
	`type_expense_value` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `import_profiles_name_unique` ON `import_profiles` (`name`);--> statement-breakpoint
CREATE TABLE `recurring_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`transaction_id` integer NOT NULL,
	`generated_date` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `recurring_log_date_idx` ON `recurring_log` (`generated_date`);--> statement-breakpoint
CREATE INDEX `recurring_log_tx_idx` ON `recurring_log` (`transaction_id`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`amount` real NOT NULL,
	`description` text NOT NULL,
	`from_account_id` integer,
	`to_account_id` integer,
	`category_id` integer,
	`type` text NOT NULL,
	`is_recurring` integer DEFAULT false NOT NULL,
	`recurring_rule` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`note` text,
	`imported_hash` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`to_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`from_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `tx_date_type_idx` ON `transactions` (`date`,`type`);--> statement-breakpoint
CREATE INDEX `tx_category_idx` ON `transactions` (`category_id`);--> statement-breakpoint
CREATE INDEX `tx_to_idx` ON `transactions` (`to_account_id`);--> statement-breakpoint
CREATE INDEX `tx_from_idx` ON `transactions` (`from_account_id`);--> statement-breakpoint
CREATE INDEX `tx_type_idx` ON `transactions` (`type`);--> statement-breakpoint
CREATE INDEX `tx_date_idx` ON `transactions` (`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_imported_hash_unique` ON `transactions` (`imported_hash`);
*/