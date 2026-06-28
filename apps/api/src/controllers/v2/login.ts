import { Response } from "express";
import { z } from "zod";
import { config } from "../../config";
import { logger as _logger } from "../../lib/logger";
import { RequestWithAuth } from "./types";
import { robustFetch } from "../../scraper/scrapeURL/lib/fetch";

const loginRequestSchema = z.strictObject({
  url: z.string().url(),
  timeout: z.number().int().positive().max(300000).optional(),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

export type LoginResponse = {
  success: boolean;
  storageState?: string;
  cookies?: any[];
  origins?: any[];
  error?: string;
};

export async function loginController(
  req: RequestWithAuth<{}, LoginResponse, LoginRequest>,
  res: Response<LoginResponse>,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "loginController",
    teamId: req.auth.team_id,
  });

  let body: LoginRequest;
  try {
    body = loginRequestSchema.parse(req.body);
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : "Invalid request body",
    });
  }

  logger.info("Login request", { url: body.url, timeout: body.timeout });

  if (!config.PLAYWRIGHT_MICROSERVICE_URL) {
    return res.status(503).json({
      success: false,
      error: "Playwright service is not configured. Set PLAYWRIGHT_MICROSERVICE_URL.",
    });
  }

  try {
    const response = await robustFetch({
      url: config.PLAYWRIGHT_MICROSERVICE_URL + "/login",
      headers: {
        "Content-Type": "application/json",
      },
      body: {
        url: body.url,
        timeout: body.timeout ?? 120000,
      },
      method: "POST",
      logger: logger.child("loginController/robustFetch"),
      schema: z.object({
        storageState: z.string(),
        cookies: z.array(z.any()).optional(),
        origins: z.array(z.any()).optional(),
      }),
      mock: null,
    });

    return res.status(200).json({
      success: true,
      storageState: response.storageState,
      cookies: response.cookies,
      origins: response.origins,
    });
  } catch (error) {
    logger.error("Login failed", { error });
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Login failed",
    });
  }
}
