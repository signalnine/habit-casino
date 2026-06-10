import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import db, { seedDefaultsForUser } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is required.');
  process.exit(1);
}

// --- Auth Routes ---
app.post('/api/auth/register', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Missing credentials' });

  try {
    const hash = bcrypt.hashSync(password, 10);
    const stmt = db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)');
    const info = stmt.run(username, hash);
    const userId = Number(info.lastInsertRowid);
    
    seedDefaultsForUser(userId);

    const token = jwt.sign({ id: userId, username }, JWT_SECRET);
    res.json({ token, username });
  } catch (err) {
    console.error("Registration Error: ", err);
    res.status(400).json({ error: 'Registration failed: ' + err.message });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  
  const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET);
  res.json({ token, username: user.username });
});

// --- Middleware ---
const authenticateToken = (req, res, next) => {
  // Exclude auth routes just in case (though we mounted them before)
  if (req.path.startsWith('/auth')) return next();
  
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) return res.sendStatus(401);

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
};

// Protect all following API routes
app.use('/api', authenticateToken);

const logActivity = db.prepare(
  'INSERT INTO activity_log (user_id, event_type, summary, coin_delta) VALUES (?, ?, ?, ?)'
);

// --- Stats ---
app.get('/api/stats', (req, res) => {
  const stats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(req.user.id);
  res.json(stats || { paperclips: 0, lifetime_paperclips: 0 });
});

// --- Habits ---
app.get('/api/habits', (req, res) => {
  res.json(db.prepare('SELECT * FROM habits WHERE user_id = ?').all(req.user.id));
});
app.post('/api/habits', (req, res) => {
  const { name, base_value = 5 } = req.body;
  if (!name) return res.status(400).json({ error: 'Missing name' });
  const info = db.prepare('INSERT INTO habits (user_id, name, base_value) VALUES (?, ?, ?)')
    .run(req.user.id, name, base_value);
  res.json({ id: info.lastInsertRowid, name, base_value });
});
app.put('/api/habits/:id', (req, res) => {
  const { name, base_value } = req.body;
  const existing = db.prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Habit not found' });
  db.prepare('UPDATE habits SET name = ?, base_value = ? WHERE id = ? AND user_id = ?')
    .run(name ?? existing.name, base_value ?? existing.base_value, req.params.id, req.user.id);
  res.json({ success: true });
});
app.delete('/api/habits/:id', (req, res) => {
  db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});
app.post('/api/habits/:id/complete', (req, res) => {
  const habit = db.prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!habit) return res.status(404).json({ error: 'Habit not found' });

  db.prepare('INSERT INTO spin_tokens (user_id, habit_id, habit_name, base_value) VALUES (?, ?, ?, ?)')
    .run(req.user.id, habit.id, habit.name, habit.base_value);
  logActivity.run(req.user.id, 'habit_complete', `Completed: ${habit.name} (base ${habit.base_value})`, 0);

  const tokens = db.prepare('SELECT * FROM spin_tokens WHERE user_id = ? ORDER BY created_at, id').all(req.user.id);
  res.json({ success: true, tokens });
});

// --- Spin tokens ---
app.get('/api/spin_tokens', (req, res) => {
  res.json(db.prepare('SELECT * FROM spin_tokens WHERE user_id = ? ORDER BY created_at, id').all(req.user.id));
});

