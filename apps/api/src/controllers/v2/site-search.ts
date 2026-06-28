import { Response } from "express";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { config } from "../../config";
import { logger as _logger } from "../../lib/logger";
import { RequestWithAuth } from "./types";
import { robustFetch } from "../../scraper/scrapeURL/lib/fetch";

const SITES_DIR = path.join(__dirname, "..", "..", "scraper", "search-sites");

const siteSearchRequestSchema = z.strictObject({
  site: z.string().min(1),
  action: z.string().default("search"),
  args: z.record(z.string(), z.any()).default({}),
  storageState: z.string().optional(),
  timeout: z.number().int().positive().max(120000).optional(),
});

export type SiteSearchRequest = z.infer<typeof siteSearchRequestSchema>;

export type SiteSearchResponse = {
  success: boolean;
  result?: any;
  error?: string;
};

function parseMeta(scriptContent: string): Record<string, any> | null {
  const match = scriptContent.match(/\/\*\s*@meta\s*\n([\s\S]*?)\*\//);
  if (!match) return null;
  try {
    const jsonStr = match[1].trim();
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

export async function siteSearchController(
  req: RequestWithAuth<{}, SiteSearchResponse, SiteSearchRequest>,
  res: Response<SiteSearchResponse>,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "siteSearchController",
    teamId: req.auth.team_id,
  });

  let body: SiteSearchRequest;
  try {
    body = siteSearchRequestSchema.parse(req.body);
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : "Invalid request body",
    });
  }

  logger.info("Site search request", {
    site: body.site,
    action: body.action,
    args: body.args,
  });

  const scriptPath = path.join(SITES_DIR, body.site, body.action + ".js");

  if (!fs.existsSync(scriptPath)) {
    return res.status(404).json({
      success: false,
      error: `Site script not found: ${body.site}/${body.action}`,
    });
  }

  const scriptContent = fs.readFileSync(scriptPath, "utf-8");
  const meta = parseMeta(scriptContent);

  if (!meta) {
    return res.status(500).json({
      success: false,
      error: `Failed to parse @meta from script: ${body.site}/${body.action}`,
    });
  }

  const domain = meta.domain || "";
  const targetUrl = domain ? `https://${domain}` : "about:blank";

  if (!config.PLAYWRIGHT_MICROSERVICE_URL) {
    return res.status(503).json({
      success: false,
      error: "Playwright service is not configured.",
    });
  }

  try {
    const response = await robustFetch({
      url: config.PLAYWRIGHT_MICROSERVICE_URL + "/evaluate",
      headers: {
        "Content-Type": "application/json",
      },
      body: {
        url: targetUrl,
        script: scriptContent,
        args: body.args,
        storage_state: body.storageState,
        timeout: body.timeout ?? 30000,
      },
      method: "POST",
      logger: logger.child("siteSearchController/robustFetch"),
      schema: z.object({
        result: z.any().nullable(),
        pageStatusCode: z.number().optional(),
        pageError: z.string().optional(),
      }),
      mock: null,
    });

    return res.status(200).json({
      success: true,
      result: response.result,
    });
  } catch (error) {
    logger.error("Site search failed", { error });
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Site search failed",
    });
  }
}
