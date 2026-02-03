import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { getVillages, getMap, getConfig, getMe, getToken } from '../api';
import VillageView from '../components/VillageView';
import MapView from '../components/MapView';
import Alliance from '../components/Alliance';
import ReportsView from '../components/ReportsView';
import './Game.css';

import Chat from '../components/Chat';

export default function Game({ token, onLogout }) {
  const [villages, setVillages] = useState([]);
  const [player, setPlayer] = useState(null);
  const [selectedVillage, setSelectedVillage] = useState(null);
  const [mapData, setMapData] = useState(null);
  const [config, setConfig] = useState(null);
  const [tab, setTab] = useState('village');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [socket, setSocket] = useState(null);
  const [toasts, setToasts] = useState([]);

  // Toast Helper
  const removeToast = (id) => setToasts(prev => prev.filter(t => t.id !== id));

  const addToast = (msg, type = 'info') => {
    setToasts(prev => {
      // Prevent duplicates
      if (prev.some(t => t.msg === msg)) return prev;

      const id = Date.now();
      // Auto-remove after 5s
      setTimeout(() => removeToast(id), 5000);
      return [...prev, { id, msg, type }];
    });
  };

  // Socket setup
  useEffect(() => {
    if (!token) return;
    const s = io('/', { auth: { token } });
    setSocket(s);

    s.on('force_logout', (data) => {
      alert(data.message || 'You have been logged out.');
      onLogout();
    });

    // Alert listeners
    s.on('alert', (data) => {
      // data: { type, text }
      addToast(data.text, 'warning');
    });

    s.on('new_report', (data) => {
      // data: report object
      const isWin = data.winner === 'attacker'; // simplistic logic, improved below
      // Actually, let's just use generic text, or try to be smart?
      // Let's just say "New Battle Report Received"
      addToast('⚔️ New Battle Report Received!', 'info');
    });

    s.on('map_update', (tile) => {
      // tile: { x, y, ... }
      setMapData(prev => {
        if (!prev) return prev;
        // Check if visible
        if (tile.x >= prev.x1 && tile.x <= prev.x2 && tile.y >= prev.y1 && tile.y <= prev.y2) {
          // Replace/Add tile
          const newTiles = [...prev.tiles.filter(t => t.x !== tile.x || t.y !== tile.y), tile];
          return { ...prev, tiles: newTiles };
        }
        return prev;
      });
    });

    return () => {
      s.disconnect();
    };
  }, [token, onLogout]);

  const refresh = async () => {
    try {
      setError('');
      const [vList, cfg, me] = await Promise.all([getVillages(), getConfig(), getMe()]);
      setVillages(vList);
      setConfig(cfg);
      setPlayer(me);
      if (vList.length && !selectedVillage) setSelectedVillage(vList[0]);
      if (vList.length && selectedVillage) {
        const current = vList.find((v) => v.id === selectedVillage.id);
        if (current) setSelectedVillage(current);
      }
      if (vList.length && tab === 'map') {
        const v = selectedVillage || vList[0];
        const map = await getMap(v.x, v.y);
        setMapData(map);
      }
    } catch (err) {
      setError(err.message || 'Failed to load');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, [token]);

  // Poll villages every 5s (game tick) + sync map if needed
  useEffect(() => {
    if (!token || !villages.length) return;
    const intervalMs = (config && config.tickIntervalMs) ? config.tickIntervalMs : 5000;
    const id = setInterval(refresh, intervalMs);
    return () => clearInterval(id);
  }, [token, villages.length, config?.tickIntervalMs]);

  useEffect(() => {
    if (!selectedVillage || tab !== 'map') return;
    getMap(selectedVillage.x, selectedVillage.y).then(setMapData).catch(() => setMapData(null));
  }, [selectedVillage?.id, tab]);

  const onVillageChange = (updated) => {
    setVillages((prev) => prev.map((v) => (v.id === updated.id ? { ...v, ...updated } : v)));
    if (selectedVillage?.id === updated.id) setSelectedVillage((v) => (v?.id === updated.id ? { ...v, ...updated } : v));
  };

  if (loading) return <div className="game-loading">Loading your khanate…</div>;
  if (error && !villages.length) return <div className="game-error">{error} <button onClick={refresh}>Retry</button></div>;

  const currentVillage = selectedVillage || villages[0];

  return (
    <div className="game-layout">
      {/* Toasts Container */}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            {t.msg}
          </div>
        ))}
      </div>

      <header className="game-header">
        <h1>Steppe Khanate</h1>
        <div className="game-header-right">
          <select
            value={currentVillage?.id ?? ''}
            onChange={(e) => setSelectedVillage(villages.find((v) => v.id === Number(e.target.value)))}
          >
            {villages.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
          <button type="button" className="btn-logout" onClick={onLogout}>Logout</button>
        </div>
      </header>
      <nav className="game-tabs">
        <button type="button" className={tab === 'village' ? 'active' : ''} onClick={() => setTab('village')}>Village</button>
        <button type="button" className={tab === 'map' ? 'active' : ''} onClick={() => setTab('map')}>Map</button>
        <button type="button" className={tab === 'alliance' ? 'active' : ''} onClick={() => setTab('alliance')}>Alliance</button>
        <button type="button" className={tab === 'reports' ? 'active' : ''} onClick={() => setTab('reports')}>Reports</button>
      </nav>
      <main className="game-main">
        {tab === 'village' && currentVillage && (
          <VillageView
            village={currentVillage}
            config={config}
            onUpdate={onVillageChange}
            onRefresh={refresh}
          />
        )}
        {tab === 'map' && (
          <MapView
            mapData={mapData}
            centerVillage={currentVillage}
            myVillages={villages}
            onRefresh={refresh}
          />
        )}
        {tab === 'alliance' && player && (
          <Alliance
            player={player}
            onRefresh={refresh}
          />
        )}
        {tab === 'reports' && <ReportsView socket={socket} myVillages={villages} />}
      </main>

      {/* Chat Overlay */}
      <Chat socket={socket} player={player} />
    </div>
  );
}
