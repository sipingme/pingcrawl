import { Response } from "express";
import { z } from "zod";
import { v7 as uuidv7 } from "uuid";
import { eq, and, desc } from "drizzle-orm";
import { db } from "../../db/connection";
import { login_profiles } from "../../db/schema/crawl-tasks";
import { logger as _logger } from "../../lib/logger";
import { RequestWithAuth } from "./types";
import { robustFetch } from "../../scraper/scrapeURL/lib/fetch";
import { config } from "../../config";

// Schemas
const createProfileRequestSchema = z.object({
  name: z.string().min(1).max(255),
  site: z.string().min(1).max(255),
  storageState: z.string().min(1),
  expiresAt: z.string().datetime().optional(),
});

const updateProfileRequestSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  storageState: z.string().min(1).optional(),
  expiresAt: z.string().datetime().optional(),
});

const refreshProfileRequestSchema = z.object({
  url: z.string().url(),
  timeout: z.number().int().positive().max(300000).optional(),
});

type CreateProfileRequest = z.infer<typeof createProfileRequestSchema>;
type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;
type RefreshProfileRequest = z.infer<typeof refreshProfileRequestSchema>;

// Create profile
export async function createProfileController(
  req: RequestWithAuth<{}, any, CreateProfileRequest>,
  res: Response,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "createProfileController",
    teamId: req.auth.team_id,
  });

  let body: CreateProfileRequest;
  try {
    body = createProfileRequestSchema.parse(req.body);
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : "Invalid request body",
    });
  }

  logger.info("Creating login profile", { name: body.name, site: body.site });

  try {
    const profileId = uuidv7();
    const now = new Date().toISOString();

    await db.insert(login_profiles).values({
      id: profileId,
      team_id: req.auth.team_id,
      name: body.name,
      site: body.site,
      storage_state: body.storageState,
      expires_at: body.expiresAt || null,
      created_at: now,
      updated_at: now,
    });

    const [profile] = await db
      .select()
      .from(login_profiles)
      .where(eq(login_profiles.id, profileId))
      .limit(1);

    return res.status(201).json({
      success: true,
      profile: formatProfile(profile),
    });
  } catch (error) {
    logger.error("Failed to create profile", { error });
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to create profile",
    });
  }
}

// List profiles
export async function listProfilesController(
  req: RequestWithAuth<{}, any, any>,
  res: Response,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "listProfilesController",
    teamId: req.auth.team_id,
  });

  try {
    const profiles = await db
      .select()
      .from(login_profiles)
      .where(eq(login_profiles.team_id, req.auth.team_id))
      .orderBy(desc(login_profiles.created_at));

    return res.status(200).json({
      success: true,
      profiles: profiles.map(formatProfile),
    });
  } catch (error) {
    logger.error("Failed to list profiles", { error });
    return res.status(500).json({
      success: false,
      profiles: [],
    });
  }
}

// Get profile
export async function getProfileController(
  req: RequestWithAuth<{ profileId: string }, any, any>,
  res: Response,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "getProfileController",
    teamId: req.auth.team_id,
  });

  const { profileId } = req.params;

  try {
    const [profile] = await db
      .select()
      .from(login_profiles)
      .where(
        and(
          eq(login_profiles.id, profileId),
          eq(login_profiles.team_id, req.auth.team_id),
        ),
      )
      .limit(1);

    if (!profile) {
      return res.status(404).json({
        success: false,
        error: "Profile not found",
      });
    }

    return res.status(200).json({
      success: true,
      profile: formatProfile(profile),
    });
  } catch (error) {
    logger.error("Failed to get profile", { error, profileId });
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to get profile",
    });
  }
}

