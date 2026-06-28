import { z } from "zod";

// Task type
export const taskTypeSchema = z.enum(["scrape", "site-search", "batch"]);
export type TaskType = z.infer<typeof taskTypeSchema>;

// Task status
export const taskStatusSchema = z.enum([
  "pending",
  "running",
  "completed",
  "failed",
  "paused",
  "cancelled",
]);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

// Schedule config
export const scheduleSchema = z.union([
  z.object({ type: z.literal("immediate") }),
  z.object({
    type: z.literal("scheduled"),
    executeAt: z.string().datetime(),
  }),
  z.object({
    type: z.literal("cron"),
    expression: z.string(),
  }),
]);
export type Schedule = z.infer<typeof scheduleSchema>;

// Task config schemas
export const scrapeTaskConfigSchema = z.object({
  urls: z.array(z.string().url()).min(1),
  scrapeOptions: z.record(z.any()).optional(),
});

export const siteSearchTaskConfigSchema = z.object({
  site: z.string().min(1),
  action: z.string().default("search"),
  queries: z.array(z.string()).min(1),
  args: z.record(z.any()).optional(),
});

export const batchTaskConfigSchema = z.object({
  urls: z.array(z.string().url()).min(1),
  scrapeOptions: z.record(z.any()).optional(),
  concurrency: z.number().int().positive().max(10).default(3),
});

export const taskConfigSchema = z.union([
  scrapeTaskConfigSchema,
  siteSearchTaskConfigSchema,
  batchTaskConfigSchema,
]);
export type TaskConfig = z.infer<typeof taskConfigSchema>;

// Progress
export const progressSchema = z.object({
  completed: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  current_url: z.string().optional(),
  current_query: z.string().optional(),
});
export type Progress = z.infer<typeof progressSchema>;

// Create task request
export const createTaskRequestSchema = z.object({
  name: z.string().min(1).max(255),
  type: taskTypeSchema,
  config: taskConfigSchema,
  profileId: z.string().uuid().optional(),
  schedule: scheduleSchema.optional(),
});
export type CreateTaskRequest = z.infer<typeof createTaskRequestSchema>;

// Task response
export const taskResponseSchema = z.object({
  id: z.string().uuid(),
  teamId: z.string().uuid(),
  name: z.string(),
  type: taskTypeSchema,
  config: z.any(),
  profileId: z.string().uuid().nullable(),
  schedule: z.any().nullable(),
  status: taskStatusSchema,
  progress: progressSchema.nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  updatedAt: z.string(),
});
export type TaskResponse = z.infer<typeof taskResponseSchema>;

// List tasks request
export const listTasksRequestSchema = z.object({
  status: taskStatusSchema.optional(),
  type: taskTypeSchema.optional(),
  limit: z.number().int().positive().max(100).default(20),
  offset: z.number().int().nonnegative().default(0),
});
export type ListTasksRequest = z.infer<typeof listTasksRequestSchema>;

// List tasks response
export const listTasksResponseSchema = z.object({
  success: z.boolean(),
  tasks: z.array(taskResponseSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int(),
  offset: z.number().int(),
});
export type ListTasksResponse = z.infer<typeof listTasksResponseSchema>;

// Task detail response (includes results)
export const crawlResultSchema = z.object({
  id: z.string().uuid(),
  taskId: z.string().uuid(),
  url: z.string(),
  statusCode: z.number().int().nullable(),
  markdown: z.string().nullable(),
  html: z.string().nullable(),
  rawHtml: z.string().nullable(),
  metadata: z.any().nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
});
export type CrawlResultSchema = z.infer<typeof crawlResultSchema>;

export const searchResultSchema = z.object({
  id: z.string().uuid(),
  taskId: z.string().uuid(),
  site: z.string(),
  query: z.string(),
  results: z.array(z.any()),
  source: z.string().nullable(),
  count: z.number().int().nullable(),
  createdAt: z.string(),
});
export type SearchResultSchema = z.infer<typeof searchResultSchema>;

export const taskDetailResponseSchema = z.object({
  success: z.boolean(),
  task: taskResponseSchema,
  crawlResults: z.array(crawlResultSchema).optional(),
  searchResults: z.array(searchResultSchema).optional(),
});
export type TaskDetailResponse = z.infer<typeof taskDetailResponseSchema>;
