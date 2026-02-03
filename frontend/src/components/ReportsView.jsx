import React, { useState, useEffect } from 'react';
import { getReports } from '../api';
import './ReportsView.css';

export default function ReportsView({ socket, myVillages = [] }) {
    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState(null);

    useEffect(() => {
        getReports().then(setReports).finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        if (!socket) return;
        const handler = (newReport) => {
            setReports(prev => {
                if (prev.some(r => r.id === newReport.id)) return prev;
                return [newReport, ...prev];
            });
        };
        socket.on('new_report', handler);
        return () => socket.off('new_report', handler);
    }, [socket]);

    const getContext = (r) => {
        // Am I the attacker?
        // r.attacker_village_id checks against my villages
        const amAttacker = myVillages.some(v => v.id === r.attacker_village_id);
        const amDefender = myVillages.some(v => v.id === r.defender_village_id);

        let outcome = 'neutral';
        if (r.winner === 'attacker') {
            if (amAttacker) outcome = 'win';
            else if (amDefender) outcome = 'loss';
        } else {
            // winner is defender
            if (amDefender) outcome = 'win';
            else if (amAttacker) outcome = 'loss';
        }

        return { amAttacker, amDefender, outcome };
    };

    if (loading) return <div>Loading reports...</div>;

    return (
        <div className="reports-view">
            {selected ? (
                <div className="report-detail">
                    <button className="back-btn" onClick={() => setSelected(null)}>← Back to List</button>
                    {(() => {
                        const { amAttacker, outcome } = getContext(selected);
                        const isWin = outcome === 'win';
                        return (
                            <div className={`report-card ${outcome}`}>
                                <div className="result-banner">
                                    <h1>{isWin ? '🏆 VICTORY' : '💀 DEFEAT'}</h1>
                                    <div className="banner-decoration"></div>
                                </div>
                                <p className="timestamp">{new Date(selected.created_at * 1000).toLocaleString()}</p>

                                <div className="battle-summary">
                                    <div className="side">
                                        <h3>{amAttacker ? 'You (Attacker)' : 'Enemy (Attacker)'}</h3>
                                        <p>Sent: {formatTroops(selected.troops_sent)}</p>
                                        <p className="lost">Lost: {formatTroops(selected.troops_lost)}</p>
                                    </div>
                                    <div className="vs">VS</div>
                                    <div className="side">
                                        <h3>{amAttacker ? 'Enemy (Defender)' : 'You (Defender)'}</h3>
                                        <p>Location: ({selected.defender_x}, {selected.defender_y})</p>
                                    </div>
                                </div>

                                <div className="result-narrative">
                                    {isWin
                                        ? "🔥 The village was destroyed and resources plundered!"
                                        : "🛡️ The defenders held their ground. Your army was wiped out."
                                    }
                                </div>

                                {isWin && (
                                    <div className="loot-section">
                                        <h3>Loot {amAttacker ? '(Stolen)' : '(Lost)'}</h3>
                                        {selected.loot ? (
                                            <div className="un-resources">
                                                {Object.entries(JSON.parse(selected.loot)).map(([k, v]) => (
                                                    v > 0 && <span key={k} className="res-badge">{k}: {v}</span>
                                                ))}
                                                {Object.values(JSON.parse(selected.loot)).every(v => v === 0) && <span>No loot exchanged.</span>}
                                            </div>
                                        ) : <span>None</span>}
                                    </div>
                                )}
                            </div>
                        );
                    })()}
                </div>
            ) : (
                <div className="reports-list">
                    <h3>Combat Reports</h3>
                    {reports.length === 0 && <p>No battles yet.</p>}
                    {reports.map(r => {
                        const { outcome } = getContext(r);
                        return (
                            <div key={r.id} className="report-item" onClick={() => setSelected(r)}>
                                <span className={`outcome ${outcome}`}>
                                    {outcome === 'win' ? '⚔️ Victory' : '💀 Defeat'}
                                </span>
                                <span className="location">vs Target ({r.defender_x}, {r.defender_y})</span>
                                <span className="time">{new Date(r.created_at * 1000).toLocaleTimeString()}</span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function formatTroops(json) {
    try {
        const obj = JSON.parse(json);
        const parts = Object.entries(obj).map(([k, v]) => `${v} ${k}`);
        return parts.length ? parts.join(', ') : 'None';
    } catch {
        return 'Error';
    }
}
