import { Queue, Worker, Job, QueueEvents } from "bullmq";
import IORedis from "ioredis";
import { config } from "../config";
import { logger as _logger } from "../lib/logger";
import { eq } from "drizzle-orm";
import { db } from "../db/connection";
import {
  crawl_tasks,
  crawl_results,
  search_results,
  login_profiles,
} from "../db/schema/crawl-tasks";

const logger = _logger.child({ module: "task-queue" });

// Redis connection for BullMQ
const connection = new IORedis(config.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: null,
});

// Task job data interface
interface TaskJobData {
  taskId: string;
  teamId: string;
  type: "scrape" | "site-search" | "batch";
  config: any;
  profileId?: string;
}

// Create queue
export const taskQueue = new Queue<TaskJobData>("crawl-tasks", {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 5000, // 5s, 25s, 125s
    },
    removeOnComplete: {
      age: 86400, // Keep completed jobs for 24 hours
      count: 1000,
    },
    removeOnFail: {
      age: 604800, // Keep failed jobs for 7 days
    },
  },
});

// Queue events for monitoring
const queueEvents = new QueueEvents("crawl-tasks", { connection });

queueEvents.on("completed", ({ jobId }) => {
  logger.info("Job completed", { jobId });
});

queueEvents.on("failed", ({ jobId, failedReason }) => {
  logger.error("Job failed", { jobId, failedReason });
});

