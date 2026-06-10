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
// Insert the user row and seed their defaults atomically: if seeding throws,
// the user row rolls back instead of being left orphaned without user_stats.
const registerUser = db.transaction((username, hash) => {
  const info = db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(username, hash);
  const userId = Number(info.lastInsertRowid);
  seedDefaultsForUser(userId);
  return userId;
});

app.post('/api/auth/register', (req, res) => {
  const username = (req.body.username || '').trim();
  const password = req.body.password || '';
  if (!username || !password) return res.status(400).json({ error: 'Missing credentials' });
  if (username.length < 3) return res.status(400).json({ error: 'Username must be at least 3 characters' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

  try {
    const hash = bcrypt.hashSync(password, 10);
    const userId = registerUser(username, hash);
    const token = jwt.sign({ id: userId, username }, JWT_SECRET);
    res.json({ token, username });
  } catch (err) {
    if (err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'Username already taken' });
    }
    console.error("Registration Error: ", err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const username = (req.body.username || '').trim();
  const password = req.body.password || '';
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
  res.json(stats || { paperclips: 0, lifetime_paperclips: 0, pending_multiplier: 1 });
});

// --- Habits ---
app.get('/api/habits', (req, res) => {
  res.json(db.prepare('SELECT * FROM habits WHERE user_id = ?').all(req.user.id));
});
app.post('/api/habits', (req, res) => {
  const name = (req.body.name || '').trim();
  const base_value = Number.parseInt(req.body.base_value ?? 5, 10);
  if (!name) return res.status(400).json({ error: 'Habit name is required' });
  if (!Number.isFinite(base_value) || base_value < 1 || base_value > 1000) {
    return res.status(400).json({ error: 'Base value must be between 1 and 1000' });
  }
  const info = db.prepare('INSERT INTO habits (user_id, name, base_value) VALUES (?, ?, ?)')
    .run(req.user.id, name, base_value);
  res.json({ id: info.lastInsertRowid, name, base_value });
});
app.put('/api/habits/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Habit not found' });

  const name = req.body.name === undefined ? existing.name : (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Habit name is required' });
  let base_value = existing.base_value;
  if (req.body.base_value !== undefined) {
    base_value = Number.parseInt(req.body.base_value, 10);
    if (!Number.isFinite(base_value) || base_value < 1 || base_value > 1000) {
      return res.status(400).json({ error: 'Base value must be between 1 and 1000' });
    }
  }
  db.prepare('UPDATE habits SET name = ?, base_value = ? WHERE id = ? AND user_id = ?')
    .run(name, base_value, req.params.id, req.user.id);
  res.json({ success: true, id: Number(req.params.id), name, base_value });
});
app.delete('/api/habits/:id', (req, res) => {
  db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});
const completeHabitTxn = db.transaction((userId, habit) => {
  db.prepare('INSERT INTO spin_tokens (user_id, habit_id, habit_name, base_value) VALUES (?, ?, ?, ?)')
    .run(userId, habit.id, habit.name, habit.base_value);
  logActivity.run(userId, 'habit_complete', `Completed: ${habit.name} (base ${habit.base_value})`, 0);
});

