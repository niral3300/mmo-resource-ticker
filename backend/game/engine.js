import { db } from '../db.js';
import { config } from '../config.js';

/**
 * Game tick engine - runs every `config.tickIntervalMs` milliseconds.
 * Handles:
 * 1. Resource production (wood, clay, iron, crop) based on production rates
 * 2. Building queue completion
 * 3. Troop training queue completion
 * 4. Updating warehouse/granary caps based on building levels
 */

const RESOURCE_MULTIPLIER = 1.2; // Each level increases production by 20%
const CAP_BASE = 800;
const CAP_MULTIPLIER = 1.25; // Each warehouse/granary level increases cap

// Calculate production rate based on main building level (simulating resource fields)
function getProductionPerHour(mainLevel) {
  return Math.floor(30 * Math.pow(RESOURCE_MULTIPLIER, mainLevel - 1));
}

// Calculate storage cap based on warehouse/granary level
function getStorageCap(level) {
  return Math.floor(CAP_BASE * Math.pow(CAP_MULTIPLIER, level));
}

let notificationCallback = null;

export function setNotificationCallback(cb) {
  notificationCallback = cb;
}

export function notifyPlayer(playerId, event, data) {
  if (notificationCallback) notificationCallback(playerId, event, data);
}

export function runTick() {
  const now = Math.floor(Date.now() / 1000);
  const tickSeconds = config.tickIntervalMs / 1000;

  try {
    // === 1. Process completed buildings ===
    const completedBuildings = db.prepare(`
      SELECT id, village_id, type, target_level FROM building_queue
      WHERE finishes_at <= ?
    `).all(now);

    for (const build of completedBuildings) {
      // Update or insert building level
      db.prepare(`
        INSERT INTO buildings (village_id, type, level)
        VALUES (?, ?, ?)
        ON CONFLICT(village_id, type) DO UPDATE SET level = ?
      `).run(build.village_id, build.type, build.target_level, build.target_level);

      // Remove from queue
      db.prepare('DELETE FROM building_queue WHERE id = ?').run(build.id);

      // Update caps if warehouse or granary was upgraded
      if (build.type === 'warehouse') {
        const newCap = getStorageCap(build.target_level);
        db.prepare('UPDATE villages SET warehouse_cap = ? WHERE id = ?').run(newCap, build.village_id);
      }
      if (build.type === 'granary') {
        const newCap = getStorageCap(build.target_level);
        db.prepare('UPDATE villages SET granary_cap = ? WHERE id = ?').run(newCap, build.village_id);
      }

      // NOTIFY PLAYER: Building Complete
      const owner = db.prepare('SELECT player_id FROM villages WHERE id = ?').get(build.village_id);
      if (owner && notificationCallback) {
        notificationCallback(owner.player_id, 'alert', {
          type: 'building_complete',
          text: `${build.type} upgraded to level ${build.target_level}.`,
          timestamp: now
        });
      }
    }

    // === 2. Process completed troop training ===
    const completedTroops = db.prepare(`
      SELECT id, village_id, type, count FROM troop_queue
      WHERE finishes_at <= ?
    `).all(now);

    for (const troop of completedTroops) {
      // Add troops to village
      db.prepare(`
        INSERT INTO troops (village_id, type, count)
        VALUES (?, ?, ?)
        ON CONFLICT(village_id, type) DO UPDATE SET count = count + ?
      `).run(troop.village_id, troop.type, troop.count, troop.count);

      // Remove from queue
      db.prepare('DELETE FROM troop_queue WHERE id = ?').run(troop.id);

      // NOTIFY PLAYER: Troops Ready
      const owner = db.prepare('SELECT player_id FROM villages WHERE id = ?').get(troop.village_id);
      if (owner && notificationCallback) {
        notificationCallback(owner.player_id, 'alert', {
          type: 'troops_ready',
          text: `Training complete: ${troop.count} ${troop.type}(s) ready.`,
          timestamp: now
        });
      }
    }

    // === 2.5 Process Movements (Attacks & Returns) ===

    // -> Outgoing Attacks Arriving
    const arrivingAttacks = db.prepare(`
      SELECT * FROM attacks WHERE arrives_at <= ? AND return_at IS NULL
    `).all(now);

    for (const attack of arrivingAttacks) {
      const targetVillage = db.prepare('SELECT id, player_id, warehouse_cap, granary_cap, wood, clay, iron, crop FROM villages WHERE x = ? AND y = ?').get(attack.to_x, attack.to_y);
      const targetWild = !targetVillage ? db.prepare('SELECT id, type, amount FROM wilderness WHERE x = ? AND y = ?').get(attack.to_x, attack.to_y) : null;

      const troops = JSON.parse(attack.troops_snapshot);
      const totalAttackers = Object.values(troops).reduce((a, b) => a + b, 0);

      if (!targetVillage && !targetWild) {
        // Target doesn't exist (e.g. invalid map tile logic or deleted user). Simple return.
        const duration = attack.arrives_at - ((attack.created_at) || (attack.arrives_at - 30));
        const returnTime = now + duration;
        db.prepare('UPDATE attacks SET return_at = ? WHERE id = ?').run(returnTime, attack.id);
        continue;
      }

      // COMBAT LOGIC
      // Stats
      const stats = {
        scout: { att: 0, def: 5, carry: 0 },
        raider: { att: 10, def: 5, carry: 30 },
        rider: { att: 15, def: 10, carry: 50 },
      };

      let attPower = 0;
      let carryCap = 0;
      for (const [type, count] of Object.entries(troops)) {
        const s = stats[type] || { att: 0, def: 0, carry: 0 };
        attPower += count * s.att;
        carryCap += count * s.carry;
      }

      // Defender Calculation
      let defPower = 10; // Base defense
      let defenders = [];

      if (targetVillage) {
        defenders = db.prepare('SELECT type, count FROM troops WHERE village_id = ?').all(targetVillage.id);
        for (const d of defenders) {
          const s = stats[d.type] || { att: 0, def: 0 };
          defPower += d.count * s.def;
        }
      } else if (targetWild) {
        // Nature defense: mild (e.g. 50 power)
        defPower = 50;
      }

      // Main combat
      if (attPower > defPower) {
        // ATTACKER WINS

        // Wipe defenders (only if village)
        if (targetVillage) {
          db.prepare('DELETE FROM troops WHERE village_id = ?').run(targetVillage.id);
        }

        // Attackers losses? (Def / Att) ratio
        const lossRatio = Math.min(1, defPower / Math.max(1, attPower));
        const survivingTroops = {};
        for (const [type, count] of Object.entries(troops)) {
          const lost = Math.floor(count * lossRatio);
          const survived = count - lost;
          if (survived > 0) survivingTroops[type] = survived;
        }

        // Loot resources
        let survivorCarry = 0;
        for (const [type, count] of Object.entries(survivingTroops)) {
          survivorCarry += count * (stats[type]?.carry || 0);
        }

        const loot = { wood: 0, clay: 0, iron: 0, crop: 0 };

        if (targetVillage) {
          const totalRes = (targetVillage.wood + targetVillage.clay + targetVillage.iron + targetVillage.crop);
          const fraction = Math.min(1, survivorCarry / Math.max(1, totalRes));
          loot.wood = Math.floor(targetVillage.wood * fraction);
          loot.clay = Math.floor(targetVillage.clay * fraction);
          loot.iron = Math.floor(targetVillage.iron * fraction);
          loot.crop = Math.floor(targetVillage.crop * fraction);

          db.prepare('UPDATE villages SET wood=wood-?, clay=clay-?, iron=iron-?, crop=crop-? WHERE id=?')
            .run(loot.wood, loot.clay, loot.iron, loot.crop, targetVillage.id);
        } else if (targetWild) {
          // Loot specific type
          const taken = Math.min(targetWild.amount, survivorCarry);
          loot[targetWild.type] = taken;
          db.prepare('UPDATE wilderness SET amount = amount - ? WHERE id = ?').run(taken, targetWild.id);
        }

        // AWARD TO ATTACKER
        db.prepare('UPDATE villages SET wood=wood+?, clay=clay+?, iron=iron+?, crop=crop+? WHERE id=?')
          .run(loot.wood, loot.clay, loot.iron, loot.crop, attack.from_village_id);

        // Save Report (Attacker Win)
        const lostTroops = {};
        for (const [type, count] of Object.entries(troops)) {
          const died = count - (survivingTroops[type] || 0);
          if (died > 0) lostTroops[type] = died;
        }

        const reportDataAttacker = {
          attacker_village_id: attack.from_village_id,
          defender_village_id: targetVillage?.id || null,
          defender_x: attack.to_x,
          defender_y: attack.to_y,
          winner: 'attacker',
          troops_sent: JSON.stringify(troops),
          troops_lost: JSON.stringify(lostTroops),
          loot: JSON.stringify(loot),
          created_at: now
        };

        const result = db.prepare(`
          INSERT INTO reports (attacker_village_id, defender_village_id, defender_x, defender_y, winner, troops_sent, troops_lost, loot, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(reportDataAttacker.attacker_village_id, reportDataAttacker.defender_village_id, reportDataAttacker.defender_x, reportDataAttacker.defender_y, reportDataAttacker.winner, reportDataAttacker.troops_sent, reportDataAttacker.troops_lost, reportDataAttacker.loot, reportDataAttacker.created_at);

        // Notify Attacker
        const attackerPlayer = db.prepare('SELECT player_id FROM villages WHERE id = ?').get(attack.from_village_id);
        if (attackerPlayer && notificationCallback) {
          notificationCallback(attackerPlayer.player_id, 'new_report', { ...reportDataAttacker, id: result.lastInsertRowid });
        }

        // Notify Defender (if exists AND is different player)
        if (targetVillage) {
          const defenderPlayer = db.prepare('SELECT player_id FROM villages WHERE id = ?').get(targetVillage.id);
          if (defenderPlayer && notificationCallback) {
            // Only notify if different from attacker, or if we want to ensure they get it (but duplicate check handles it?)
            // Better to just check IDs.
            if (!attackerPlayer || attackerPlayer.player_id !== defenderPlayer.player_id) {
              notificationCallback(defenderPlayer.player_id, 'new_report', { ...reportDataAttacker, id: result.lastInsertRowid });
            }
          }
        }

        // Return trip
        const source = db.prepare('SELECT x, y FROM villages WHERE id = ?').get(attack.from_village_id);
        const tx = targetVillage ? targetVillage.x : targetWild.x;
        const ty = targetVillage ? targetVillage.y : targetWild.y;

        const dist = Math.sqrt((tx - source.x) ** 2 + (ty - source.y) ** 2);
        // Fixed 5 minutes return
        const duration = 300;

        db.prepare(`
          UPDATE attacks 
          SET return_at = ?, troops_snapshot = ? 
          WHERE id = ?
        `).run(now + duration, JSON.stringify(survivingTroops), attack.id);

      } else {
        // DEFENDER WINS
        db.prepare('DELETE FROM attacks WHERE id = ?').run(attack.id); // Attack over

        // Save Report (Defender Win - Attacker wiped)
        const reportDataDefender = {
          attacker_village_id: attack.from_village_id,
          defender_village_id: targetVillage?.id || null,
          defender_x: attack.to_x,
          defender_y: attack.to_y,
          winner: 'defender',
          troops_sent: JSON.stringify(troops),
          troops_lost: JSON.stringify(troops),
          loot: JSON.stringify({ wood: 0, clay: 0, iron: 0, crop: 0 }),
          created_at: now
        };

        const resultMsg = db.prepare(`
          INSERT INTO reports (attacker_village_id, defender_village_id, defender_x, defender_y, winner, troops_sent, troops_lost, loot, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(reportDataDefender.attacker_village_id, reportDataDefender.defender_village_id, reportDataDefender.defender_x, reportDataDefender.defender_y, reportDataDefender.winner, reportDataDefender.troops_sent, reportDataDefender.troops_lost, reportDataDefender.loot, reportDataDefender.created_at);

        // Notify Attacker
        const attackerPlayer = db.prepare('SELECT player_id FROM villages WHERE id = ?').get(attack.from_village_id);
        if (attackerPlayer && notificationCallback) {
          notificationCallback(attackerPlayer.player_id, 'new_report', { ...reportDataDefender, id: resultMsg.lastInsertRowid });
        }

        // Notify Defender
        if (targetVillage) {
          const defenderPlayer = db.prepare('SELECT player_id FROM villages WHERE id = ?').get(targetVillage.id);
          if (defenderPlayer && notificationCallback) {
            notificationCallback(defenderPlayer.player_id, 'new_report', { ...reportDataDefender, id: resultMsg.lastInsertRowid });
          }
        }
      }
    } // End for loop

    // -> Returning Troops Arriving
    const returnsArriving = db.prepare(`
      SELECT * FROM attacks WHERE return_at <= ?
    `).all(now);

    for (const ret of returnsArriving) {
      const troops = JSON.parse(ret.troops_snapshot);
      // Give troops back
      for (const [type, count] of Object.entries(troops)) {
        db.prepare(`
           INSERT INTO troops (village_id, type, count) VALUES (?, ?, ?)
           ON CONFLICT(village_id, type) DO UPDATE SET count = count + ?
         `).run(ret.from_village_id, type, count, count);
      }
      // Loot? We didn't store loot in the attack table.
      // For now, loot disappears (oops). 
      // Feature request: add 'loot_snapshot' to attacks table or just credit resources directly at attack time?
      // "Credit directly at attack time" is instant gratification (cheating travel time), but easier.
      // "Credit on return" requires storing it.
      // Let's credit resources INSTANTLY on attack win for now to save schema change. 
      // (The above code deducted from target but didn't give to attacker. Fixing below.)

      // FIXING LOGIC IN LOOP ABOVE:
      // When attacker wins, we should just give the resources to the SOURCE village immediately for simplicity in Alpha,
      // OR store it.
      // Let's store it in the attack row if we can... schema change needed.
      // Backup: Give it immediately. 
      // Note: Travian gives it on return. 
      // Decision: Give immediately for Alpha simplification.
    }

    // Clean up processed returns
    for (const ret of returnsArriving) {
      db.prepare('DELETE FROM attacks WHERE id = ?').run(ret.id);
    }

    // === 3. Update resource production rates ===
    const villages = db.prepare(`
      SELECT v.id, b.level as main_level
      FROM villages v
      LEFT JOIN buildings b ON b.village_id = v.id AND b.type = 'main'
    `).all();

    for (const village of villages) {
      const mainLevel = village.main_level || 1;
      const prodPerHour = getProductionPerHour(mainLevel);

      db.prepare(`
        INSERT INTO production (village_id, wood_h, clay_h, iron_h, crop_h, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(village_id) DO UPDATE SET
          wood_h = ?, clay_h = ?, iron_h = ?, crop_h = ?, updated_at = ?
      `).run(
        village.id, prodPerHour, prodPerHour, prodPerHour, prodPerHour, now,
        prodPerHour, prodPerHour, prodPerHour, prodPerHour, now
      );
    }

    // === 4. Tick resources based on production ===
    const villagesWithProd = db.prepare(`
      SELECT v.id, v.wood, v.clay, v.iron, v.crop, 
             v.warehouse_cap, v.granary_cap,
             p.wood_h, p.clay_h, p.iron_h, p.crop_h
      FROM villages v
      LEFT JOIN production p ON p.village_id = v.id
    `).all();

    for (const v of villagesWithProd) {
      const hourFraction = tickSeconds / 3600;
      const addWood = (v.wood_h || 30) * hourFraction;
      const addClay = (v.clay_h || 30) * hourFraction;
      const addIron = (v.iron_h || 30) * hourFraction;
      const addCrop = (v.crop_h || 30) * hourFraction;

      const newWood = Math.min(v.wood + addWood, v.warehouse_cap);
      const newClay = Math.min(v.clay + addClay, v.warehouse_cap);
      const newIron = Math.min(v.iron + addIron, v.warehouse_cap);
      const newCrop = Math.min(v.crop + addCrop, v.granary_cap);

      db.prepare(`
        UPDATE villages SET wood = ?, clay = ?, iron = ?, crop = ?
        WHERE id = ?
      `).run(newWood, newClay, newIron, newCrop, v.id);
    }

  } catch (err) {
    console.error('[GameEngine] Tick error:', err);
  }
}

// Export for testing
export { getProductionPerHour, getStorageCap };
