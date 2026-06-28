import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  text,
  varchar,
  integer,
  jsonb,
  timestamp,
  pgEnum,
} from "drizzle-orm/pg-core";

const ts = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "string" });

// Task type enum
export const taskTypeEnum = pgEnum("task_type", [
  "scrape",
  "site-search",
  "batch",
]);

// Task status enum
export const taskStatusEnum = pgEnum("task_status", [
  "pending",
  "running",
  "completed",
  "failed",
  "paused",
  "cancelled",
]);

// Crawl tasks table
export const crawl_tasks = pgTable("crawl_tasks", {
  id: uuid("id")
    .notNull()
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  team_id: uuid("team_id").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  type: taskTypeEnum("type").notNull(),
  config: jsonb("config").notNull(), // URLs, site, query, args, etc.
  profile_id: uuid("profile_id"), // FK to login_profiles
  schedule: jsonb("schedule"), // { type: 'immediate' | 'scheduled' | 'cron', value: '...' }
  status: taskStatusEnum("status").notNull().default("pending"),
  progress: jsonb("progress"), // { completed: 10, total: 100, current_url: "..." }
  error: text("error"),
  created_at: ts("created_at").notNull().defaultNow(),
  started_at: ts("started_at"),
  completed_at: ts("completed_at"),
  updated_at: ts("updated_at").notNull().defaultNow(),
});

// Login profiles table
export const login_profiles = pgTable("login_profiles", {
  id: uuid("id")
    .notNull()
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  team_id: uuid("team_id").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  site: varchar("site", { length: 255 }).notNull(), // e.g., "toutiao.com"
  storage_state: text("storage_state").notNull(), // JSON string
  expires_at: ts("expires_at"),
  created_at: ts("created_at").notNull().defaultNow(),
  updated_at: ts("updated_at").notNull().defaultNow(),
});

// Crawl results table
export const crawl_results = pgTable("crawl_results", {
  id: uuid("id")
    .notNull()
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  task_id: uuid("task_id").notNull(), // FK to crawl_tasks
  url: text("url").notNull(),
  status_code: integer("status_code"),
  markdown: text("markdown"),
  html: text("html"),
  raw_html: text("raw_html"),
  metadata: jsonb("metadata"), // { title, description, publish_time, ... }
  error: text("error"),
  created_at: ts("created_at").notNull().defaultNow(),
});

// Search results table (for site-search tasks)
export const search_results = pgTable("search_results", {
  id: uuid("id")
    .notNull()
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  task_id: uuid("task_id").notNull(), // FK to crawl_tasks
  site: varchar("site", { length: 255 }).notNull(),
  query: text("query").notNull(),
  results: jsonb("results").notNull(), // Array of search result objects
  source: varchar("source", { length: 50 }), // 'api' | 'ssr' | 'dom'
  count: integer("count"),
  created_at: ts("created_at").notNull().defaultNow(),
});

// Export types
export type CrawlTask = typeof crawl_tasks.$inferSelect;
export type NewCrawlTask = typeof crawl_tasks.$inferInsert;
export type LoginProfile = typeof login_profiles.$inferSelect;
export type NewLoginProfile = typeof login_profiles.$inferInsert;
export type CrawlResult = typeof crawl_results.$inferSelect;
export type NewCrawlResult = typeof crawl_results.$inferInsert;
export type SearchResult = typeof search_results.$inferSelect;
export type NewSearchResult = typeof search_results.$inferInsert;