// Worker processor
async function processTask(job: Job<TaskJobData>) {
  const { taskId, teamId, type, config: taskConfig, profileId } = job.data;
  const jobLogger = logger.child({ jobId: job.id, taskId, type });

  jobLogger.info("Processing task", { name: job.name });

  try {
    // Mark task as running
    await db
      .update(crawl_tasks)
      .set({
        status: "running",
        started_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .where(eq(crawl_tasks.id, taskId));

    // Load profile if specified
    let storageState: string | undefined;
    if (profileId) {
      const [profile] = await db
        .select()
        .from(login_profiles)
        .where(eq(login_profiles.id, profileId))
        .limit(1);

      if (profile) {
        storageState = profile.storage_state;
        jobLogger.info("Loaded login profile", { profileId });
      }
    }

    // Execute based on task type
    if (type === "scrape") {
      await executeScrapeTask(taskId, taskConfig, storageState, job);
    } else if (type === "site-search") {
      await executeSiteSearchTask(taskId, taskConfig, storageState, job);
    } else if (type === "batch") {
      await executeBatchTask(taskId, taskConfig, storageState, job);
    }

    // Mark task as completed
    await db
      .update(crawl_tasks)
      .set({
        status: "completed",
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .where(eq(crawl_tasks.id, taskId));

    jobLogger.info("Task completed successfully");
  } catch (error) {
    jobLogger.error("Task failed", { error });

    // Mark task as failed
    await db
      .update(crawl_tasks)
      .set({
        status: "failed",
        error: error instanceof Error ? error.message : String(error),
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .where(eq(crawl_tasks.id, taskId));

    throw error; // Re-throw for BullMQ retry logic
  }
}

async function executeScrapeTask(
  taskId: string,
  config: any,
  storageState?: string,
  job?: Job,
) {
  const urls = config.urls || [];
  const total = urls.length;

  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];

    // Update progress
    if (job) {
      await job.updateProgress((i / total) * 100);
    }
    await updateProgress(taskId, i, total, url);

    try {
      const result = await scrapeUrl(url, storageState, config.scrapeOptions);

      await db.insert(crawl_results).values({
        task_id: taskId,
        url,
        status_code: result.statusCode,
        markdown: result.markdown,
        html: result.html,
        raw_html: result.rawHtml,
        metadata: result.metadata,
        error: result.error,
        created_at: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("Failed to scrape URL", { url, error });
      await db.insert(crawl_results).values({
        task_id: taskId,
        url,
        error: error instanceof Error ? error.message : String(error),
        created_at: new Date().toISOString(),
      });
    }
  }

  if (job) {
    await job.updateProgress(100);
  }
  await updateProgress(taskId, total, total);
}

async function executeSiteSearchTask(
  taskId: string,
  config: any,
  storageState?: string,
  job?: Job,
) {
  const queries = config.queries || [];
  const total = queries.length;

  for (let i = 0; i < queries.length; i++) {
    const query = queries[i];

    if (job) {
      await job.updateProgress((i / total) * 100);
    }
    await updateProgress(taskId, i, total, undefined, query);

    try {
      const result = await siteSearch(
        config.site,
        config.action || "search",
        query,
        storageState,
        config.args,
      );

      await db.insert(search_results).values({
        task_id: taskId,
        site: config.site,
        query,
        results: result.results || [],
        source: result.source,
        count: result.count,
        created_at: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("Failed to search", { site: config.site, query, error });
      await db.insert(search_results).values({
        task_id: taskId,
        site: config.site,
        query,
        results: [],
        created_at: new Date().toISOString(),
      });
    }
  }

  if (job) {
    await job.updateProgress(100);
  }
  await updateProgress(taskId, total, total);
}

async function executeBatchTask(
  taskId: string,
  config: any,
  storageState?: string,
  job?: Job,
) {
  // For now, batch is the same as scrape
  await executeScrapeTask(taskId, config, storageState, job);
}

async function scrapeUrl(
  url: string,
  storageState?: string,
  scrapeOptions?: Record<string, any>,
): Promise<any> {
  const apiUrl = config.TEST_API_URL || "http://localhost:3002";
  const body: any = {
    url,
    formats: [{ type: "markdown" }],
    maxAge: 0,
    ...scrapeOptions,
  };

  if (storageState) {
    body.storageState = storageState;
  }

  const response = await fetch(`${apiUrl}/v2/scrape`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.INTERNAL_API_KEY || ""}`,
    },
    body: JSON.stringify(body),
  });

  const data = await response.json();
  if (!data.success) {
    throw new Error(data.error || "Scrape failed");
  }

  return {
    statusCode: data.data?.metadata?.pageStatusCode || 200,
    markdown: data.data?.markdown,
    html: data.data?.html,
    rawHtml: data.data?.rawHtml,
    metadata: data.data?.metadata,
    error: data.data?.metadata?.pageError,
  };
}

async function siteSearch(
  site: string,
  action: string,
  query: string,
  storageState?: string,
  args?: Record<string, any>,
): Promise<any> {
  const apiUrl = config.TEST_API_URL || "http://localhost:3002";
  const body: any = {
    site,
    action,
    args: { query, ...args },
  };

  if (storageState) {
    body.storageState = storageState;
  }

  const response = await fetch(`${apiUrl}/v2/site-search`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.INTERNAL_API_KEY || ""}`,
    },
    body: JSON.stringify(body),
  });

  const data = await response.json();
  if (!data.success) {
    throw new Error(data.error || "Site search failed");
  }

  return data.result || {};
}

async function updateProgress(
  taskId: string,
  completed: number,
  total: number,
  currentUrl?: string,
  currentQuery?: string,
) {
  await db
    .update(crawl_tasks)
    .set({
      progress: {
        completed,
        total,
        current_url: currentUrl,
        current_query: currentQuery,
      },
      updated_at: new Date().toISOString(),
    })
    .where(eq(crawl_tasks.id, taskId));
}

// Create worker
export const taskWorker = new Worker<TaskJobData>("crawl-tasks", processTask, {
  connection,
  concurrency: 5, // Process 5 tasks concurrently
  limiter: {
    max: 10, // Max 10 jobs per duration
    duration: 1000, // 1 second
  },
});

taskWorker.on("completed", (job) => {
  logger.info("Worker completed job", { jobId: job.id });
});

taskWorker.on("failed", (job, err) => {
  logger.error("Worker failed job", { jobId: job?.id, error: err });
});

taskWorker.on("error", (err) => {
  logger.error("Worker error", { error: err });
});

// Helper function to add task to queue
export async function enqueueTask(taskData: TaskJobData, options?: any) {
  const job = await taskQueue.add(`task-${taskData.taskId}`, taskData, {
    jobId: taskData.taskId, // Use taskId as jobId for idempotency
    ...options,
  });

  logger.info("Task enqueued", {
    taskId: taskData.taskId,
    jobId: job.id,
    type: taskData.type,
  });

  return job;
}

// Graceful shutdown
export async function closeTaskQueue() {
  await taskQueue.close();
  await taskWorker.close();
  await queueEvents.close();
  await connection.quit();
  logger.info("Task queue closed");
}
