#!/usr/bin/env node
import { configDotenv } from "dotenv";
configDotenv();

import { taskWorker, closeTaskQueue } from "../services/task-queue";
import { logger } from "../lib/logger";

logger.info("Starting BullMQ task worker...");
logger.info("Worker is ready to process tasks from the queue");

// Graceful shutdown
process.on("SIGINT", async () => {
  logger.info("Received SIGINT, shutting down gracefully...");
  await closeTaskQueue();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  logger.info("Received SIGTERM, shutting down gracefully...");
  await closeTaskQueue();
  process.exit(0);
});

// Keep process alive
process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception", { error });
});

process.on("unhandledRejection", (reason, promise) => {
  logger.error("Unhandled rejection", { reason, promise });
});
