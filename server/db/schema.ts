/**
 * FitFuel Database Schema Definition
 * Implements strict tables for Users and Beta Entitlements
 */

export type UserRole = "user" | "admin";

export type EntitlementStatus = "pending" | "approved" | "rejected" | "revoked";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  created_at?: string;
  is_admin?: number;
  is_beta_tester?: number;
}

export interface BetaEntitlement {
  id: string;
  userId: string;
  featureId: string;
  status: EntitlementStatus;
  deviceInfo: string;
  reason?: string | null;
  appliedAt: string;
  approvedAt: string | null;
  approvedBy: string | null;
}

export const DDL_USERS_TABLE = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  is_admin INTEGER DEFAULT 0,
  is_beta_tester INTEGER DEFAULT 0
);
`;

export const DDL_BETA_ENTITLEMENTS_TABLE = `
CREATE TABLE IF NOT EXISTS beta_entitlements (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL,
  featureId TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  deviceInfo TEXT NOT NULL,
  reason TEXT,
  appliedAt TEXT NOT NULL,
  approvedAt TEXT,
  approvedBy TEXT,
  FOREIGN KEY (userId) REFERENCES users(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_beta_entitlements_user_feat ON beta_entitlements(userId, featureId);
CREATE INDEX IF NOT EXISTS idx_beta_entitlements_status ON beta_entitlements(status);
`;

export async function initDatabaseSchema(db: any): Promise<void> {
  try {
    // 1. Ensure users table exists with role column
    try {
      await db.exec(DDL_USERS_TABLE);
    } catch (e) {
      // Table may already exist; check/add role column
      try {
        await db.run("ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'user'");
      } catch (colErr) {
        // column already exists
      }
    }

    // 2. Ensure beta_entitlements table exists
    await db.exec(DDL_BETA_ENTITLEMENTS_TABLE);

    // 3. Seed demo users and default entitlements if empty
    try {
      const existingUser = await db.get("SELECT id FROM users WHERE email = ?", ["admin@fitfuel.app"]);
      if (!existingUser) {
        await db.run(
          "INSERT OR IGNORE INTO users (id, name, email, role, is_admin, is_beta_tester) VALUES (?, ?, ?, ?, ?, ?)",
          ["usr_admin_master", "FitFuel Admin", "admin@fitfuel.app", "admin", 1, 1]
        );
      }
      const existingAthlete = await db.get("SELECT id FROM users WHERE email = ?", ["sarah.m@fitfuel.test"]);
      if (!existingAthlete) {
        await db.run(
          "INSERT OR IGNORE INTO users (id, name, email, role, is_admin, is_beta_tester) VALUES (?, ?, ?, ?, ?, ?)",
          ["usr_sarah_m", "Sarah Miller", "sarah.m@fitfuel.test", "user", 0, 0]
        );
      }
      const existingTester = await db.get("SELECT id FROM users WHERE email = ?", ["marcus.chen@fitfuel.test"]);
      if (!existingTester) {
        await db.run(
          "INSERT OR IGNORE INTO users (id, name, email, role, is_admin, is_beta_tester) VALUES (?, ?, ?, ?, ?, ?)",
          ["usr_marcus_c", "Marcus Chen", "marcus.chen@fitfuel.test", "user", 0, 1]
        );
      }

      // Check if beta_entitlements has seed data
      const countRes = await db.get("SELECT COUNT(*) as count FROM beta_entitlements");
      if (!countRes || Number(countRes.count) === 0) {
        const nowIso = new Date().toISOString();
        const pastIso = new Date(Date.now() - 86400000 * 2).toISOString();
        await db.run(
          "INSERT OR IGNORE INTO beta_entitlements (id, userId, featureId, status, deviceInfo, reason, appliedAt, approvedAt, approvedBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          ["ent_seed_1", "sarah.m@fitfuel.test", "formCorrectionAi", "pending", "iPhone 15 Pro (iOS 17.5)", "Recovering from knee surgery and need live visual squat depth feedback.", pastIso, null, null]
        );
        await db.run(
          "INSERT OR IGNORE INTO beta_entitlements (id, userId, featureId, status, deviceInfo, reason, appliedAt, approvedAt, approvedBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          ["ent_seed_2", "marcus.chen@fitfuel.test", "wearableSync", "approved", "Apple Watch Ultra 2 (watchOS 10)", "Testing gym cardio equipment BLE telemetry streaming.", pastIso, nowIso, "usr_admin_master"]
        );
        await db.run(
          "INSERT OR IGNORE INTO beta_entitlements (id, userId, featureId, status, deviceInfo, reason, appliedAt, approvedAt, approvedBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          ["ent_seed_3", "elena.r@fitfuel.test", "voiceRecipeStudio", "pending", "Google Pixel 8 Pro (Android 14)", "Need hands-free voice dictation for macro recipe tracking in the kitchen.", pastIso, null, null]
        );
      }
    } catch (seedErr: any) {
      console.warn("[initDatabaseSchema] Seed error:", seedErr?.message);
    }
  } catch (err: any) {
    console.warn("[initDatabaseSchema] DDL error:", err?.message);
  }
}
