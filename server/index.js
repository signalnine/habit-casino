import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db, { seedDefaultsForUser } from './db.js';

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is required.');
  process.exit(1);
}

// --- Auth Routes ---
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
  const name = (req.body.name || '').trim();
  const reward = Number.parseInt(req.body.reward, 10);
  if (!name) return res.status(400).json({ error: 'Habit name is required' });
  if (!Number.isFinite(reward) || reward < 1 || reward > 100) {
    return res.status(400).json({ error: 'Reward must be between 1 and 100' });
  }
  const info = db.prepare('INSERT INTO habits (user_id, name, reward) VALUES (?, ?, ?)').run(req.user.id, name, reward);
  res.json({ id: info.lastInsertRowid, name, reward });
});
app.delete('/api/habits/:id', (req, res) => {
  db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});
const PAPERCLIP_COLORS = ['Red', 'Blue', 'Green', 'Yellow', 'Purple'];

const upsertInventory = db.prepare(`
  INSERT INTO inventory (user_id, color, quantity)
  VALUES (?, ?, 1)
  ON CONFLICT(user_id, color) DO UPDATE SET quantity = quantity + 1
`);

const completeHabitTxn = db.transaction((userId, habit) => {
  const earnedClips = [];
  for (let i = 0; i < habit.reward; i++) {
    const isGolden = Math.random() < 0.02;
    const color = isGolden ? 'Golden' : PAPERCLIP_COLORS[Math.floor(Math.random() * PAPERCLIP_COLORS.length)];
    earnedClips.push(color);
    upsertInventory.run(userId, color);
  }
  db.prepare('UPDATE user_stats SET spin_tokens = spin_tokens + ?, paperclips = paperclips + ?, lifetime_paperclips = lifetime_paperclips + ? WHERE user_id = ?')
    .run(habit.reward, habit.reward, habit.reward, userId);
  return earnedClips;
});

app.post('/api/habits/:id/complete', (req, res) => {
  const habitId = req.params.id;
  const habit = db.prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?').get(habitId, req.user.id);
  if (!habit) return res.status(404).json({ error: 'Habit not found' });

  const earnedClips = completeHabitTxn(req.user.id, habit);

  const updatedStats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(req.user.id);
  const updatedInventory = db.prepare('SELECT * FROM inventory WHERE user_id = ? AND quantity > 0').all(req.user.id);
  res.json({ success: true, reward: habit.reward, earnedClips, stats: updatedStats, inventory: updatedInventory });
});

app.get('/api/inventory', (req, res) => {
  res.json(db.prepare('SELECT * FROM inventory WHERE user_id = ? AND quantity > 0').all(req.user.id));
});

app.post('/api/inventory/spend', (req, res) => {
  const color = req.body.color;
  const quantity = Number.parseInt(req.body.quantity, 10);
  if (!color || !Number.isFinite(quantity) || quantity < 1) {
    return res.status(400).json({ error: 'Missing or invalid parameters' });
  }

  const item = db.prepare('SELECT * FROM inventory WHERE user_id = ? AND color = ?').get(req.user.id, color);
  if (!item || item.quantity < quantity) return res.status(400).json({ error: 'Not enough inventory' });

  db.prepare('UPDATE inventory SET quantity = quantity - ? WHERE id = ?').run(quantity, item.id);
  const updatedInventory = db.prepare('SELECT * FROM inventory WHERE user_id = ? AND quantity > 0').all(req.user.id);
  res.json({ success: true, inventory: updatedInventory });
});

app.post('/api/spins/spend', (req, res) => {
  const stats = db.prepare('SELECT spin_tokens FROM user_stats WHERE user_id = ?').get(req.user.id);
  if (!stats || stats.spin_tokens < 1) return res.status(400).json({ error: 'No spin tokens' });
  
  db.prepare('UPDATE user_stats SET spin_tokens = spin_tokens - 1 WHERE user_id = ?').run(req.user.id);
  const updatedStats = db.prepare('SELECT * FROM user_stats WHERE user_id = ?').get(req.user.id);
  res.json({ success: true, stats: updatedStats });
});

// --- Jars ---
app.get('/api/jars', (req, res) => {
  res.json(db.prepare('SELECT * FROM jars WHERE user_id = ?').all(req.user.id));
});
app.post('/api/jars', (req, res) => {
  const label = (req.body.label || '').trim();
  const target = Number.parseInt(req.body.target, 10);
  const color = req.body.color;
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

// --- Tiers ---
app.get('/api/tiers', (req, res) => {
  res.json(db.prepare('SELECT * FROM tiers WHERE user_id = ?').all(req.user.id));
});
app.post('/api/tiers', (req, res) => {
  const label = (req.body.label || '').trim();
  const color = req.body.color;
  const probability = Number(req.body.probability);
  const tier_level = Number.parseInt(req.body.tier_level, 10);
  if (!label) return res.status(400).json({ error: 'Tier label is required' });
  if (!color) return res.status(400).json({ error: 'Color is required' });
  if (!Number.isFinite(probability) || probability <= 0 || probability > 1) {
    return res.status(400).json({ error: 'Probability must be between 0 and 1' });
  }
  if (!Number.isFinite(tier_level) || tier_level < 0) {
    return res.status(400).json({ error: 'Tier level must be a non-negative integer' });
  }
  const info = db.prepare('INSERT INTO tiers (user_id, label, color, probability, tier_level) VALUES (?, ?, ?, ?, ?)').run(req.user.id, label, color, probability, tier_level);
  res.json({ id: info.lastInsertRowid, label, color, probability, tier_level });
});
app.delete('/api/tiers/:id', (req, res) => {
  db.prepare('DELETE FROM tiers WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`API Server running on port ${PORT}`);
});
