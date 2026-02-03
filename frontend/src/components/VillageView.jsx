import React, { useState, useEffect } from 'react';
import { build, train, getMovements } from '../api';
import './VillageView.css';

const BUILDING_NAMES = { main: 'Main Building', barracks: 'Barracks', warehouse: 'Warehouse', granary: 'Granary', rally_point: 'Rally Point' };
const TROOP_NAMES = { scout: 'Scout', raider: 'Raider', rider: 'Rider' };
const RES_ICONS = { wood: '🪵', clay: '🧱', iron: '⚙️', crop: '🌾' };

export default function VillageView({ village, config, onUpdate, onRefresh }) {
  const [building, setBuilding] = useState(null);
  const [training, setTraining] = useState(null);
  const [error, setError] = useState('');
  const [movements, setMovements] = useState({ outgoing: [], incoming: [], returning: [] });

  const buildings = village.buildings || {};
  const production = village.production || {};
  const buildingQueue = village.buildingQueue || [];
  const troopQueue = village.troopQueue || [];
  const troops = village.troops || {};
  const costs = config?.buildingCosts || {};
  const troopCosts = config?.troopCosts || {};

  useEffect(() => {
    if (village.id) {
      loadMovements();
      const interval = setInterval(loadMovements, 2000); // Polling for movements
      return () => clearInterval(interval);
    }
  }, [village.id]);

  const loadMovements = async () => {
    try {
      const moves = await getMovements(village.id);
      setMovements(moves);
    } catch (e) {
      console.error('Failed to load movements', e);
    }
  };

  const handleBuild = async (type) => {
    setError('');
    setBuilding(type);
    try {
      await build(village.id, type);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBuilding(null);
    }
  };

  const handleTrain = async (type, count) => {
    setError('');
    setTraining(type);
    try {
      await train(village.id, type, Number(count) || 1);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setTraining(null);
    }
  };

  const nextInQueue = buildingQueue[0];
  const nextTroopInQueue = troopQueue[0];

  const formatTime = (ts) => Math.max(0, ts - Math.floor(Date.now() / 1000)) + 's';

  return (
    <div className="village-view">
      {/* Top HUD: Resources */}
      <div className="hud-top">
        <div className="resource-bar">
          <div className="res-item wood">
            <span className="res-icon">{RES_ICONS.wood}</span>
            <div className="res-val">
              <span className="current">{Math.floor(village.wood)}</span>
              <span className="cap">/{village.warehouse_cap}</span>
              <div className="res-prod">+{production.wood_h}/h</div>
            </div>
            <div className="res-fill" style={{ width: `${Math.min(100, (village.wood / village.warehouse_cap) * 100)}%` }}></div>
          </div>
          <div className="res-item clay">
            <span className="res-icon">{RES_ICONS.clay}</span>
            <div className="res-val">
              <span className="current">{Math.floor(village.clay)}</span>
              <span className="cap">/{village.warehouse_cap}</span>
              <div className="res-prod">+{production.clay_h}/h</div>
            </div>
            <div className="res-fill" style={{ width: `${Math.min(100, (village.clay / village.warehouse_cap) * 100)}%` }}></div>
          </div>
          <div className="res-item iron">
            <span className="res-icon">{RES_ICONS.iron}</span>
            <div className="res-val">
              <span className="current">{Math.floor(village.iron)}</span>
              <span className="cap">/{village.warehouse_cap}</span>
              <div className="res-prod">+{production.iron_h}/h</div>
            </div>
            <div className="res-fill" style={{ width: `${Math.min(100, (village.iron / village.warehouse_cap) * 100)}%` }}></div>
          </div>
          <div className="res-item crop">
            <span className="res-icon">{RES_ICONS.crop}</span>
            <div className="res-val">
              <span className="current">{Math.floor(village.crop)}</span>
              <span className="cap">/{village.granary_cap}</span>
              <div className="res-prod">+{production.crop_h}/h</div>
            </div>
            <div className="res-fill" style={{ width: `${Math.min(100, (village.crop / village.granary_cap) * 100)}%` }}></div>
          </div>

          <button className="btn-refresh" onClick={onRefresh}>
            ↻
          </button>
        </div>

        {/* Troops Panel */}
        <div className="troops-panel">
          {Object.keys(troopCosts).map(type => (
            <div key={type} className="troop-slot" title={TROOP_NAMES[type]}>
              <span className="troop-icon">{type[0].toUpperCase()}</span>
              <span className="troop-count">{troops[type] || 0}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Main Game Area: Isometric Buildings */}
      <div className="game-area">
        <div className="isometric-grid">
          {Object.entries(costs).map(([type, cost], index) => {
            const level = buildings[type] ?? 0;
            const inProgress = buildingQueue.some((q) => q.type === type);
            const busy = buildingQueue.length > 0 && !inProgress;

            // Assign fixed positions for demo (in a real game this would be dynamic)
            // We map index 0-4 to grid coordinates
            const positions = [
              { r: 2, c: 2 }, // main
              { r: 1, c: 3 }, // barracks
              { r: 3, c: 1 }, // warehouse
              { r: 1, c: 1 }, // granary
              { r: 3, c: 3 }, // rally_point
            ];
            const pos = positions[index] || { r: 0, c: 0 };

            return (
              <div
                key={type}
                className={`iso-building building-${type} ${level === 0 ? 'not-built' : ''}`}
                style={{ '--r': pos.r, '--c': pos.c }}
              >
                <div className="building-sprite">
                  <div className="wall wall-left"></div>
                  <div className="wall wall-right"></div>
                  <div className="roof"></div>
                  <div className="building-label">{BUILDING_NAMES[type]} Lv.{level}</div>
                </div>

                <div className="building-actions">
                  <button
                    type="button"
                    className="btn-upgrade"
                    disabled={busy || building !== null}
                    onClick={() => handleBuild(type)}
                  >
                    {building === type ? '…' : 'Upgrade'}
                  </button>
                  {/* Show Train UI only for Barracks */}
                  {type === 'barracks' && level > 0 && (
                    <div className="barracks-train-ui">
                      {Object.entries(troopCosts).map(([tType]) => (
                        <button key={tType} className="btn-mini-train" onClick={(e) => {
                          e.stopPropagation();
                          handleTrain(tType, 1);
                        }} disabled={training !== null}>
                          +{tType[0].toUpperCase()}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Active Queue Indicators (Floating) */}
        {buildingQueue.length > 0 && (
          <div className="floating-queue">
            Construction: {BUILDING_NAMES[nextInQueue?.type]} Lv.{nextInQueue?.target_level}
            <div className="timer">
              {nextInQueue?.finishes_at && (
                <span>{Math.max(0, nextInQueue.finishes_at - Math.floor(Date.now() / 1000))}s</span>
              )}
            </div>
          </div>
        )}

        {/* Movements Panel */}
        <div className="movements-container">
          {movements.incoming.length > 0 && (
            <div className="movements-block incoming">
              <h4>⚔️ Incoming Attacks ({movements.incoming.length})</h4>
              {movements.incoming.map(m => (
                <div key={m.id} className="movement-row">
                  <span>From ({m.from_village_id})</span>
                  <span className="timer">{formatTime(m.arrives_at)}</span>
                </div>
              ))}
            </div>
          )}
          {movements.outgoing.length > 0 && (
            <div className="movements-block outgoing">
              <h4>➜ Outgoing Troops ({movements.outgoing.length})</h4>
              {movements.outgoing.map(m => (
                <div key={m.id} className="movement-row">
                  <span>To ({m.to_x}, {m.to_y})</span>
                  <span className="timer">{formatTime(m.arrives_at)}</span>
                </div>
              ))}
            </div>
          )}
          {movements.returning.length > 0 && (
            <div className="movements-block returning">
              <h4>↩ Returning Troops ({movements.returning.length})</h4>
              {movements.returning.map(m => (
                <div key={m.id} className="movement-row">
                  <span>Home in</span>
                  <span className="timer">{formatTime(m.return_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {error && <div className="toast-error">{error}</div>}
    </div>
  );
}
