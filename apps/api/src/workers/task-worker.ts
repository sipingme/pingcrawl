#!/usr/bin/env node
import { configDotenv } from "dotenv";
configDotenv();

import { startTaskExecutor } from "../services/task-executor";
import { logger } from "../lib/logger";

logger.info("Starting task worker...");

// Start the task executor
startTaskExecutor();

// Handle graceful shutdown
process.on("SIGINT", () => {
  logger.info("Received SIGINT, shutting down gracefully...");
  process.exit(0);
});

process.on("SIGTERM", () => {
  logger.info("Received SIGTERM, shutting down gracefully...");
  process.exit(0);
});
