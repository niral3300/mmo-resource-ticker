import React, { useState } from 'react';
import { attack } from '../api';
import './MapView.css';

export default function MapView({ mapData, centerVillage, myVillages = [], onRefresh }) {
  const [selectedTile, setSelectedTile] = useState(null);
  const [troopsInput, setTroopsInput] = useState({ scout: 0, raider: 0, rider: 0 });
  const [attackStatus, setAttackStatus] = useState('');

  if (!mapData?.tiles) {
    return (
      <div className="map-view">
        <div className="map-loading">
          <div className="map-loading-spinner" />
          <p>Loading map…</p>
        </div>
      </div>
    );
  }

  const { tiles, x1, x2, y1, y2 } = mapData;
  const w = (x2 - x1) + 1;
  const h = (y2 - y1) + 1;
  const tileMap = {};
  for (const t of tiles) {
    tileMap[`${t.x},${t.y}`] = t;
  }

  const isMine = (x, y) => myVillages.some(v => v.x === x && v.y === y);

  const handleTileClick = (tile, x, y) => {
    setSelectedTile({ tile, x, y, mine: isMine(x, y) });
    setAttackStatus('');
    setTroopsInput({ scout: 0, raider: 0, rider: 0 });
  };

  const handleAttack = async () => {
    if (!centerVillage || !selectedTile) return;
    setAttackStatus('Sending...');
    try {
      await attack(centerVillage.id, selectedTile.x, selectedTile.y, troopsInput);
      setAttackStatus('Attack sent! Arrival in 30s.');
      setSelectedTile(null); // Close modal on success
      setTimeout(() => setAttackStatus(''), 3000);
    } catch (err) {
      setAttackStatus('Error: ' + err.message);
    }
  };

  return (
    <div className="map-view">
      <header className="map-header">
        <div className="map-header-left">
          <h2 className="map-title">World Map</h2>
          <span className="map-coords">
            Center ({centerVillage?.x ?? '—'}, {centerVillage?.y ?? '—'}) · View {x1}–{x2} × {y1}–{y2}
          </span>
        </div>
        <div className="map-header-right">
          <div className="map-legend">
            <span className="map-legend-item empty">Steppe</span>
            <span className="map-legend-item village">Settlement</span>
            <span className="map-legend-item mine">Your Khanate</span>
          </div>
          <button type="button" className="btn-refresh" onClick={onRefresh}>
            Refresh
          </button>
        </div>
      </header>

      {/* Attack Status Toast */}
      {attackStatus && <div className="map-toast">{attackStatus}</div>}

      <div className="map-frame">
        <div
          className="map-grid"
          style={{
            gridTemplateColumns: `repeat(${w}, 80px)`,
            gridTemplateRows: `repeat(${h}, 80px)`,
          }}
        >
          {Array.from({ length: h }, (_, dy) =>
            Array.from({ length: w }, (_, dx) => {
              const x = x1 + dx;
              const y = y1 + dy;
              const key = `${x},${y}`;
              const tile = tileMap[key];
              const mine = isMine(x, y);
              return (
                <div
                  key={key}
                  className={`map-cell ${tile ? 'has-village' : 'empty'} ${mine ? 'mine' : ''} ${selectedTile?.x === x && selectedTile?.y === y ? 'selected' : ''}`}
                  title={tile ? `${tile.name} — ${tile.username}` : `(${x}, ${y}) Empty`}
                >
                  {/* Cell Content */}
                  {tile ? (
                    tile.map_type === 'wilderness' ? (
                      <div className="map-wilderness" onClick={(e) => handleTileClick(tile, x, y, e)}>
                        <div className="wilderness-icon">
                          {tile.type === 'wood' && '🌲'}
                          {tile.type === 'clay' && '🧱'}
                          {tile.type === 'iron' && '🏔️'}
                          {tile.type === 'crop' && '🌴'}
                        </div>
                        <span className="map-wild-label">Oasis</span>
                      </div>
                    ) : (
                      <div className="map-village" onClick={(e) => handleTileClick(tile, x, y, e)}>
                        <div className={`map-house ${mine ? 'mine' : 'enemy'}`}>
                          <span className="map-house-flag" style={{ display: mine ? 'block' : 'none' }} />
                        </div>
                        <span className="map-village-name">
                          {tile.tag ? `[${tile.tag}] ` : ''}
                          {tile.username?.slice(0, 8)} <span className="vid">[{tile.id}]</span>
                        </span>
                      </div>
                    )
                  ) : (
                    <div className="map-empty" onClick={(e) => handleTileClick(null, x, y, e)} />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Tile Interaction Modal */}
      {selectedTile && (
        <div className="modal-overlay" onClick={() => setSelectedTile(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>{selectedTile.tile ? selectedTile.tile.name : `Wilderness (${selectedTile.x}, ${selectedTile.y})`}</h3>
            <p className="modal-owner">
              Owner: <strong>{selectedTile.tile ? selectedTile.tile.username : 'Nature'}</strong>
            </p>

            {!selectedTile.mine && selectedTile.tile && (
              <div className="attack-form">
                <h4>Send Attack</h4>
                <div className="troop-inputs">
                  <label>
                    <span>Scout</span>
                    <input
                      type="number" min="0"
                      value={troopsInput.scout}
                      onChange={e => setTroopsInput({ ...troopsInput, scout: parseInt(e.target.value) || 0 })}
                    />
                  </label>
                  <label>
                    <span>Raider</span>
                    <input
                      type="number" min="0"
                      value={troopsInput.raider}
                      onChange={e => setTroopsInput({ ...troopsInput, raider: parseInt(e.target.value) || 0 })}
                    />
                  </label>
                  <label>
                    <span>Rider</span>
                    <input
                      type="number" min="0"
                      value={troopsInput.rider}
                      onChange={e => setTroopsInput({ ...troopsInput, rider: parseInt(e.target.value) || 0 })}
                    />
                  </label>
                </div>
                <button className="btn-attack" onClick={handleAttack}>
                  ⚔️ March
                </button>
              </div>
            )}

            {selectedTile.mine && (
              <p className="modal-hint">This is one of your villages.</p>
            )}

            {!selectedTile.tile && <p>Empty steppe. Nothing to do here yet.</p>}

            <button className="btn-close" onClick={() => setSelectedTile(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
