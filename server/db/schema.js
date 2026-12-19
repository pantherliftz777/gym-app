/**
 * FitFuel Database Schema Definition (CommonJS)
 */

const DDL_USERS_TABLE = `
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

const DDL_BETA_ENTITLEMENTS_TABLE = `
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

const DDL_BETA_FEEDBACK_TABLE = `
CREATE TABLE IF NOT EXISTS beta_feedback (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL,
  userName TEXT,
  userEmail TEXT,
  featureId TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 5,
  pros TEXT NOT NULL,
  cons TEXT NOT NULL,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_beta_feedback_feat ON beta_feedback(featureId);
CREATE INDEX IF NOT EXISTS idx_beta_feedback_created ON beta_feedback(createdAt);
`;

async function initDatabaseSchema(db) {
  try {
    // 1. Ensure users table exists with role column
    try {
      await db.exec(DDL_USERS_TABLE);
    } catch (e) {
      try {
        await db.run("ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'user'");
      } catch (colErr) {}
    }

    // 1b. Column reconciliation: scripts/init_turso.js and this file define
    // `users` differently (INTEGER id + pass_hash/salt/contact vs TEXT id +
    // role). Add every column the auth code expects, whichever DDL ran
    // first. Each ALTER is independently caught ("duplicate column" = ok).
    for (const [table, col, ddl] of [
      ['users', 'role', "role TEXT DEFAULT 'user'"],
      ['users', 'is_beta_tester', "is_beta_tester INTEGER DEFAULT 0"],
      ['users', 'is_admin', "is_admin INTEGER DEFAULT 0"],
      ['users', 'contact', "contact TEXT DEFAULT ''"],
      ['users', 'pass_hash', "pass_hash TEXT"],
      ['users', 'salt', "salt TEXT"],
      ['users', 'last_login', "last_login INTEGER"],
      ['complaints', 'email', "email TEXT DEFAULT ''"],
      ['complaints', 'status', "status TEXT DEFAULT 'pending'"],
      ['complaints', 'admin_notes', "admin_notes TEXT DEFAULT ''"],
    ]) {
      try {
        await db.run(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
      } catch (colErr) { /* already exists / table not created yet */ }
    }

    // 2. Ensure beta_entitlements table exists
    await db.exec(DDL_BETA_ENTITLEMENTS_TABLE);

    // 3. Ensure beta_feedback table exists
    await db.exec(DDL_BETA_FEEDBACK_TABLE);

    // 4. Seed demo users and default entitlements if empty (dev/localhost only —
    // demo personas must never be seeded into a production database)
    try {
      if (process.env.NODE_ENV === 'production') {
        // skip demo seeds in production
      } else {
      const existingUser = await db.get("SELECT id FROM users WHERE email = ?", ["admin@fitfuel.app"]);
      const seedUserRow = async (textId, name, email, role, isAdmin, isBetaTester) => {
        const cols = await db.all("PRAGMA table_info(users)").catch(() => []);
        const idCol = cols.find((c) => c.name === "id");
        const isIntPk = idCol && String(idCol.type || "").toUpperCase().includes("INT");
        if (isIntPk) {
          await db.run(
            "INSERT OR IGNORE INTO users (name, email, pass_hash, salt, created_at, role, is_admin, is_beta_tester) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [name, email, "demo_disabled_hash", "demo_salt", Date.now(), role, isAdmin, isBetaTester]
          );
        } else {
          await db.run(
            "INSERT OR IGNORE INTO users (id, name, email, role, is_admin, is_beta_tester) VALUES (?, ?, ?, ?, ?, ?)",
            [textId, name, email, role, isAdmin, isBetaTester]
          );
        }
      };
      if (!existingUser) {
        await seedUserRow("usr_admin_master", "FitFuel Admin", "admin@fitfuel.app", "admin", 1, 1);
      }
      const existingAthlete = await db.get("SELECT id FROM users WHERE email = ?", ["sarah.m@fitfuel.test"]);
      if (!existingAthlete) {
        await seedUserRow("usr_sarah_m", "Sarah Miller", "sarah.m@fitfuel.test", "user", 0, 0);
      }
      const existingTester = await db.get("SELECT id FROM users WHERE email = ?", ["marcus.chen@fitfuel.test"]);
      if (!existingTester) {
        await seedUserRow("usr_marcus_c", "Marcus Chen", "marcus.chen@fitfuel.test", "user", 0, 1);
      }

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

      // Seed beta_feedback if empty
      const fbCountRes = await db.get("SELECT COUNT(*) as count FROM beta_feedback");
      if (!fbCountRes || Number(fbCountRes.count) === 0) {
        const seed1 = [
          "fb_seed_1",
          "marcus.chen@fitfuel.test",
          "Marcus Chen",
          "marcus.chen@fitfuel.test",
          "formCorrectionAi",
          5,
          "Real-time barbell squat depth angle and spine alignment tracker was lightning fast with zero lag. Clear parallel depth visual badge.",
          "Would love an auditory beep prompt when passing 90 degrees parallel so I don't have to look at the screen while lifting heavy.",
          new Date(Date.now() - 86400000).toISOString()
        ];
        const seed2 = [
          "fb_seed_2",
          "marcus.chen@fitfuel.test",
          "Marcus Chen",
          "marcus.chen@fitfuel.test",
          "wearableSync",
          5,
          "Instant BLE connection with Apple Watch Ultra 2. The PPG ECG pulse waveform visualizer on screen rendered smoothly without battery drain.",
          "Add quick-switch reconnect if moving between cardio treadmill and free weights.",
          new Date(Date.now() - 43200000).toISOString()
        ];
        const seed3 = [
          "fb_seed_3",
          "elena.r@fitfuel.test",
          "Elena Rostova",
          "elena.r@fitfuel.test",
          "voiceRecipeStudio",
          4,
          "Hands-free voice dictation extracted ingredients and calculated protein accurately while my hands were covered in food prep. PDF export looks great.",
          "Occasional background kitchen blender noise can insert duplicate words.",
          new Date(Date.now() - 21600000).toISOString()
        ];
        await db.run("INSERT OR IGNORE INTO beta_feedback (id, userId, userName, userEmail, featureId, rating, pros, cons, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", seed1);
        await db.run("INSERT OR IGNORE INTO beta_feedback (id, userId, userName, userEmail, featureId, rating, pros, cons, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", seed2);
        await db.run("INSERT OR IGNORE INTO beta_feedback (id, userId, userName, userEmail, featureId, rating, pros, cons, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", seed3);
      }
      }
    } catch (seedErr) {
      console.warn("[initDatabaseSchema] Seed error:", seedErr.message);
    }
  } catch (err) {
    console.warn("[initDatabaseSchema] DDL error:", err.message);
  }
}

module.exports = {
  DDL_USERS_TABLE,
  DDL_BETA_ENTITLEMENTS_TABLE,
  DDL_BETA_FEEDBACK_TABLE,
  initDatabaseSchema
};
