import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dbDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'server');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.resolve(dbDir, 'data_v3.db');
const db = new Database(dbPath, { verbose: console.log });

// Initialize Tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_stats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    paperclips INTEGER DEFAULT 0,
    lifetime_paperclips INTEGER DEFAULT 0,
    pending_multiplier REAL NOT NULL DEFAULT 1,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    base_value INTEGER NOT NULL DEFAULT 5,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS spin_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    habit_id INTEGER,
    habit_name TEXT NOT NULL,
    base_value INTEGER NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(habit_id) REFERENCES habits(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS jars (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    label TEXT NOT NULL,
    target INTEGER NOT NULL,
    color TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS tiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    label TEXT NOT NULL,
    color TEXT NOT NULL,
    probability REAL NOT NULL,
    tier_level INTEGER NOT NULL,
    coin_multiplier REAL NOT NULL DEFAULT 0,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    t1_label TEXT NOT NULL,
    t2_label TEXT NOT NULL,
    t3_label TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS activity_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    summary TEXT NOT NULL,
    coin_delta INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_activity_user_time ON activity_log(user_id, created_at DESC);
`);

const tierCols = db.prepare("PRAGMA table_info(tiers)").all().map(c => c.name);
if (!tierCols.includes('coin_payout') && !tierCols.includes('coin_multiplier')) {
  db.prepare("ALTER TABLE tiers ADD COLUMN coin_multiplier REAL NOT NULL DEFAULT 0").run();
  db.prepare("UPDATE tiers SET coin_multiplier = 0.75 WHERE tier_level = 1").run();
  db.prepare("UPDATE tiers SET coin_multiplier = 1.0 WHERE tier_level = 2").run();
  db.prepare("UPDATE tiers SET coin_multiplier = 1.5 WHERE tier_level = 3").run();
}
if (tierCols.includes('coin_payout') && !tierCols.includes('coin_multiplier')) {
  db.prepare("ALTER TABLE tiers ADD COLUMN coin_multiplier REAL NOT NULL DEFAULT 0").run();
  db.prepare("UPDATE tiers SET coin_multiplier = coin_payout / 5.0 WHERE tier_level IN (1,2,3)").run();
  db.prepare("ALTER TABLE tiers DROP COLUMN coin_payout").run();
}

if (db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='inventory'").get()) {
  db.prepare("DROP TABLE inventory").run();
}

const habitCols = db.prepare("PRAGMA table_info(habits)").all().map(c => c.name);
if (habitCols.includes('reward')) {
  db.prepare("ALTER TABLE habits DROP COLUMN reward").run();
}
if (!habitCols.includes('base_value')) {
  db.prepare("ALTER TABLE habits ADD COLUMN base_value INTEGER NOT NULL DEFAULT 5").run();
}

const userStatsCols = db.prepare("PRAGMA table_info(user_stats)").all().map(c => c.name);
if (userStatsCols.includes('spin_tokens')) {
  db.prepare("ALTER TABLE user_stats DROP COLUMN spin_tokens").run();
}
if (!userStatsCols.includes('pending_multiplier')) {
  db.prepare("ALTER TABLE user_stats ADD COLUMN pending_multiplier REAL NOT NULL DEFAULT 1").run();
}

const usersWithoutCategory = db.prepare(`
  SELECT u.id FROM users u
  LEFT JOIN categories c ON c.user_id = u.id
  WHERE c.id IS NULL
`).all();
const seedCategoryStmt = db.prepare(
  'INSERT INTO categories (user_id, name, t1_label, t2_label, t3_label) VALUES (?, ?, ?, ?, ?)'
);
for (const u of usersWithoutCategory) {
  seedCategoryStmt.run(u.id, 'Treats', 'Gum', 'Candy', 'Chocolate Pudding');
}

export const seedDefaultsForUser = (userId) => {
  db.prepare('INSERT INTO user_stats (user_id, paperclips, lifetime_paperclips) VALUES (?, 0, 0)').run(userId);
  
  const insertHabit = db.prepare('INSERT INTO habits (user_id, name, base_value) VALUES (?, ?, ?)');
  insertHabit.run(userId, '15 Burpees', 10);
  insertHabit.run(userId, 'Read 10 Pages', 5);
  insertHabit.run(userId, 'Drink Water', 1);

  const insertJar = db.prepare('INSERT INTO jars (user_id, label, target, color) VALUES (?, ?, ?, ?)');
  insertJar.run(userId, 'PlayStation', 3000, '#3b82f6');
  insertJar.run(userId, 'Disney Vacation', 6600, '#ec4899');
  insertJar.run(userId, 'Europe Trip', 10000, '#f59e0b');

  const insertTier = db.prepare('INSERT INTO tiers (user_id, label, color, probability, tier_level, coin_multiplier) VALUES (?, ?, ?, ?, ?, ?)');
  insertTier.run(userId, 'Tier 1', '#3b82f6', 0.4, 1, 0.75);
  insertTier.run(userId, 'Tier 2', '#ec4899', 0.3, 2, 1.0);
  insertTier.run(userId, 'Tier 3', '#10b981', 0.2, 3, 1.5);
  insertTier.run(userId, 'Bonus', '#f59e0b', 0.08, 0, 0);
  insertTier.run(userId, 'Jackpot', '#fbbf24', 0.02, 4, 0);

  db.prepare('INSERT INTO categories (user_id, name, t1_label, t2_label, t3_label) VALUES (?, ?, ?, ?, ?)')
    .run(userId, 'Treats', 'Gum', 'Candy', 'Chocolate Pudding');
};

export default db;
