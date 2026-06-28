import { eq, and, or } from "drizzle-orm";
import { db } from "../db/connection";
import {
  crawl_tasks,
  crawl_results,
  search_results,
  login_profiles,
} from "../db/schema/crawl-tasks";
import { logger as _logger } from "../lib/logger";
import { config } from "../config";

const logger = _logger.child({ module: "task-executor" });

interface ScrapeTaskConfig {
  urls: string[];
  scrapeOptions?: Record<string, any>;
}

interface SiteSearchTaskConfig {
  site: string;
  action: string;
  queries: string[];
  args?: Record<string, any>;
}

interface BatchTaskConfig {
  urls: string[];
  scrapeOptions?: Record<string, any>;
  concurrency?: number;
}

export class TaskExecutor {
  private isRunning = false;
  private pollInterval = 5000; // 5 seconds

  async start() {
    if (this.isRunning) {
      logger.warn("Task executor is already running");
      return;
    }

    this.isRunning = true;
    logger.info("Task executor started");

    while (this.isRunning) {
      try {
        await this.processPendingTasks();
      } catch (error) {
        logger.error("Error processing tasks", { error });
      }

      await this.sleep(this.pollInterval);
    }
  }

  stop() {
    this.isRunning = false;
    logger.info("Task executor stopped");
  }

  private async processPendingTasks() {
    // Fetch pending tasks
    const tasks = await db
      .select()
      .from(crawl_tasks)
      .where(
        or(
          eq(crawl_tasks.status, "pending"),
          and(
            eq(crawl_tasks.status, "running"),
            // Re-process stuck tasks (running for > 1 hour)
            // sql`${crawl_tasks.started_at} < NOW() - INTERVAL '1 hour'`
          ),
        ),
      )
      .limit(10);

    if (tasks.length === 0) {
      return;
    }

    logger.info(`Processing ${tasks.length} pending tasks`);

    for (const task of tasks) {
      try {
        await this.executeTask(task);
      } catch (error) {
        logger.error("Failed to execute task", { taskId: task.id, error });
        await this.markTaskFailed(task.id, error);
      }
    }
  }

  private async executeTask(task: any) {
    const taskLogger = logger.child({ taskId: task.id, type: task.type });
    taskLogger.info("Executing task", { name: task.name });

    // Mark task as running
    await db
      .update(crawl_tasks)
      .set({
        status: "running",
        started_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .where(eq(crawl_tasks.id, task.id));

    // Load profile if specified
    let storageState: string | undefined;
    if (task.profile_id) {
      const [profile] = await db
        .select()
        .from(login_profiles)
        .where(eq(login_profiles.id, task.profile_id))
        .limit(1);

      if (profile) {
        storageState = profile.storage_state;
        taskLogger.info("Loaded login profile", { profileId: profile.id });
      }
    }

    // Execute based on task type
    if (task.type === "scrape") {
      await this.executeScrapeTask(task, storageState);
    } else if (task.type === "site-search") {
      await this.executeSiteSearchTask(task, storageState);
    } else if (task.type === "batch") {
      await this.executeBatchTask(task, storageState);
    }

    // Mark task as completed
    await db
      .update(crawl_tasks)
      .set({
        status: "completed",
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .where(eq(crawl_tasks.id, task.id));

    taskLogger.info("Task completed");
  }

  private async executeScrapeTask(task: any, storageState?: string) {
    const config = task.config as ScrapeTaskConfig;
    const total = config.urls.length;

    for (let i = 0; i < config.urls.length; i++) {
      const url = config.urls[i];

      // Update progress
      await this.updateProgress(task.id, i, total, url);

      try {
        const result = await this.scrapeUrl(url, storageState, config.scrapeOptions);

        // Save result
        await db.insert(crawl_results).values({
          task_id: task.id,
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
          task_id: task.id,
          url,
          error: error instanceof Error ? error.message : String(error),
          created_at: new Date().toISOString(),
        });
      }
    }

    await this.updateProgress(task.id, total, total);
  }

  private async executeSiteSearchTask(task: any, storageState?: string) {
    const config = task.config as SiteSearchTaskConfig;
    const total = config.queries.length;

    for (let i = 0; i < config.queries.length; i++) {
      const query = config.queries[i];

      // Update progress
      await this.updateProgress(task.id, i, total, undefined, query);

      try {
        const result = await this.siteSearch(
          config.site,
          config.action,
          query,
          storageState,
          config.args,
        );

        // Save result
        await db.insert(search_results).values({
          task_id: task.id,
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
          task_id: task.id,
          site: config.site,
          query,
          results: [],
          created_at: new Date().toISOString(),
        });
      }
    }

    await this.updateProgress(task.id, total, total);
  }

  private async executeBatchTask(task: any, storageState?: string) {
    // For now, batch is the same as scrape
    // In the future, we can add concurrency control here
    await this.executeScrapeTask(task, storageState);
  }

  private async scrapeUrl(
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

  private async siteSearch(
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

  private async updateProgress(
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

  private async markTaskFailed(taskId: string, error: any) {
    await db
      .update(crawl_tasks)
      .set({
        status: "failed",
        error: error instanceof Error ? error.message : String(error),
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .where(eq(crawl_tasks.id, taskId));
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// Singleton instance
let executorInstance: TaskExecutor | null = null;

export function getTaskExecutor(): TaskExecutor {
  if (!executorInstance) {
    executorInstance = new TaskExecutor();
  }
  return executorInstance;
}

export function startTaskExecutor() {
  const executor = getTaskExecutor();
  executor.start();
}

export function stopTaskExecutor() {
  if (executorInstance) {
    executorInstance.stop();
  }
}
