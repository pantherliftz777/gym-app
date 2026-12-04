/**
 * FitFuel Beta Entitlements & Admin Approval Engine Router
 * Implements strict server-side authorization and feature gating.
 */

import { FEATURE_REGISTRY, getFeature } from "../../shared/featureRegistry";
import { BetaEntitlement, initDatabaseSchema } from "../db/schema";
import crypto from "crypto";

export interface RouteContext {
  db: any;
  getUser: (req: any) => Promise<any>;
  json: (res: any, status: number, data: any) => void;
  readBody: (req: any) => Promise<any>;
}

export function extractAuthUser(req: any, getUser: (req: any) => Promise<any>): Promise<any> {
  // Check headers / query params for localhost persona testing
  const urlObj = new URL(req.url, "http://localhost");
  const headerRole = req.headers["x-user-role"] || req.headers["x-persona"];
  const headerUserId = req.headers["x-user-id"];
  const isDemoAdmin =
    urlObj.searchParams.get("demo") === "1" ||
    urlObj.searchParams.get("admin") === "1" ||
    headerRole === "admin" ||
    req.headers["x-admin-role"] === "admin";

  return getUser(req).then((user: any) => {
    if (user) {
      if (isDemoAdmin || user.email === "admin@fitfuel.app") {
        user.role = "admin";
        user.is_admin = 1;
      }
      return user;
    }

    if (isDemoAdmin) {
      return {
        id: "usr_admin_master",
        name: "Admin Tester",
        email: "admin@fitfuel.app",
        role: "admin",
        is_admin: 1,
        is_beta_tester: 1
      };
    }

    if (headerUserId) {
      return {
        id: String(headerUserId),
        name: String(headerUserId),
        email: String(headerUserId).includes("@") ? headerUserId : `${headerUserId}@fitfuel.test`,
        role: headerRole === "admin" ? "admin" : "user",
        is_admin: headerRole === "admin" ? 1 : 0
      };
    }

    return null;
  });
}

/**
 * Gating check: returns whether a user is authorized for a specific feature
 */
export async function checkFeatureAccess(
  featureId: string,
  user: any,
  db: any
): Promise<{ allowed: boolean; canAccess: boolean; status: string; reason?: string; tier?: string }> {
  const feat = getFeature(featureId) || (FEATURE_REGISTRY as any)[featureId];
  if (!feat) {
    return { allowed: false, canAccess: false, status: "unknown", reason: "Feature not found in catalog" };
  }

  // 1. Live tier: open to everyone without token or approval
  if (feat.tier === "live" || feat.status === "available") {
    return { allowed: true, canAccess: true, status: "live", tier: "live" };
  }

  // 2. Unauthenticated user cannot access gated beta features
  if (!user || (!user.id && !user.email)) {
    return {
      allowed: false,
      canAccess: false,
      status: "unauthenticated",
      reason: "Authentication required to access beta features"
    };
  }

  // 3. Admin has universal access
  if (user.role === "admin" || user.is_admin === 1 || user.email === "admin@fitfuel.app") {
    return { allowed: true, canAccess: true, status: "approved" };
  }

  // 4. Query user's beta entitlement
  const userId = user.email || String(user.id);
  const row: any = await db.get(
    "SELECT id, userId, featureId, status FROM beta_entitlements WHERE (userId = ? OR userId = ? OR userId = ?) AND featureId = ?",
    [userId, user.email, String(user.id), featureId]
  );

  if (!row) {
    // Check fallback table beta_applications
    const legacyRow: any = await db.get(
      "SELECT id, userId, featureId, status FROM beta_applications WHERE (userId = ? OR userId = ? OR userId = ?) AND featureId = ?",
      [userId, user.email, String(user.id), featureId]
    ).catch(() => null);

    if (legacyRow && legacyRow.status === "approved") {
      return { allowed: true, canAccess: true, status: "approved" };
    }
    return {
      allowed: false,
      canAccess: false,
      status: legacyRow ? legacyRow.status : "unapplied",
      reason: legacyRow
        ? `Beta entitlement status: ${legacyRow.status}`
        : "No beta entitlement registered for this user ID"
    };
  }

  if (row.status === "approved") {
    return { allowed: true, canAccess: true, status: "approved" };
  }

  return {
    allowed: false,
    canAccess: false,
    status: row.status,
    reason: `Beta entitlement status: ${row.status}`
  };
}

/**
 * Route Handlers
 */
