import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dbDir = path.resolve(process.cwd(), 'server');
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
    spin_tokens INTEGER DEFAULT 0,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    color TEXT NOT NULL,
    quantity INTEGER DEFAULT 0,
    FOREIGN KEY(user_id) REFERENCES users(id),
    UNIQUE(user_id, color)
  );

  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    reward INTEGER DEFAULT 1,
    FOREIGN KEY(user_id) REFERENCES users(id)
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
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

export const seedDefaultsForUser = (userId) => {
  db.prepare('INSERT INTO user_stats (user_id, paperclips, lifetime_paperclips) VALUES (?, 0, 0)').run(userId);
  
  const insertHabit = db.prepare('INSERT INTO habits (user_id, name, reward) VALUES (?, ?, ?)');
  insertHabit.run(userId, '15 Burpees', 1);
  insertHabit.run(userId, 'Read 10 Pages', 2);
  insertHabit.run(userId, 'Drink Water', 1);

  const insertJar = db.prepare('INSERT INTO jars (user_id, label, target, color) VALUES (?, ?, ?, ?)');
  insertJar.run(userId, 'PlayStation', 3000, '#3b82f6');
  insertJar.run(userId, 'Disney Vacation', 6600, '#ec4899');
  insertJar.run(userId, 'Europe Trip', 10000, '#f59e0b');

  const insertTier = db.prepare('INSERT INTO tiers (user_id, label, color, probability, tier_level) VALUES (?, ?, ?, ?, ?)');
  insertTier.run(userId, 'Tier 1', '#3b82f6', 0.4, 1);
  insertTier.run(userId, 'Tier 2', '#ec4899', 0.3, 2);
  insertTier.run(userId, 'Tier 3', '#10b981', 0.2, 3);
  insertTier.run(userId, 'Bonus', '#f59e0b', 0.08, 0);
  insertTier.run(userId, 'Jackpot', '#fbbf24', 0.02, 4);
};

export default db;
