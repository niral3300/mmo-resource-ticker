import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { signToken, authMiddleware } from '../auth.js';
import { config } from '../config.js';

const router = Router();

router.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username?.trim() || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  const hash = bcrypt.hashSync(password, 10);
  try {
    const r = db.prepare('INSERT INTO players (username, password_hash) VALUES (?, ?)').run(username.trim(), hash);
    const playerId = r.lastInsertRowid;
    const half = (config.mapSize - 1) / 2;
    let x = half;
    let y = half;
    const occupied = db.prepare('SELECT 1 FROM villages WHERE x = ? AND y = ?').get(x, y);
    if (occupied) {
      for (let radius = 1; radius < config.mapSize; radius++) {
        let found = false;
        for (let dx = -radius; dx <= radius && !found; dx++) {
          for (let dy = -radius; dy <= radius; dy++) {
            if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
            const nx = half + dx;
            const ny = half + dy;
            if (nx < 0 || nx >= config.mapSize || ny < 0 || ny >= config.mapSize) continue;
            if (!db.prepare('SELECT 1 FROM villages WHERE x = ? AND y = ?').get(nx, ny)) {
              x = nx;
              y = ny;
              found = true;
              break;
            }
          }
        }
        if (found) break;
      }
    }
    const r2 = db.prepare(`
      INSERT INTO villages (player_id, name, x, y)
      VALUES (?, ?, ?, ?)
    `).run(playerId, `${username}'s Village`, x, y);
    const villageId = r2.lastInsertRowid;
    db.prepare(`
      INSERT INTO buildings (village_id, type, level) VALUES (?, 'main', 1), (?, 'barracks', 0), (?, 'warehouse', 0), (?, 'granary', 0), (?, 'rally_point', 0)
    `).run(villageId, villageId, villageId, villageId, villageId);
    db.prepare('INSERT OR IGNORE INTO production (village_id) VALUES (?)').run(villageId);

    // Notify map listeners (live update)
    import('../game/engine.js').then(({ notifyPlayer }) => {
      notifyPlayer('BROADCAST', 'map_update', {
        id: villageId,
        name: `${username}'s Village`,
        x, y,
        player_id: playerId,
        username: username.trim(),
        tag: null,
        map_type: 'village'
      });
    });

    const token = signToken({ id: playerId, username: username.trim() });
    return res.json({ token, playerId, username: username.trim() });
  } catch (e) {
    if (e.message?.includes('UNIQUE')) return res.status(409).json({ error: 'Username taken' });
    throw e;
  }
});

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const row = db.prepare('SELECT id, username, password_hash FROM players WHERE username = ?').get(username?.trim());
  if (!row || !bcrypt.compareSync(password || '', row.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = signToken({ id: row.id, username: row.username });
  return res.json({ token, id: row.id, username: row.username });
});

router.get('/me', (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  const user = db.prepare('SELECT id, username, alliance_id FROM players WHERE id = ?').get(verifyToken(token)?.id);
  if (!user) return res.status(401).json({ error: 'Invalid token' });
  res.json(user);
});

router.get('/me', authMiddleware, (req, res) => {
  const row = db.prepare('SELECT id, username, tribe FROM players WHERE id = ?').get(req.user.id);
  if (!row) return res.status(404).json({ error: 'Player not found' });
  return res.json(row);
});

export default router;
