import { Router } from 'express';
import { authMiddleware } from '../auth.js';
import { db } from '../db.js';

const router = Router();
router.use(authMiddleware);

// GET /api/alliances/:id
router.get('/:id', (req, res) => {
    const allianceId = parseInt(req.params.id, 10);
    const alliance = db.prepare('SELECT * FROM alliances WHERE id = ?').get(allianceId);
    if (!alliance) return res.status(404).json({ error: 'Alliance not found' });

    const members = db.prepare('SELECT id, username, tribe FROM players WHERE alliance_id = ?').all(allianceId);
    res.json({ ...alliance, members });
});

// POST /api/alliances
router.post('/', (req, res) => {
    const { name, tag } = req.body || {};
    if (!name || !tag || name.length < 3 || tag.length < 2) {
        return res.status(400).json({ error: 'Invalid name or tag' });
    }

    // Check if player already in alliance
    const me = db.prepare('SELECT alliance_id FROM players WHERE id = ?').get(req.user.id);
    if (me.alliance_id) return res.status(400).json({ error: 'Leave your current alliance first' });

    try {
        const info = db.prepare('INSERT INTO alliances (name, tag, leader_id) VALUES (?, ?, ?)').run(name, tag, req.user.id);
        const allianceId = info.lastInsertRowid;

        // Set leader's alliance
        db.prepare('UPDATE players SET alliance_id = ? WHERE id = ?').run(allianceId, req.user.id);

        return res.json({ id: allianceId, name, tag });
    } catch (err) {
        if (err.message.includes('UNIQUE')) return res.status(400).json({ error: 'Name or Tag taken' });
        return res.status(500).json({ error: 'Server error' });
    }
});

// POST /api/alliances/:id/join
router.post('/:id/join', (req, res) => {
    const allianceId = parseInt(req.params.id, 10);
    const alliance = db.prepare('SELECT id FROM alliances WHERE id = ?').get(allianceId);
    if (!alliance) return res.status(404).json({ error: 'Alliance not found' });

    const me = db.prepare('SELECT alliance_id FROM players WHERE id = ?').get(req.user.id);
    if (me.alliance_id) return res.status(400).json({ error: 'Already in an alliance' });

    db.prepare('UPDATE players SET alliance_id = ? WHERE id = ?').run(allianceId, req.user.id);
    res.json({ ok: true, allianceId });
});

// POST /api/alliances/leave
router.post('/leave', (req, res) => {
    db.prepare('UPDATE players SET alliance_id = NULL WHERE id = ?').run(req.user.id);
    // If leader leaves, should disband or reassign? simple alpha: alliance becomes headless (bad)
    // Fix: Check if leader. If leader, disband.
    const myAlliance = db.prepare('SELECT id, leader_id FROM alliances WHERE leader_id = ?').get(req.user.id);
    if (myAlliance) {
        db.prepare('DELETE FROM alliances WHERE id = ?').run(myAlliance.id);
        db.prepare('UPDATE players SET alliance_id = NULL WHERE alliance_id = ?').run(myAlliance.id);
    }
    res.json({ ok: true });
});

export default router;