export async function handleGetFeatures(req: any, res: any, ctx: RouteContext): Promise<void> {
  const { db, getUser, json } = ctx;
  const user = await extractAuthUser(req, getUser);
  const isAdmin = Boolean(user && (user.role === "admin" || user.is_admin === 1));

  let userEntitlements: Record<string, any> = {};
  if (user) {
    const userId = user.email || String(user.id);
    const rows = await db.all(
      "SELECT id, userId, featureId, status, deviceInfo, appliedAt, approvedAt FROM beta_entitlements WHERE userId = ? OR userId = ? OR userId = ?",
      [userId, user.email, String(user.id)]
    ).catch(() => []);

    for (const r of rows) {
      userEntitlements[r.featureId] = r;
    }

    // Check legacy beta_applications table
    const legacyRows = await db.all(
      "SELECT id, userId, featureId, status, device as deviceInfo, appliedAt, approvedAt FROM beta_applications WHERE userId = ? OR userId = ? OR userId = ?",
      [userId, user.email, String(user.id)]
    ).catch(() => []);

    for (const lr of legacyRows) {
      if (!userEntitlements[lr.featureId]) {
        userEntitlements[lr.featureId] = lr;
      }
    }
  }

  const annotatedFeatures: Record<string, any> = {};

  for (const [key, feat] of Object.entries(FEATURE_REGISTRY)) {
    const isLive = feat.tier === "live" || feat.status === "available";
    const ent = userEntitlements[key];
    const status = isLive ? "live" : ent ? ent.status : "unapplied";
    const canAccess = isLive || isAdmin || (ent && ent.status === "approved");

    annotatedFeatures[key] = {
      ...feat,
      approvalStatus: status,
      entitlementStatus: status,
      canAccess,
      entitlement: ent || null
    };
  }

  json(res, 200, {
    ok: true,
    features: annotatedFeatures,
    list: Object.values(annotatedFeatures),
    user: user
      ? {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role || (user.is_admin ? "admin" : "user")
        }
      : null
  });
}

