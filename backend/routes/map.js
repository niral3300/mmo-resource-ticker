import { Router } from 'express';
import { authMiddleware } from '../auth.js';
import { db } from '../db.js';
import { config } from '../config.js';

const router = Router();
router.use(authMiddleware);

router.get('/', (req, res) => {
  const { x, y, w = 7, h = 7 } = req.query;
  const cx = parseInt(x, 10);
  const cy = parseInt(y, 10);
  if (Number.isNaN(cx) || Number.isNaN(cy)) {
    return res.status(400).json({ error: 'x and y required' });
  }
  const halfW = Math.floor(parseInt(w, 10) / 2) || 3;
  const halfH = Math.floor(parseInt(h, 10) / 2) || 3;
  const x1 = Math.max(0, cx - halfW);
  const x2 = Math.min(config.mapSize - 1, cx + halfW);
  const y1 = Math.max(0, cy - halfH);
  const y2 = Math.min(config.mapSize - 1, cy + halfH);
  const tiles = db.prepare(`
    SELECT v.id, v.name, v.x, v.y, v.player_id, p.username, a.tag, 'village' as map_type
    FROM villages v
    JOIN players p ON p.id = v.player_id
    LEFT JOIN alliances a ON a.id = p.alliance_id
    WHERE v.x >= ? AND v.x <= ? AND v.y >= ? AND v.y <= ?
  `).all(x1, x2, y1, y2);

  const wilderness = db.prepare(`
    SELECT id, type, x, y, amount, 'wilderness' as map_type
    FROM wilderness
    WHERE x >= ? AND x <= ? AND y >= ? AND y <= ?
  `).all(x1, x2, y1, y2);

  return res.json({ tiles: [...tiles, ...wilderness], x1, x2, y1, y2 });
});

export default router;
