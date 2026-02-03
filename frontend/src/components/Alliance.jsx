import React, { useState, useEffect } from 'react';
import { createAlliance, getAlliance, joinAlliance, leaveAlliance } from '../api';

export default function Alliance({ player, onRefresh }) {
    const [alliance, setAlliance] = useState(null);
    const [loading, setLoading] = useState(false);
    const [form, setForm] = useState({ name: '', tag: '' });
    const [joinId, setJoinId] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        if (player.alliance_id) {
            loadAlliance(player.alliance_id);
        } else {
            setAlliance(null);
        }
    }, [player.alliance_id]);

    const loadAlliance = async (id) => {
        setLoading(true);
        try {
            const data = await getAlliance(id);
            setAlliance(data);
        } catch (err) {
            setError('Failed to load alliance');
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        setError('');
        try {
            await createAlliance(form.name, form.tag);
            await onRefresh(); // Reload player to get new alliance_id
        } catch (err) {
            setError(err.message);
        }
    };

    const handleJoin = async (e) => {
        e.preventDefault();
        setError('');
        try {
            await joinAlliance(joinId);
            await onRefresh();
        } catch (err) {
            setError(err.message);
        }
    };

    const handleLeave = async () => {
        if (!window.confirm('Are you sure you want to leave?')) return;
        try {
            await leaveAlliance();
            await onRefresh();
        } catch (err) {
            setError(err.message);
        }
    };

    if (loading) return <div>Loading alliance...</div>;

    return (
        <div className="alliance-page">
            <h2>Alliance Command</h2>
            {error && <div className="toast-error">{error}</div>}

            {!player.alliance_id ? (
                <div className="alliance-actions">
                    <div className="alliance-create-form">
                        <h3>Form New Alliance</h3>
                        <form onSubmit={handleCreate}>
                            <label>
                                Name
                                <input
                                    value={form.name}
                                    onChange={e => setForm({ ...form, name: e.target.value })}
                                    placeholder="e.g. The Golden Horde"
                                    required
                                />
                            </label>
                            <label>
                                Tag (2-4 chars)
                                <input
                                    value={form.tag}
                                    onChange={e => setForm({ ...form, tag: e.target.value })}
                                    placeholder="e.g. HORDE"
                                    maxLength={4}
                                    required
                                />
                            </label>
                            <button type="submit" className="btn-create">Create Alliance</button>
                        </form>
                    </div>

                    <div className="alliance-join-form" style={{ marginTop: 20 }}>
                        <h3>Join Existing</h3>
                        <form onSubmit={handleJoin}>
                            <label>
                                Alliance ID (ask a friend)
                                <input
                                    value={joinId}
                                    onChange={e => setJoinId(e.target.value)}
                                    placeholder="Alliance ID number"
                                    required
                                />
                            </label>
                            <button type="submit" className="btn-join">Join</button>
                        </form>
                    </div>
                </div>
            ) : (
                <div className="alliance-dashboard">
                    {alliance && (
                        <>
                            <h3>[{alliance.tag}] {alliance.name}</h3>
                            <p>Leader ID: {alliance.leader_id}</p>

                            <h4>Members ({alliance.members?.length})</h4>
                            <ul className="members-list">
                                {alliance.members?.map(m => (
                                    <li key={m.id} className="member-item">
                                        <strong>{m.username}</strong> ({m.tribe})
                                        {m.id === alliance.leader_id && ' 👑'}
                                    </li>
                                ))}
                            </ul>

                            <button className="btn-leave" onClick={handleLeave}>Leave Alliance</button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
