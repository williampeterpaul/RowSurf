CREATE TABLE `cell` (
	`id` text PRIMARY KEY NOT NULL,
	`state` text NOT NULL,
	`metadata` text,
	`error` text,
	`hash` text,
	`group` text,
	`itemId` text NOT NULL,
	`fieldId` text NOT NULL,
	`createdAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`updatedAt` datetime DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`itemId`) REFERENCES `item`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`fieldId`) REFERENCES `field`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `UQ_CELL_ITEM_FIELD` ON `cell` (`itemId`,`fieldId`);--> statement-breakpoint
CREATE INDEX `IDX_CELL_FIELD_STATE` ON `cell` (`fieldId`,`state`);--> statement-breakpoint
CREATE INDEX `IDX_CELL_GROUP` ON `cell` (`group`) WHERE "state" IN ('queued', 'reserved', 'running');--> statement-breakpoint
CREATE INDEX `IDX_CELL_HASH` ON `cell` (`hash`);--> statement-breakpoint
CREATE TABLE `context` (
	`id` text PRIMARY KEY NOT NULL,
	`metadata` text DEFAULT '{}' NOT NULL,
	`workspaceId` text NOT NULL,
	`createdAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`updatedAt` datetime DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `IDX_CONTEXT_WORKSPACE` ON `context` (`workspaceId`);--> statement-breakpoint
CREATE TABLE `field` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`control` text NOT NULL,
	`metadata` text DEFAULT '{}' NOT NULL,
	`condition` text,
	`runnable` integer DEFAULT false NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`workspaceId` text NOT NULL,
	`tableId` text NOT NULL,
	`createdAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`updatedAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tableId`) REFERENCES `table`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `IDX_FIELD_TABLE_POSITION` ON `field` (`tableId`,`position`);--> statement-breakpoint
CREATE TABLE `folder` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT 'Untitled folder' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`workspaceId` text NOT NULL,
	`createdAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`updatedAt` datetime DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `IDX_FOLDER_WORKSPACE` ON `folder` (`workspaceId`);--> statement-breakpoint
CREATE TABLE `integration` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`provider` text NOT NULL,
	`token` text,
	`headers` text,
	`endpoint` text,
	`limits` text NOT NULL,
	`errorMessage` text,
	`accessedAt` datetime,
	`createdAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`updatedAt` datetime DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `UQ_INTEGRATION_PROVIDER_KEY` ON `integration` (`provider`) WHERE "provider" IN ('OpenAI', 'TypeSafe');--> statement-breakpoint
CREATE TABLE `item` (
	`id` text PRIMARY KEY NOT NULL,
	`workspaceId` text NOT NULL,
	`createdAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`updatedAt` datetime DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `IDX_ITEM_WORKSPACE_CREATED` ON `item` (`workspaceId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `job` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text,
	`type` text NOT NULL,
	`group` text,
	`status` text DEFAULT 'queued' NOT NULL,
	`stage` text,
	`errors` text,
	`input` text,
	`output` text,
	`workspaceId` text NOT NULL,
	`createdAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`updatedAt` datetime DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `IDX_JOB_GROUP` ON `job` (`group`);--> statement-breakpoint
CREATE UNIQUE INDEX `UQ_JOB_FIELDS_OPEN` ON `job` (`group`) WHERE "type" = 'fields' AND "status" IN ('queued', 'processing');--> statement-breakpoint
CREATE INDEX `IDX_JOB_WORKSPACE_CREATED` ON `job` (`workspaceId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `IDX_JOB_STATUS_UPDATED` ON `job` (`status`,`updatedAt`);--> statement-breakpoint
CREATE TABLE `route` (
	`id` text PRIMARY KEY NOT NULL,
	`viewId` text NOT NULL,
	`destinationId` text NOT NULL,
	`createdAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`updatedAt` datetime DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`viewId`) REFERENCES `view`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`destinationId`) REFERENCES `table`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `UQ_ROUTE_DESTINATION` ON `route` (`viewId`,`destinationId`);--> statement-breakpoint
CREATE INDEX `IDX_ROUTE_DESTINATION` ON `route` (`destinationId`);--> statement-breakpoint
CREATE TABLE `table` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT 'Untitled table' NOT NULL,
	`auto` text DEFAULT '[]' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`folderId` text,
	`workspaceId` text NOT NULL,
	`createdAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`updatedAt` datetime DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`folderId`) REFERENCES `folder`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `IDX_TABLE_WORKSPACE` ON `table` (`workspaceId`);--> statement-breakpoint
CREATE TABLE `view` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`filters` text DEFAULT '{}' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`filterAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`tableId` text NOT NULL,
	`workspaceId` text NOT NULL,
	`createdAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`updatedAt` datetime DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`tableId`) REFERENCES `table`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`workspaceId`) REFERENCES `workspace`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `IDX_VIEW_TABLE` ON `view` (`tableId`);--> statement-breakpoint
CREATE TABLE `workspace` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text,
	`avatar` text,
	`createdAt` datetime DEFAULT (datetime('now')) NOT NULL,
	`updatedAt` datetime DEFAULT (datetime('now')) NOT NULL
);
