import { Router } from 'express';
import { authMiddleware } from '../auth.js';
import { db } from '../db.js';
import { config } from '../config.js';
import { notifyPlayer } from '../game/engine.js';

const router = Router();
router.use(authMiddleware);

router.get('/', (req, res) => {
  const list = db.prepare(`
    SELECT v.id, v.name, v.x, v.y, v.wood, v.clay, v.iron, v.crop,
           v.warehouse_cap, v.granary_cap
    FROM villages v WHERE v.player_id = ?
  `).all(req.user.id);
  if (list.length === 0) return res.json([]);
  const ids = list.map(v => v.id).join(',');
  const productions = db.prepare(`
    SELECT village_id, wood_h, clay_h, iron_h, crop_h FROM production
    WHERE village_id IN (${ids})
  `).all();
  const prodMap = Object.fromEntries(productions.map(p => [p.village_id, p]));
  const buildings = db.prepare(`
    SELECT village_id, type, level FROM buildings
    WHERE village_id IN (${ids})
  `).all();
  const buildMap = {};
  for (const b of buildings) {
    if (!buildMap[b.village_id]) buildMap[b.village_id] = {};
    buildMap[b.village_id][b.type] = b.level;
  }
  const queues = db.prepare(`
    SELECT village_id, type, target_level, finishes_at FROM building_queue
    WHERE village_id IN (${ids})
  `).all();
  const troopQueues = db.prepare(`
    SELECT village_id, type, count, finishes_at FROM troop_queue
    WHERE village_id IN (${ids})
  `).all();
  const troops = db.prepare(`
    SELECT village_id, type, count FROM troops
    WHERE village_id IN (${ids})
  `).all();
  const troopMap = {};
  for (const t of troops) {
    if (!troopMap[t.village_id]) troopMap[t.village_id] = {};
    troopMap[t.village_id][t.type] = t.count;
  }
  const out = list.map(v => ({
    ...v,
    production: prodMap[v.id] || {},
    buildings: buildMap[v.id] || {},
    buildingQueue: queues.filter(q => q.village_id === v.id),
    troopQueue: troopQueues.filter(q => q.village_id === v.id),
    troops: troopMap[v.id] || {},
  }));
  return res.json(out);
});

router.post('/:id/build', (req, res) => {
  const villageId = parseInt(req.params.id, 10);
  const { type } = req.body || {};
  const village = db.prepare('SELECT * FROM villages WHERE id = ? AND player_id = ?').get(villageId, req.user.id);
  if (!village) return res.status(404).json({ error: 'Village not found' });
  const costs = config.buildingCosts[type];
  if (!costs) return res.status(400).json({ error: 'Unknown building' });
  const current = db.prepare('SELECT level FROM buildings WHERE village_id = ? AND type = ?').get(villageId, type);
  const level = (current?.level ?? 0) + 1;
  const mult = 1.5 ** (level - 1);
  const need = {
    wood: Math.floor(costs.wood * mult),
    clay: Math.floor(costs.clay * mult),
    iron: Math.floor(costs.iron * mult),
    crop: Math.floor(costs.crop * mult),
  };
  if (village.wood < need.wood || village.clay < need.clay || village.iron < need.iron || village.crop < need.crop) {
    return res.status(400).json({ error: 'Not enough resources', need });
  }
  const existing = db.prepare('SELECT 1 FROM building_queue WHERE village_id = ?').get(villageId);
  if (existing) return res.status(400).json({ error: 'Building queue busy' });
  const mainLevel = db.prepare('SELECT level FROM buildings WHERE village_id = ? AND type = ?').get(villageId, 'main')?.level ?? 1;
  const baseTime = 50 * level;
  const duration = Math.max(1, Math.floor(baseTime / mainLevel));
  const finishesAt = Math.floor(Date.now() / 1000) + duration;
  db.prepare(`
    UPDATE villages SET wood = wood - ?, clay = clay - ?, iron = iron - ?, crop = crop - ?
    WHERE id = ?
  `).run(need.wood, need.clay, need.iron, need.crop, villageId);
  db.prepare(`
    INSERT INTO building_queue (village_id, type, target_level, finishes_at) VALUES (?, ?, ?, ?)
  `).run(villageId, type, level, finishesAt);
  return res.json({ ok: true, finishesAt, duration });
});

router.post('/:id/train', (req, res) => {
  const villageId = parseInt(req.params.id, 10);
  const { type, count } = req.body || {};
  const village = db.prepare('SELECT * FROM villages WHERE id = ? AND player_id = ?').get(villageId, req.user.id);
  if (!village) return res.status(404).json({ error: 'Village not found' });
  const costs = config.troopCosts[type];
  if (!costs || !Number.isInteger(count) || count < 1) return res.status(400).json({ error: 'Invalid troop request' });
  const need = { wood: costs.wood * count, clay: costs.clay * count, iron: costs.iron * count, crop: costs.crop * count };
  if (village.wood < need.wood || village.clay < need.clay || village.iron < need.iron || village.crop < need.crop) {
    return res.status(400).json({ error: 'Not enough resources', need });
  }
  const barracks = db.prepare('SELECT level FROM buildings WHERE village_id = ? AND type = ?').get(villageId, 'barracks')?.level ?? 0;
  if (barracks < 1) return res.status(400).json({ error: 'Build barracks first' });
  const baseSeconds = config.troopTrainTimes[type] || 120;
  const duration = baseSeconds * count;
  const finishesAt = Math.floor(Date.now() / 1000) + duration;
  db.prepare(`
    UPDATE villages SET wood = wood - ?, clay = clay - ?, iron = iron - ?, crop = crop - ?
    WHERE id = ?
  `).run(need.wood, need.clay, need.iron, need.crop, villageId);
  db.prepare(`
    INSERT INTO troop_queue (village_id, type, count, finishes_at) VALUES (?, ?, ?, ?)
  `).run(villageId, type, count, finishesAt);
  return res.json({ ok: true, finishesAt, duration });
});