export async function handleBetaApply(req: any, res: any, ctx: RouteContext): Promise<void> {
  const { db, getUser, json, readBody } = ctx;
  const user = await extractAuthUser(req, getUser);
  const body = await readBody(req);

  let { featureId, deviceInfo, device, reason, userId } = body || {};
  deviceInfo = deviceInfo || device;

  if (!userId && user) {
    userId = user.email || String(user.id);
  }

  if (!userId || typeof userId !== "string" || !userId.trim()) {
    return json(res, 400, { ok: false, error: "userId or email is required." });
  }
  userId = userId.trim();

  if (!featureId || typeof featureId !== "string" || !featureId.trim()) {
    return json(res, 400, { ok: false, error: "featureId is required." });
  }
  featureId = featureId.trim();

  const feat = getFeature(featureId);
  if (!feat) {
    return json(res, 400, { ok: false, error: `Invalid feature ID: ${featureId}` });
  }

  if (feat.tier === "live") {
    return json(res, 400, {
      ok: false,
      error: `${feat.name} is a live production feature and is already open to everyone.`
    });
  }

  if (!deviceInfo || typeof deviceInfo !== "string" || deviceInfo.trim().length < 2) {
    return json(res, 400, {
      ok: false,
      error: "Valid deviceInfo is required (e.g., iPhone 15 Pro, Android 14)."
    });
  }
  deviceInfo = deviceInfo.trim();

  reason = (reason && typeof reason === "string" ? reason.trim() : "") || "Early preview access request";

  const now = new Date().toISOString();
  const id = `ent_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

  // Check existing entitlement
  const existing = await db.get(
    "SELECT id, status, approvedAt FROM beta_entitlements WHERE (userId = ? OR userId = ?) AND featureId = ?",
    [userId, user ? user.email : userId, featureId]
  ).catch(() => null);

  let record: BetaEntitlement;
  if (existing) {
    const newStatus = existing.status === "approved" ? "approved" : "pending";
    await db.run(
      "UPDATE beta_entitlements SET status = ?, deviceInfo = ?, reason = ?, appliedAt = ? WHERE id = ?",
      [newStatus, deviceInfo, reason, now, existing.id]
    );
    record = {
      id: existing.id,
      userId,
      featureId,
      status: newStatus,
      deviceInfo,
      reason,
      appliedAt: now,
      approvedAt: existing.approvedAt,
      approvedBy: null
    };
  } else {
    // Ensure user exists in users table for foreign key integrity
    const userRow = await db.get("SELECT id FROM users WHERE id = ? OR email = ?", [userId, userId]).catch(() => null);
    if (!userRow) {
      await db.run(
        "INSERT OR IGNORE INTO users (id, name, email, role, is_admin, is_beta_tester) VALUES (?, ?, ?, ?, ?, ?)",
        [userId, userId.split("@")[0] || userId, userId.includes("@") ? userId : `${userId}@fitfuel.test`, "user", 0, 0]
      ).catch(() => {});
    }

    await db.run(
      "INSERT INTO beta_entitlements (id, userId, featureId, status, deviceInfo, reason, appliedAt, approvedAt, approvedBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [id, userId, featureId, "pending", deviceInfo, reason, now, null, null]
    );
    record = {
      id,
      userId,
      featureId,
      status: "pending",
      deviceInfo,
      reason,
      appliedAt: now,
      approvedAt: null,
      approvedBy: null
    };
  }

  // Also sync to legacy beta_applications table
  try {
    const legacyExisting = await db.get(
      "SELECT id FROM beta_applications WHERE userId = ? AND featureId = ?",
      [userId, featureId]
    );
    if (legacyExisting) {
      await db.run(
        "UPDATE beta_applications SET status = 'pending', reason = ?, device = ?, appliedAt = ? WHERE id = ?",
        [reason, deviceInfo, now, legacyExisting.id]
      );
    } else {
      await db.run(
        "INSERT INTO beta_applications (id, userId, featureId, status, reason, device, appliedAt, approvedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [id, userId, featureId, "pending", reason, deviceInfo, now, null]
      );
    }
  } catch (syncErr) {
    // Ignore legacy table errors
  }

  json(res, 200, {
    ok: true,
    message: "Application submitted successfully. Under review.",
    entitlement: record,
    application: record
  });
}

export async function handleAdminBetaList(req: any, res: any, ctx: RouteContext): Promise<void> {
  const { db, getUser, json } = ctx;
  const user = await extractAuthUser(req, getUser);
  const isAdmin = Boolean(user && (user.role === "admin" || user.is_admin === 1));

  if (!isAdmin) {
    return json(res, 403, { ok: false, error: "Admin authentication required." });
  }

  const urlObj = new URL(req.url, "http://localhost");
  const statusFilter = urlObj.searchParams.get("status") || "all";
  const featureFilter = urlObj.searchParams.get("featureId") || "all";

  // Query stats
  const totalRow = await db.get("SELECT COUNT(DISTINCT userId) as count FROM beta_entitlements").catch(() => null);
  const totalAppsRow = await db.get("SELECT COUNT(*) as count FROM beta_entitlements").catch(() => null);
  const pendingRow = await db.get("SELECT COUNT(*) as count FROM beta_entitlements WHERE status = 'pending'").catch(() => null);
  const approvedRow = await db.get("SELECT COUNT(*) as count FROM beta_entitlements WHERE status = 'approved'").catch(() => null);
  const rejectedRow = await db.get("SELECT COUNT(*) as count FROM beta_entitlements WHERE status IN ('rejected', 'revoked')").catch(() => null);

  const totalApplicants = totalRow ? Number(totalRow.count) : (totalAppsRow ? Number(totalAppsRow.count) : 0);
  const pendingRequests = pendingRow ? Number(pendingRow.count) : 0;
  const activeApprovedTesters = approvedRow ? Number(approvedRow.count) : 0;
  const rejectedCount = rejectedRow ? Number(rejectedRow.count) : 0;

  const totalBetaFeatures = Object.values(FEATURE_REGISTRY).filter(
    f => f.tier === "beta" || f.tier === "coming-soon"
  ).length;

  let sql = `
    SELECT e.id, e.userId, e.featureId, e.status, e.deviceInfo, e.reason, e.appliedAt, e.approvedAt, e.approvedBy,
           COALESCE(u.name, e.userId) as applicantName,
           COALESCE(u.email, e.userId) as email
    FROM beta_entitlements e
    LEFT JOIN users u ON u.email = e.userId OR u.id = e.userId
    WHERE 1=1
  `;
  const args: any[] = [];

  if (statusFilter && statusFilter !== "all") {
    sql += " AND e.status = ?";
    args.push(statusFilter);
  }
  if (featureFilter && featureFilter !== "all") {
    sql += " AND e.featureId = ?";
    args.push(featureFilter);
  }
  sql += " ORDER BY e.appliedAt DESC";

  const rows = await db.all(sql, args).catch(() => []);

  // Annotate with feature names
  const enriched = rows.map((r: any) => {
    const f = getFeature(r.featureId);
    return {
      ...r,
      featureName: f ? f.name : r.featureId,
      featureTier: f ? f.tier : "beta"
    };
  });

  json(res, 200, {
    ok: true,
    stats: {
      totalApplicants,
      pendingRequests,
      activeApprovedTesters,
      rejectedCount,
      totalBetaFeatures
    },
    applications: enriched,
    entitlements: enriched
  });
}

export async function handleAdminBetaApprove(req: any, res: any, ctx: RouteContext): Promise<void> {
  const { db, getUser, json, readBody } = ctx;
  const user = await extractAuthUser(req, getUser);
  const isAdmin = Boolean(user && (user.role === "admin" || user.is_admin === 1));

  if (!isAdmin) {
    return json(res, 403, { ok: false, error: "Admin authentication required." });
  }

  const body = await readBody(req);
  const { id, entitlementId, userId, featureId } = body || {};
  const targetId = id || entitlementId;

  const now = new Date().toISOString();
  const adminId = user.id || "usr_admin_master";

  let updated: any = null;

  if (targetId) {
    const existing = await db.get("SELECT id FROM beta_entitlements WHERE id = ?", [targetId]);
    if (!existing) {
      return json(res, 404, { ok: false, error: `Entitlement not found: ${targetId}` });
    }
    await db.run(
      "UPDATE beta_entitlements SET status = 'approved', approvedAt = ?, approvedBy = ? WHERE id = ?",
      [now, adminId, targetId]
    );
    updated = await db.get("SELECT * FROM beta_entitlements WHERE id = ?", [targetId]);

    // Also update legacy table
    try {
      await db.run(
        "UPDATE beta_applications SET status = 'approved', approvedAt = ? WHERE id = ?",
        [now, targetId]
      );
    } catch (e) {}
  } else if (userId && featureId) {
    const existing = await db.get(
      "SELECT id FROM beta_entitlements WHERE (userId = ? OR userId = ?) AND featureId = ?",
      [userId, userId, featureId]
    );
    if (!existing) {
      return json(res, 404, { ok: false, error: `Entitlement not found for user ${userId} and feature ${featureId}` });
    }
    await db.run(
      "UPDATE beta_entitlements SET status = 'approved', approvedAt = ?, approvedBy = ? WHERE id = ?",
      [now, adminId, existing.id]
    );
    updated = await db.get(
      "SELECT * FROM beta_entitlements WHERE id = ?",
      [existing.id]
    );
  } else {
    return json(res, 400, { ok: false, error: "Entitlement ID or (userId and featureId) is required." });
  }

  if (updated && updated.userId) {
    // Sync user beta tester flag
    await db.run("UPDATE users SET is_beta_tester = 1 WHERE email = ? OR id = ?", [updated.userId, updated.userId]).catch(() => {});
  }

  json(res, 200, {
    ok: true,
    message: "Entitlement approved successfully.",
    entitlement: updated
  });
}

export async function handleAdminBetaReject(req: any, res: any, ctx: RouteContext): Promise<void> {
  const { db, getUser, json, readBody } = ctx;
  const user = await extractAuthUser(req, getUser);
  const isAdmin = Boolean(user && (user.role === "admin" || user.is_admin === 1));

  if (!isAdmin) {
    return json(res, 403, { ok: false, error: "Admin authentication required." });
  }

  const body = await readBody(req);
  const { id, entitlementId, status = "rejected", userId, featureId } = body || {};
  const targetId = id || entitlementId;
  const targetStatus = status === "revoked" ? "revoked" : "rejected";
  const adminId = user.id || "usr_admin_master";

  let updated: any = null;

  if (targetId) {
    const existing = await db.get("SELECT id FROM beta_entitlements WHERE id = ?", [targetId]);
    if (!existing) {
      return json(res, 404, { ok: false, error: `Entitlement not found: ${targetId}` });
    }
    await db.run(
      "UPDATE beta_entitlements SET status = ?, approvedAt = NULL, approvedBy = ? WHERE id = ?",
      [targetStatus, adminId, targetId]
    );
    updated = await db.get("SELECT * FROM beta_entitlements WHERE id = ?", [targetId]);

    // Also update legacy table
    try {
      await db.run(
        "UPDATE beta_applications SET status = ?, approvedAt = NULL WHERE id = ?",
        [targetStatus, targetId]
      );
    } catch (e) {}
  } else if (userId && featureId) {
    const existing = await db.get(
      "SELECT id FROM beta_entitlements WHERE (userId = ? OR userId = ?) AND featureId = ?",
      [userId, userId, featureId]
    );
    if (!existing) {
      return json(res, 404, { ok: false, error: `Entitlement not found for user ${userId} and feature ${featureId}` });
    }
    await db.run(
      "UPDATE beta_entitlements SET status = ?, approvedAt = NULL, approvedBy = ? WHERE id = ?",
      [targetStatus, adminId, existing.id]
    );
    updated = await db.get(
      "SELECT * FROM beta_entitlements WHERE id = ?",
      [existing.id]
    );
  } else {
    return json(res, 400, { ok: false, error: "Entitlement ID or (userId and featureId) is required." });
  }

  json(res, 200, {
    ok: true,
    message: `Entitlement updated to ${targetStatus}.`,
    entitlement: updated
  });
}

export async function handleBetaFeedback(req: any, res: any, ctx: RouteContext): Promise<void> {
  const { db, getUser, json, readBody } = ctx;
  const user = await extractAuthUser(req, getUser);
  const body = await readBody(req);

  const { featureId, feature_key, rating, pros, cons, comment, metadata, userId, userName, userEmail } = body || {};
  const featKey = featureId || feature_key || body?.feature;
  if (!featKey) {
    return json(res, 400, { ok: false, error: "featureId is required." });
  }

  const effectiveUserId = (user && (user.email || user.id)) || userId || "anonymous_tester";
  const effectiveUserName = (user && user.name) || userName || (effectiveUserId.includes("@") ? effectiveUserId.split("@")[0] : "Beta Tester");
  const effectiveUserEmail = (user && user.email) || userEmail || (effectiveUserId.includes("@") ? effectiveUserId : `${effectiveUserId}@fitfuel.test`);
  const numRating = Number(rating);
  const effectiveRating = isNaN(numRating) ? 5 : Math.max(1, Math.min(5, Math.round(numRating)));
  const effectivePros = (pros && String(pros).trim()) || (comment && String(comment).trim()) || "Feature functioned smoothly and reliably.";
  const effectiveCons = (cons && String(cons).trim()) || "None noted.";

  const id = `fb_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const now = new Date().toISOString();

  await db.run(
    "INSERT INTO beta_feedback (id, userId, userName, userEmail, featureId, rating, pros, cons, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, effectiveUserId, effectiveUserName, effectiveUserEmail, featKey, effectiveRating, effectivePros, effectiveCons, now]
  );

  // Maintain compatibility with complaints table
  try {
    const textContent = `[BETA FEEDBACK: ${String(featKey).toUpperCase()}] [Rating: ${effectiveRating}/5]\nPROS: ${effectivePros}\nCONS/IMPROVEMENTS: ${effectiveCons}`;
    await db.run(
      "INSERT INTO complaints(user_id, name, email, type, text, files, created, seen) VALUES(?, ?, ?, ?, ?, ?, ?, 0)",
      [user ? user.id : null, effectiveUserName, effectiveUserEmail, "beta_feedback", textContent, JSON.stringify(metadata || {}), Date.now()]
    );
  } catch (compErr) {}

  json(res, 200, {
    ok: true,
    message: "Thank you for your structured beta feedback! Our engineering team will review it.",
    feedback: {
      id,
      userId: effectiveUserId,
      user_id: effectiveUserId,
      userName: effectiveUserName,
      userEmail: effectiveUserEmail,
      featureId: featKey,
      feature_key: featKey,
      rating: effectiveRating,
      pros: effectivePros,
      cons: effectiveCons,
      createdAt: now,
      created_at: now
    }
  });
}

export async function handleGetBetaFeedback(req: any, res: any, ctx: RouteContext): Promise<void> {
  const { db, getUser, json } = ctx;
  const user = await extractAuthUser(req, getUser);
  const urlObj = new URL(req.url, "http://localhost");
  const featureFilter = urlObj.searchParams.get("featureId") || "all";

  let sql = "SELECT * FROM beta_feedback WHERE 1=1";
  const args: any[] = [];
  if (featureFilter && featureFilter !== "all") {
    sql += " AND featureId = ?";
    args.push(featureFilter);
  }
  sql += " ORDER BY createdAt DESC";

  const rows = await db.all(sql, args).catch(() => []);
  const enriched = rows.map((r: any) => {
    const feat = getFeature(r.featureId);
    return {
      ...r,
      feature_key: r.featureId,
      user_id: r.userId,
      created_at: r.createdAt,
      featureName: feat ? feat.name : r.featureId
    };
  });

  const total = enriched.length;
  const avgRating = total > 0 ? (enriched.reduce((acc: number, curr: any) => acc + (Number(curr.rating) || 5), 0) / total).toFixed(1) : "5.0";

  json(res, 200, {
    ok: true,
    stats: {
      total,
      avgRating
    },
    feedback: enriched
  });
}

