import { Response } from "express";
import { v7 as uuidv7 } from "uuid";
import { eq, and, desc } from "drizzle-orm";
import { db } from "../../db/connection";
import {
  crawl_tasks,
  crawl_results,
  search_results,
} from "../../db/schema/crawl-tasks";
import { logger as _logger } from "../../lib/logger";
import { RequestWithAuth } from "./types";
import {
  createTaskRequestSchema,
  CreateTaskRequest,
  listTasksRequestSchema,
  ListTasksRequest,
  ListTasksResponse,
  TaskResponse,
  TaskDetailResponse,
} from "./tasks-types";
import { enqueueTask } from "../../services/task-queue";

// Create task
export async function createTaskController(
  req: RequestWithAuth<{}, any, CreateTaskRequest>,
  res: Response,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "createTaskController",
    teamId: req.auth.team_id,
  });

  let body: CreateTaskRequest;
  try {
    body = createTaskRequestSchema.parse(req.body);
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : "Invalid request body",
    });
  }

  logger.info("Creating task", { name: body.name, type: body.type });

  try {
    const taskId = uuidv7();
    const now = new Date().toISOString();

    await db.insert(crawl_tasks).values({
      id: taskId,
      team_id: req.auth.team_id,
      name: body.name,
      type: body.type,
      config: body.config as any,
      profile_id: body.profileId || null,
      schedule: body.schedule ? (body.schedule as any) : null,
      status: "pending",
      progress: null,
      error: null,
      created_at: now,
      started_at: null,
      completed_at: null,
      updated_at: now,
    });

    const [task] = await db
      .select()
      .from(crawl_tasks)
      .where(eq(crawl_tasks.id, taskId))
      .limit(1);

    // Enqueue task to BullMQ
    await enqueueTask({
      taskId,
      teamId: req.auth.team_id,
      type: body.type,
      config: body.config,
      profileId: body.profileId,
    });

    return res.status(201).json({
      success: true,
      task: formatTaskResponse(task),
    });
  } catch (error) {
    logger.error("Failed to create task", { error });
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to create task",
    });
  }
}

// List tasks
export async function listTasksController(
  req: RequestWithAuth<{}, ListTasksResponse, any>,
  res: Response<ListTasksResponse>,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "listTasksController",
    teamId: req.auth.team_id,
  });

  let query: ListTasksRequest;
  try {
    query = listTasksRequestSchema.parse(req.query);
  } catch (error) {
    return res.status(400).json({
      success: false,
      tasks: [],
      total: 0,
      limit: 20,
      offset: 0,
    } as any);
  }

  try {
    const conditions = [eq(crawl_tasks.team_id, req.auth.team_id)];
    if (query.status) {
      conditions.push(eq(crawl_tasks.status, query.status));
    }
    if (query.type) {
      conditions.push(eq(crawl_tasks.type, query.type));
    }

    const tasks = await db
      .select()
      .from(crawl_tasks)
      .where(and(...conditions))
      .orderBy(desc(crawl_tasks.created_at))
      .limit(query.limit)
      .offset(query.offset);

    const [{ count }] = await db
      .select({ count: crawl_tasks.id })
      .from(crawl_tasks)
      .where(and(...conditions)) as any;

    return res.status(200).json({
      success: true,
      tasks: tasks.map(formatTaskResponse),
      total: Number(count) || 0,
      limit: query.limit,
      offset: query.offset,
    });
  } catch (error) {
    logger.error("Failed to list tasks", { error });
    return res.status(500).json({
      success: false,
      tasks: [],
      total: 0,
      limit: query.limit,
      offset: query.offset,
    } as any);
  }
}

// Get task detail
export async function getTaskController(
  req: RequestWithAuth<{ taskId: string }, TaskDetailResponse, any>,
  res: Response<TaskDetailResponse>,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "getTaskController",
    teamId: req.auth.team_id,
  });

  const { taskId } = req.params;

  try {
    const [task] = await db
      .select()
      .from(crawl_tasks)
      .where(
        and(
          eq(crawl_tasks.id, taskId),
          eq(crawl_tasks.team_id, req.auth.team_id),
        ),
      )
      .limit(1);

    if (!task) {
      return res.status(404).json({
        success: false,
        task: null as any,
      });
    }

    // Fetch results based on task type
    let crawlResultsData = [];
    let searchResultsData = [];

    if (task.type === "scrape" || task.type === "batch") {
      crawlResultsData = await db
        .select()
        .from(crawl_results)
        .where(eq(crawl_results.task_id, taskId))
        .orderBy(desc(crawl_results.created_at));
    }

    if (task.type === "site-search") {
      searchResultsData = await db
        .select()
        .from(search_results)
        .where(eq(search_results.task_id, taskId))
        .orderBy(desc(search_results.created_at));
    }

    return res.status(200).json({
      success: true,
      task: formatTaskResponse(task),
      crawlResults: crawlResultsData.map(formatCrawlResult),
      searchResults: searchResultsData.map(formatSearchResult),
    });
  } catch (error) {
    logger.error("Failed to get task", { error, taskId });
    return res.status(500).json({
      success: false,
      task: null as any,
    });
  }
}

// Cancel task
export async function cancelTaskController(
  req: RequestWithAuth<{ taskId: string }, any, any>,
  res: Response,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "cancelTaskController",
    teamId: req.auth.team_id,
  });

  const { taskId } = req.params;

  try {
    const [task] = await db
      .select()
      .from(crawl_tasks)
      .where(
        and(
          eq(crawl_tasks.id, taskId),
          eq(crawl_tasks.team_id, req.auth.team_id),
        ),
      )
      .limit(1);

    if (!task) {
      return res.status(404).json({
        success: false,
        error: "Task not found",
      });
    }

    if (task.status === "completed" || task.status === "cancelled") {
      return res.status(400).json({
        success: false,
        error: `Task is already ${task.status}`,
      });
    }

    await db
      .update(crawl_tasks)
      .set({
        status: "cancelled",
        updated_at: new Date().toISOString(),
      })
      .where(eq(crawl_tasks.id, taskId));

    return res.status(200).json({
      success: true,
      message: "Task cancelled",
    });
  } catch (error) {
    logger.error("Failed to cancel task", { error, taskId });
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to cancel task",
    });
  }
}

// Helper functions
function formatTaskResponse(task: any): TaskResponse {
  return {
    id: task.id,
    teamId: task.team_id,
    name: task.name,
    type: task.type,
    config: task.config,
    profileId: task.profile_id,
    schedule: task.schedule,
    status: task.status,
    progress: task.progress,
    error: task.error,
    createdAt: task.created_at,
    startedAt: task.started_at,
    completedAt: task.completed_at,
    updatedAt: task.updated_at,
  };
}

function formatCrawlResult(result: any) {
  return {
    id: result.id,
    taskId: result.task_id,
    url: result.url,
    statusCode: result.status_code,
    markdown: result.markdown,
    html: result.html,
    rawHtml: result.raw_html,
    metadata: result.metadata,
    error: result.error,
    createdAt: result.created_at,
  };
}

function formatSearchResult(result: any) {
  return {
    id: result.id,
    taskId: result.task_id,
    site: result.site,
    query: result.query,
    results: result.results,
    source: result.source,
    count: result.count,
    createdAt: result.created_at,
  };
}