// Update profile
export async function updateProfileController(
  req: RequestWithAuth<{ profileId: string }, any, UpdateProfileRequest>,
  res: Response,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "updateProfileController",
    teamId: req.auth.team_id,
  });

  const { profileId } = req.params;

  let body: UpdateProfileRequest;
  try {
    body = updateProfileRequestSchema.parse(req.body);
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : "Invalid request body",
    });
  }

  try {
    const [profile] = await db
      .select()
      .from(login_profiles)
      .where(
        and(
          eq(login_profiles.id, profileId),
          eq(login_profiles.team_id, req.auth.team_id),
        ),
      )
      .limit(1);

    if (!profile) {
      return res.status(404).json({
        success: false,
        error: "Profile not found",
      });
    }

    const updates: any = {
      updated_at: new Date().toISOString(),
    };
    if (body.name) updates.name = body.name;
    if (body.storageState) updates.storage_state = body.storageState;
    if (body.expiresAt !== undefined) updates.expires_at = body.expiresAt;

    await db
      .update(login_profiles)
      .set(updates)
      .where(eq(login_profiles.id, profileId));

    const [updated] = await db
      .select()
      .from(login_profiles)
      .where(eq(login_profiles.id, profileId))
      .limit(1);

    return res.status(200).json({
      success: true,
      profile: formatProfile(updated),
    });
  } catch (error) {
    logger.error("Failed to update profile", { error, profileId });
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to update profile",
    });
  }
}

// Delete profile
export async function deleteProfileController(
  req: RequestWithAuth<{ profileId: string }, any, any>,
  res: Response,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "deleteProfileController",
    teamId: req.auth.team_id,
  });

  const { profileId } = req.params;

  try {
    const [profile] = await db
      .select()
      .from(login_profiles)
      .where(
        and(
          eq(login_profiles.id, profileId),
          eq(login_profiles.team_id, req.auth.team_id),
        ),
      )
      .limit(1);

    if (!profile) {
      return res.status(404).json({
        success: false,
        error: "Profile not found",
      });
    }

    await db.delete(login_profiles).where(eq(login_profiles.id, profileId));

    return res.status(200).json({
      success: true,
      message: "Profile deleted",
    });
  } catch (error) {
    logger.error("Failed to delete profile", { error, profileId });
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete profile",
    });
  }
}

// Refresh profile (re-login)
export async function refreshProfileController(
  req: RequestWithAuth<{ profileId: string }, any, RefreshProfileRequest>,
  res: Response,
) {
  const logger = _logger.child({
    module: "api/v2",
    method: "refreshProfileController",
    teamId: req.auth.team_id,
  });

  const { profileId } = req.params;

  let body: RefreshProfileRequest;
  try {
    body = refreshProfileRequestSchema.parse(req.body);
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : "Invalid request body",
    });
  }

  try {
    const [profile] = await db
      .select()
      .from(login_profiles)
      .where(
        and(
          eq(login_profiles.id, profileId),
          eq(login_profiles.team_id, req.auth.team_id),
        ),
      )
      .limit(1);

    if (!profile) {
      return res.status(404).json({
        success: false,
        error: "Profile not found",
      });
    }

    if (!config.PLAYWRIGHT_MICROSERVICE_URL) {
      return res.status(503).json({
        success: false,
        error: "Playwright service is not configured",
      });
    }

    // Call /login endpoint to get new storageState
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
      logger: logger.child("refreshProfileController/robustFetch"),
      schema: z.object({
        storageState: z.string(),
      }),
      mock: null,
    });

    // Update profile with new storageState
    await db
      .update(login_profiles)
      .set({
        storage_state: response.storageState,
        updated_at: new Date().toISOString(),
      })
      .where(eq(login_profiles.id, profileId));

    const [updated] = await db
      .select()
      .from(login_profiles)
      .where(eq(login_profiles.id, profileId))
      .limit(1);

    return res.status(200).json({
      success: true,
      profile: formatProfile(updated),
    });
  } catch (error) {
    logger.error("Failed to refresh profile", { error, profileId });
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to refresh profile",
    });
  }
}

// Helper function
function formatProfile(profile: any) {
  return {
    id: profile.id,
    teamId: profile.team_id,
    name: profile.name,
    site: profile.site,
    storageState: profile.storage_state,
    expiresAt: profile.expires_at,
    createdAt: profile.created_at,
    updatedAt: profile.updated_at,
  };
}