app.post('/api/habits/:id/complete', (req, res) => {
  const habit = db.prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!habit) return res.status(404).json({ error: 'Habit not found' });

  completeHabitTxn(req.user.id, habit);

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
  const label = (req.body.label || '').trim();
  const target = Number.parseInt(req.body.target, 10);
  const color = (req.body.color || '').trim();
  if (!label) return res.status(400).json({ error: 'Jar label is required' });
  if (!Number.isFinite(target) || target < 1) return res.status(400).json({ error: 'Target must be a positive integer' });
  if (!color) return res.status(400).json({ error: 'Color is required' });
  const info = db.prepare('INSERT INTO jars (user_id, label, target, color) VALUES (?, ?, ?, ?)').run(req.user.id, label, target, color);
  res.json({ id: info.lastInsertRowid, label, target, color });
});
app.delete('/api/jars/:id', (req, res) => {
  db.prepare('DELETE FROM jars WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

// Read balance and deduct inside one transaction so two concurrent redeems
// can't both pass the balance check and overdraw the coin total.
const redeemJarTxn = db.transaction((userId, jar) => {
  const stats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(userId);
  if (!stats || stats.paperclips < jar.target) {
    return { ok: false };
  }
  db.prepare('UPDATE user_stats SET paperclips = paperclips - ? WHERE user_id = ?')
    .run(jar.target, userId);
  logActivity.run(userId, 'redeem', `Redeemed: ${jar.label}`, -jar.target);
  const updatedStats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(userId);
  return { ok: true, updatedStats };
});

app.post('/api/jars/:id/redeem', (req, res) => {
  const jar = db.prepare('SELECT * FROM jars WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!jar) return res.status(404).json({ error: 'Jar not found' });

  const result = redeemJarTxn(req.user.id, jar);
  if (!result.ok) return res.status(400).json({ error: 'Not enough coins' });

  res.json({ success: true, jar: { id: jar.id, label: jar.label, target: jar.target }, stats: result.updatedStats });
});

// --- Tiers (read + multiplier edit only; structure is fixed) ---
app.get('/api/tiers', (req, res) => {
  res.json(db.prepare('SELECT * FROM tiers WHERE user_id = ?').all(req.user.id));
});
app.put('/api/tiers/:id', (req, res) => {
  const coin_multiplier = Number(req.body.coin_multiplier);
  if (!Number.isFinite(coin_multiplier) || coin_multiplier < 0 || coin_multiplier > 100) {
    return res.status(400).json({ error: 'Coin multiplier must be between 0 and 100' });
  }
  const info = db.prepare('UPDATE tiers SET coin_multiplier = ? WHERE id = ? AND user_id = ?')
    .run(coin_multiplier, req.params.id, req.user.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Tier not found' });
  res.json({ success: true });
});

// --- Categories ---
app.get('/api/categories', (req, res) => {
  res.json(db.prepare('SELECT * FROM categories WHERE user_id = ? ORDER BY id').all(req.user.id));
});
const cleanCategory = (body) => ({
  name: (body.name || '').trim(),
  t1_label: (body.t1_label || '').trim(),
  t2_label: (body.t2_label || '').trim(),
  t3_label: (body.t3_label || '').trim(),
});

app.post('/api/categories', (req, res) => {
  const c = cleanCategory(req.body);
  if (!c.name || !c.t1_label || !c.t2_label || !c.t3_label) {
    return res.status(400).json({ error: 'All category fields are required' });
  }
  const info = db.prepare('INSERT INTO categories (user_id, name, t1_label, t2_label, t3_label) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, c.name, c.t1_label, c.t2_label, c.t3_label);
  res.json({ id: info.lastInsertRowid, ...c });
});
app.put('/api/categories/:id', (req, res) => {
  const c = cleanCategory(req.body);
  if (!c.name || !c.t1_label || !c.t2_label || !c.t3_label) {
    return res.status(400).json({ error: 'All category fields are required' });
  }
  const info = db.prepare('UPDATE categories SET name = ?, t1_label = ?, t2_label = ?, t3_label = ? WHERE id = ? AND user_id = ?')
    .run(c.name, c.t1_label, c.t2_label, c.t3_label, req.params.id, req.user.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Category not found' });
  res.json({ success: true });
});
app.delete('/api/categories/:id', (req, res) => {
  db.prepare('DELETE FROM categories WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

const sliceLabelFor = (tier, category) => {
  if (tier.tier_level === 0) return 'Bonus';
  if (tier.tier_level === 4) return category ? `Jackpot (${category.t3_label} × 2)` : 'Jackpot';
  if (!category) return tier.label;
  if (tier.tier_level === 1) return category.t1_label;
  if (tier.tier_level === 2) return category.t2_label;
  if (tier.tier_level === 3) return category.t3_label;
  return tier.label;
};

// Roll a landing tier from the user's tiers, weighted by normalized probability.
const rollTier = (tiers) => {
  const total = tiers.reduce((s, t) => s + (t.probability ?? 0), 0) || 1;
  const rand = Math.random() * total;
  let cumulative = 0;
  for (const tier of tiers) {
    cumulative += tier.probability ?? 0;
    if (rand <= cumulative) return tier;
  }
  return tiers[tiers.length - 1];
};

// --- Spin play (server rolls the slice; consume token + award atomically) ---
// The client no longer decides which slice wins or what carry multiplier
// applies — both are determined server-side and cannot be forged.
app.post('/api/spins/play', (req, res) => {
  const { token_id, category_id } = req.body;
  if (token_id === undefined || token_id === null) {
    return res.status(400).json({ error: 'token_id is required' });
  }

  const category = category_id
    ? db.prepare('SELECT * FROM categories WHERE id = ? AND user_id = ?').get(category_id, req.user.id)
    : null;
  if (category_id && !category) return res.status(404).json({ error: 'Category not found' });

  const tiers = db.prepare('SELECT * FROM tiers WHERE user_id = ? ORDER BY id').all(req.user.id);
  if (tiers.length === 0) return res.status(400).json({ error: 'No wheel slices configured' });

  const tx = db.transaction(() => {
    const token = db.prepare('SELECT * FROM spin_tokens WHERE id = ? AND user_id = ?').get(token_id, req.user.id);
    if (!token) return { error: 'Token not found' };

    const stats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(req.user.id);
    const carry = stats?.pending_multiplier ?? 1;

    const landing = rollTier(tiers);

    let effectiveMultiplier;
    if (landing.tier_level === 4) {
      const t3 = tiers.find(t => t.tier_level === 3);
      effectiveMultiplier = (t3?.coin_multiplier ?? 0) * 2;
    } else if (landing.tier_level === 0) {
      effectiveMultiplier = 0;
    } else {
      effectiveMultiplier = landing.coin_multiplier ?? 0;
    }
    const payout = Math.round(token.base_value * effectiveMultiplier * carry);

    db.prepare('DELETE FROM spin_tokens WHERE id = ?').run(token_id);
    if (payout > 0) {
      db.prepare('UPDATE user_stats SET paperclips = paperclips + ?, lifetime_paperclips = lifetime_paperclips + ? WHERE user_id = ?')
        .run(payout, payout, req.user.id);
    }

    // Bonus carries forward to the next spin; anything else resets it.
    const nextMultiplier = landing.tier_level === 0 ? carry * 1.3 : 1;
    db.prepare('UPDATE user_stats SET pending_multiplier = ? WHERE user_id = ?')
      .run(nextMultiplier, req.user.id);

    const multSuffix = carry !== 1 ? ` × ${carry.toFixed(2)} carry` : '';
    const summary = `Spin: ${token.habit_name} (base ${token.base_value}) → ${sliceLabelFor(landing, category)}${multSuffix}`;
    logActivity.run(req.user.id, 'spin', summary, payout);

    return { payout, token, landing, carry, nextMultiplier };
  });

  const result = tx();
  if (result.error) return res.status(404).json({ error: result.error });

  const updatedStats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(req.user.id);
  const tokens = db.prepare('SELECT * FROM spin_tokens WHERE user_id = ? ORDER BY created_at, id').all(req.user.id);
  res.json({
    success: true,
    awarded: result.payout,
    tier_id: result.landing.id,
    tier_level: result.landing.tier_level,
    carry_used: result.carry,
    pending_multiplier: result.nextMultiplier,
    consumed_token: result.token,
    stats: updatedStats,
    tokens,
  });
});

// --- Redeem tokens without spinning (guaranteed Tier-1 "safe floor" rate) ---
// payout per token = round(base_value * Tier-1 coin_multiplier). Does not
// touch the bonus carry — redeeming is the no-gamble path, not a spin.
const tier1Multiplier = (userId) => {
  const t1 = db.prepare('SELECT coin_multiplier FROM tiers WHERE user_id = ? AND tier_level = 1').get(userId);
  return t1?.coin_multiplier ?? 0;
};

const redeemTokenTxn = db.transaction((userId, tokenId, mult) => {
  const token = db.prepare('SELECT * FROM spin_tokens WHERE id = ? AND user_id = ?').get(tokenId, userId);
  if (!token) return { error: 'Token not found' };
  const payout = Math.round(token.base_value * mult);
  db.prepare('DELETE FROM spin_tokens WHERE id = ?').run(tokenId);
  if (payout > 0) {
    db.prepare('UPDATE user_stats SET paperclips = paperclips + ?, lifetime_paperclips = lifetime_paperclips + ? WHERE user_id = ?')
      .run(payout, payout, userId);
  }
  logActivity.run(userId, 'redeem_token', `Cashed out token: ${token.habit_name} (base ${token.base_value}) → ${payout} coins`, payout);
  return { payout };
});

app.post('/api/spins/redeem', (req, res) => {
  const { token_id } = req.body;
  if (token_id === undefined || token_id === null) {
    return res.status(400).json({ error: 'token_id is required' });
  }
  const result = redeemTokenTxn(req.user.id, token_id, tier1Multiplier(req.user.id));
  if (result.error) return res.status(404).json({ error: result.error });

  const stats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(req.user.id);
  const tokens = db.prepare('SELECT * FROM spin_tokens WHERE user_id = ? ORDER BY created_at, id').all(req.user.id);
  res.json({ success: true, awarded: result.payout, stats, tokens });
});

const redeemAllTxn = db.transaction((userId, mult) => {
  const toks = db.prepare('SELECT * FROM spin_tokens WHERE user_id = ?').all(userId);
  let total = 0;
  for (const t of toks) total += Math.round(t.base_value * mult);
  db.prepare('DELETE FROM spin_tokens WHERE user_id = ?').run(userId);
  if (total > 0) {
    db.prepare('UPDATE user_stats SET paperclips = paperclips + ?, lifetime_paperclips = lifetime_paperclips + ? WHERE user_id = ?')
      .run(total, total, userId);
  }
  if (toks.length > 0) {
    logActivity.run(userId, 'redeem_all', `Cashed out ${toks.length} token${toks.length === 1 ? '' : 's'} → ${total} coins`, total);
  }
  return { count: toks.length, payout: total };
});

app.post('/api/spins/redeem_all', (req, res) => {
  const result = redeemAllTxn(req.user.id, tier1Multiplier(req.user.id));

  const stats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(req.user.id);
  const tokens = db.prepare('SELECT * FROM spin_tokens WHERE user_id = ? ORDER BY created_at, id').all(req.user.id);
  res.json({ success: true, count: result.count, awarded: result.payout, stats, tokens });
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
