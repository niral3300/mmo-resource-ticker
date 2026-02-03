import { Router } from 'express';
import { authMiddleware } from '../auth.js';
import { db } from '../db.js';

const router = Router();
router.use(authMiddleware);

// GET /api/reports
router.get('/', (req, res) => {
    // Get reports where I am the attacker OR the defender (if I own the village)
    // We need to join villages to check ownership for defender

    // Optimization: First force getting my village IDs? Or just join.
    // SQLite doesn't have array params easily, so let's just get simplified reports where player_id is me.
    // Actually, reports table has village_ids.
    // We need reports where attacker_village_id is MINE or defender_village_id is MINE.

    const myVillages = db.prepare('SELECT id FROM villages WHERE player_id = ?').all(req.user.id);
    if (myVillages.length === 0) return res.json([]);

    const ids = myVillages.map(v => v.id).join(',');

    const reports = db.prepare(`
    SELECT * FROM reports 
    WHERE attacker_village_id IN (${ids}) 
       OR defender_village_id IN (${ids})
    ORDER BY created_at DESC
    LIMIT 50
  `).all();

    return res.json(reports);
});

export default router;
