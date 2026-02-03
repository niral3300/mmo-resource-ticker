import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { config } from '../config.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = join(__dirname, '..', 'data', 'steppe.db');

import { mkdirSync, existsSync } from 'fs';
const dataDir = join(__dirname, '..', 'data');
if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });

const db = new Database(dbPath);

// Players
db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    tribe TEXT NOT NULL DEFAULT 'mongols',
    created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
  );
`);

// Villages (each player starts with one; can conquer/settle more)
db.exec(`
  CREATE TABLE IF NOT EXISTS villages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id INTEGER NOT NULL REFERENCES players(id),
    name TEXT NOT NULL,
    x INTEGER NOT NULL,
    y INTEGER NOT NULL,
    wood REAL NOT NULL DEFAULT 200,
    clay REAL NOT NULL DEFAULT 200,
    iron REAL NOT NULL DEFAULT 200,
    crop REAL NOT NULL DEFAULT 200,
    warehouse_cap INTEGER NOT NULL DEFAULT 800,
    granary_cap INTEGER NOT NULL DEFAULT 800,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')),
    UNIQUE(x, y)
  );
`);

// Building levels per village (main, barracks, warehouse, granary, etc.)
db.exec(`
  CREATE TABLE IF NOT EXISTS buildings (
    village_id INTEGER NOT NULL REFERENCES villages(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    level INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (village_id, type)
  );
`);

// Building queue (what's currently building and finishes when)
db.exec(`
  CREATE TABLE IF NOT EXISTS building_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    village_id INTEGER NOT NULL REFERENCES villages(id),
    type TEXT NOT NULL,
    target_level INTEGER NOT NULL,
    finishes_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
  );
`);

// Troop types and counts per village
db.exec(`
  CREATE TABLE IF NOT EXISTS troops (
    village_id INTEGER NOT NULL REFERENCES villages(id),
    type TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (village_id, type)
  );
`);

// Troop training queue
db.exec(`
  CREATE TABLE IF NOT EXISTS troop_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    village_id INTEGER NOT NULL REFERENCES villages(id),
    type TEXT NOT NULL,
    count INTEGER NOT NULL,
    finishes_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
  );
`);

// Resource production per village (computed from building levels)
db.exec(`
  CREATE TABLE IF NOT EXISTS production (
    village_id INTEGER PRIMARY KEY REFERENCES villages(id),
    wood_h INTEGER REAL NOT NULL DEFAULT 30,
    clay_h INTEGER REAL NOT NULL DEFAULT 30,
    iron_h INTEGER REAL NOT NULL DEFAULT 30,
    crop_h INTEGER REAL NOT NULL DEFAULT 30,
    updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
  );
`);

// Attacks (movements) - simple model for alpha
db.exec(`
  CREATE TABLE IF NOT EXISTS attacks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_village_id INTEGER NOT NULL REFERENCES villages(id),
    to_x INTEGER NOT NULL,
    to_y INTEGER NOT NULL,
    troops_snapshot TEXT NOT NULL,
    arrives_at INTEGER NOT NULL,
    return_at INTEGER,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
  );
`);

// Combat Reports
db.exec(`
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    attacker_village_id INTEGER NOT NULL REFERENCES villages(id),
    defender_village_id INTEGER REFERENCES villages(id), -- NULL if wilderness
    defender_x INTEGER NOT NULL,
    defender_y INTEGER NOT NULL,
    winner TEXT NOT NULL, -- 'attacker' or 'defender'
    troops_sent TEXT NOT NULL,
    troops_lost TEXT NOT NULL,
    loot TEXT,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
  );
`);

// Alliances
db.exec(`
  CREATE TABLE IF NOT EXISTS alliances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    tag TEXT UNIQUE NOT NULL,
    leader_id INTEGER NOT NULL REFERENCES players(id),
    created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
  );
`);

// Add alliance_id to players if not exists
try {
  db.exec('ALTER TABLE players ADD COLUMN alliance_id INTEGER REFERENCES alliances(id)');
} catch (e) {
  // Ignore if column exists
}

// Wilderness
db.exec(`
  CREATE TABLE IF NOT EXISTS wilderness (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    x INTEGER NOT NULL,
    y INTEGER NOT NULL,
    type TEXT NOT NULL, -- 'wood', 'clay', 'iron', 'crop'
    amount INTEGER NOT NULL DEFAULT 500,
    last_regenerated INTEGER DEFAULT (strftime('%s','now')),
    UNIQUE(x, y)
  );
`);

// Seed Wilderness if empty
const wildCount = db.prepare('SELECT COUNT(*) as c FROM wilderness').get().c;
if (wildCount === 0) {
  console.log('Seeding wilderness...');
  const types = ['wood', 'clay', 'iron', 'crop'];
  const insertWild = db.prepare('INSERT INTO wilderness (x, y, type) VALUES (?, ?, ?)');
  const checkVillage = db.prepare('SELECT 1 FROM villages WHERE x = ? AND y = ?');

  db.transaction(() => {
    // Attempt to fill ~15% of map
    for (let x = 0; x < config.mapSize; x++) {
      for (let y = 0; y < config.mapSize; y++) {
        if (checkVillage.get(x, y)) continue;
        if (Math.random() < 0.15) {
          const type = types[Math.floor(Math.random() * types.length)];
          insertWild.run(x, y, type);
        }
      }
    }
  })();
  console.log('Wilderness seeded.');
}

// Ensure every village has default building rows and production
const villages = db.prepare('SELECT id FROM villages').all();
const insertBuilding = db.prepare(`
  INSERT OR IGNORE INTO buildings (village_id, type, level) VALUES (?, ?, ?)
`);
const insertProduction = db.prepare(`
  INSERT OR IGNORE INTO production (village_id) VALUES (?)
`);
for (const v of villages) {
  ['main', 'barracks', 'warehouse', 'granary', 'rally_point'].forEach(t => insertBuilding.run(v.id, t, t === 'main' ? 1 : 0));
  insertProduction.run(v.id);
}

console.log('Database initialized at', dbPath);
db.close();