router.post('/:id/attack', (req, res) => {
  const villageId = parseInt(req.params.id, 10);
  const { x, y, troops } = req.body || {};

  // 1. Validate Source Village
  const village = db.prepare('SELECT * FROM villages WHERE id = ? AND player_id = ?').get(villageId, req.user.id);
  if (!village) return res.status(404).json({ error: 'Village not found' });

  // 2. Validate Target
  if (!Number.isInteger(x) || !Number.isInteger(y)) return res.status(400).json({ error: 'Invalid coordinates' });
  const targetVillage = db.prepare('SELECT id, x, y FROM villages WHERE x = ? AND y = ?').get(x, y);
  const targetWild = !targetVillage ? db.prepare('SELECT id, x, y FROM wilderness WHERE x = ? AND y = ?').get(x, y) : null;

  if (!targetVillage && !targetWild) return res.status(404).json({ error: 'No target at coordinates' });
  if (targetVillage && targetVillage.id === villageId) return res.status(400).json({ error: 'Cannot attack yourself' });

  // Use coords for distance (targetVillage or targetWild or raw x,y)
  const tx = targetVillage ? targetVillage.x : x;
  const ty = targetVillage ? targetVillage.y : y; // Should match x,y anyway


  // 3. Validate Troops
  if (!troops || typeof troops !== 'object') return res.status(400).json({ error: 'Invalid troops data' });

  const troopTypes = Object.keys(config.troopCosts);
  const toSend = {};
  let totalCount = 0;

  for (const type of troopTypes) {
    const count = parseInt(troops[type] || 0, 10);
    if (count < 0) return res.status(400).json({ error: 'Negative troops?' });
    if (count > 0) {
      toSend[type] = count;
      totalCount += count;
    }
  }

  if (totalCount === 0) return res.status(400).json({ error: 'No troops selected' });

  // 4. Check Availability & Deduct
  const available = db.prepare('SELECT type, count FROM troops WHERE village_id = ?').all(villageId);
  const availMap = Object.fromEntries(available.map(t => [t.type, t.count]));

  for (const [type, count] of Object.entries(toSend)) {
    if ((availMap[type] || 0) < count) {
      return res.status(400).json({ error: `Not enough ${type}s` });
    }
  }

  // Transaction for movement
  // Calculate distance
  const dist = Math.sqrt((tx - village.x) ** 2 + (ty - village.y) ** 2);
  // Speed: simple logic. Scout=5, Raider=6, Rider=7 tiles/sec (just for demo, usually much slower)
  // Let's make it realistic-ish but fast: 10s per tile for slowest unit
  // Fixed duration for Alpha testing: 5 minutes (300 seconds)
  const duration = 300;

  const arriveTime = Math.floor(Date.now() / 1000) + duration;

  const insertAttack = db.transaction(() => {
    for (const [type, count] of Object.entries(toSend)) {
      db.prepare('UPDATE troops SET count = count - ? WHERE village_id = ? AND type = ?').run(count, villageId, type);
    }

    db.prepare(`
      INSERT INTO attacks (from_village_id, to_x, to_y, troops_snapshot, arrives_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(villageId, x, y, JSON.stringify(toSend), arriveTime);
  });

  insertAttack();

  // NOTIFY TARGET: Incoming Attack
  if (targetVillage) {
    const defender = db.prepare('SELECT player_id FROM villages WHERE id = ?').get(targetVillage.id);
    if (defender) {
      notifyPlayer(defender.player_id, 'alert', {
        type: 'incoming_attack',
        text: `⚠️ Enemy troops detected marching on your village!`,
        timestamp: Math.floor(Date.now() / 1000)
      });
    }
  }

  return res.json({ ok: true, arrivesAt: arriveTime, duration });
});

router.get('/:id/movements', (req, res) => {
  const villageId = parseInt(req.params.id, 10);
  const village = db.prepare('SELECT x, y FROM villages WHERE id = ? AND player_id = ?').get(villageId, req.user.id);

  if (!village) return res.status(404).json({ error: 'Village not found' });

  // Outgoing attacks (from me, not returned yet)
  const outgoing = db.prepare(`
    SELECT * FROM attacks 
    WHERE from_village_id = ? AND return_at IS NULL
    ORDER BY arrives_at ASC
  `).all(villageId);

  // Incoming attacks (to me, not returned yet)
  const incoming = db.prepare(`
    SELECT * FROM attacks 
    WHERE to_x = ? AND to_y = ? AND return_at IS NULL
    ORDER BY arrives_at ASC
  `).all(village.x, village.y);

  // Returning troops (to me)
  const returning = db.prepare(`
    SELECT * FROM attacks 
    WHERE from_village_id = ? AND return_at IS NOT NULL
    ORDER BY return_at ASC
  `).all(villageId);

  return res.json({ outgoing, incoming, returning });
});

export default router;