// --- Jars ---
app.get('/api/jars', (req, res) => {
  res.json(db.prepare('SELECT * FROM jars WHERE user_id = ?').all(req.user.id));
});
app.post('/api/jars', (req, res) => {
  const { label, target, color } = req.body;
  const info = db.prepare('INSERT INTO jars (user_id, label, target, color) VALUES (?, ?, ?, ?)').run(req.user.id, label, target, color);
  res.json({ id: info.lastInsertRowid, label, target, color });
});
app.delete('/api/jars/:id', (req, res) => {
  db.prepare('DELETE FROM jars WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

app.post('/api/jars/:id/redeem', (req, res) => {
  const jar = db.prepare('SELECT * FROM jars WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!jar) return res.status(404).json({ error: 'Jar not found' });

  const stats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(req.user.id);
  if (!stats || stats.paperclips < jar.target) {
    return res.status(400).json({ error: 'Not enough coins' });
  }

  db.prepare('UPDATE user_stats SET paperclips = paperclips - ? WHERE user_id = ?')
    .run(jar.target, req.user.id);
  logActivity.run(req.user.id, 'redeem', `Redeemed: ${jar.label}`, -jar.target);
  const updatedStats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(req.user.id);
  res.json({ success: true, jar: { id: jar.id, label: jar.label, target: jar.target }, stats: updatedStats });
});

// --- Tiers (read + multiplier edit only; structure is fixed) ---
app.get('/api/tiers', (req, res) => {
  res.json(db.prepare('SELECT * FROM tiers WHERE user_id = ?').all(req.user.id));
});
app.put('/api/tiers/:id', (req, res) => {
  const { coin_multiplier } = req.body;
  db.prepare('UPDATE tiers SET coin_multiplier = ? WHERE id = ? AND user_id = ?')
    .run(coin_multiplier, req.params.id, req.user.id);
  res.json({ success: true });
});

// --- Categories ---
app.get('/api/categories', (req, res) => {
  res.json(db.prepare('SELECT * FROM categories WHERE user_id = ? ORDER BY id').all(req.user.id));
});
app.post('/api/categories', (req, res) => {
  const { name, t1_label, t2_label, t3_label } = req.body;
  if (!name || !t1_label || !t2_label || !t3_label) {
    return res.status(400).json({ error: 'Missing fields' });
  }
  const info = db.prepare('INSERT INTO categories (user_id, name, t1_label, t2_label, t3_label) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, name, t1_label, t2_label, t3_label);
  res.json({ id: info.lastInsertRowid, name, t1_label, t2_label, t3_label });
});
app.put('/api/categories/:id', (req, res) => {
  const { name, t1_label, t2_label, t3_label } = req.body;
  db.prepare('UPDATE categories SET name = ?, t1_label = ?, t2_label = ?, t3_label = ? WHERE id = ? AND user_id = ?')
    .run(name, t1_label, t2_label, t3_label, req.params.id, req.user.id);
  res.json({ success: true });
});
app.delete('/api/categories/:id', (req, res) => {
  db.prepare('DELETE FROM categories WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

// --- Spin play (atomic: consume token + award) ---
app.post('/api/spins/play', (req, res) => {
  const { token_id, tier_id, category_id, multiplier = 1 } = req.body;

  const tier = db.prepare('SELECT * FROM tiers WHERE id = ? AND user_id = ?').get(tier_id, req.user.id);
  if (!tier) return res.status(404).json({ error: 'Tier not found' });

  const category = category_id
    ? db.prepare('SELECT * FROM categories WHERE id = ? AND user_id = ?').get(category_id, req.user.id)
    : null;

  const sliceLabel = (() => {
    if (tier.tier_level === 0) return 'Bonus';
    if (tier.tier_level === 4) return category ? `Jackpot (${category.t3_label} × 2)` : 'Jackpot';
    if (!category) return tier.label;
    if (tier.tier_level === 1) return category.t1_label;
    if (tier.tier_level === 2) return category.t2_label;
    if (tier.tier_level === 3) return category.t3_label;
    return tier.label;
  })();

  const tx = db.transaction(() => {
    const token = db.prepare('SELECT * FROM spin_tokens WHERE id = ? AND user_id = ?').get(token_id, req.user.id);
    if (!token) throw new Error('Token not found');

    let effectiveMultiplier;
    if (tier.tier_level === 4) {
      const t3 = db.prepare('SELECT coin_multiplier FROM tiers WHERE user_id = ? AND tier_level = 3').get(req.user.id);
      effectiveMultiplier = (t3?.coin_multiplier ?? 0) * 2;
    } else if (tier.tier_level === 0) {
      effectiveMultiplier = 0;
    } else {
      effectiveMultiplier = tier.coin_multiplier ?? 0;
    }
    const payout = Math.round(token.base_value * effectiveMultiplier * multiplier);

    db.prepare('DELETE FROM spin_tokens WHERE id = ?').run(token_id);
    if (payout > 0) {
      db.prepare('UPDATE user_stats SET paperclips = paperclips + ?, lifetime_paperclips = lifetime_paperclips + ? WHERE user_id = ?')
        .run(payout, payout, req.user.id);
    }

    const multSuffix = multiplier !== 1 ? ` × ${multiplier.toFixed(2)} carry` : '';
    const summary = `Spin: ${token.habit_name} (base ${token.base_value}) → ${sliceLabel}${multSuffix}`;
    logActivity.run(req.user.id, 'spin', summary, payout);

    return { payout, token };
  });

  let result;
  try {
    result = tx();
  } catch (e) {
    return res.status(404).json({ error: e.message });
  }

  const updatedStats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(req.user.id);
  const tokens = db.prepare('SELECT * FROM spin_tokens WHERE user_id = ? ORDER BY created_at, id').all(req.user.id);
  res.json({
    success: true,
    awarded: result.payout,
    tier_level: tier.tier_level,
    consumed_token: result.token,
    stats: updatedStats,
    tokens,
  });
});

// --- Activity log ---
app.get('/api/activity', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 500);
  const rows = db.prepare(
    'SELECT * FROM activity_log WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?'
  ).all(req.user.id, limit);
  res.json(rows);
});

const distDir = path.resolve(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/api\/).*/, (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => {
  console.log(`API Server running on ${HOST}:${PORT}`);
});
