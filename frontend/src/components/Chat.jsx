import React, { useState, useEffect, useRef } from 'react';
import { getMe } from '../api';
import './Chat.css';

export default function Chat({ socket, player }) {
    const [isOpen, setIsOpen] = useState(false);
    const [currentRoom, setCurrentRoom] = useState('global'); // 'global' or 'alliance:{id}'
    const [messages, setMessages] = useState({ global: [], alliance: [] });
    const [inputText, setInputText] = useState('');
    const messagesEndRef = useRef(null);

    // Auto-scroll
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, isOpen, currentRoom]);

    // Initial Join
    useEffect(() => {
        if (!socket || !player) return;

        // Join global
        socket.emit('join_chat', 'global');

        // Join alliance if exists
        if (player.alliance_id) {
            socket.emit('join_chat', `alliance:${player.alliance_id}`);
        }

        const handler = (msg) => {
            // msg: { room, sender, text, timestamp, id }
            const type = msg.room === 'global' ? 'global' : 'alliance';
            setMessages(prev => ({
                ...prev,
                [type]: [...prev[type], msg].slice(-50) // Keep last 50
            }));
        };

        const historyHandler = (data) => {
            // data: { room, messages }
            const type = data.room === 'global' ? 'global' : 'alliance';
            setMessages(prev => ({
                ...prev,
                [type]: data.messages
            }));
        };

        socket.on('chat_message', handler);
        socket.on('chat_history', historyHandler);

        return () => {
            socket.off('chat_message', handler);
            socket.off('chat_history', historyHandler);
        };
    }, [socket, player]);

    const handleSend = (e) => {
        e.preventDefault();
        if (!inputText.trim() || !socket) return;

        // Determine room ID
        let room = 'global';
        if (currentRoom === 'alliance') {
            if (!player?.alliance_id) {
                alert('You are not in an alliance!');
                return;
            }
            room = `alliance:${player.alliance_id}`;
        }

        socket.emit('send_message', { room, text: inputText.trim() });
        setInputText('');
    };

    const activeMessages = messages[currentRoom === 'alliance' ? 'alliance' : 'global'] || [];

    if (!isOpen) {
        return (
            <div className="chat-minimized" onClick={() => setIsOpen(true)}>
                💬 Chat
            </div>
        );
    }

    return (
        <div className="chat-window">
            <div className="chat-header">
                <div className="chat-tabs">
                    <button
                        className={currentRoom === 'global' ? 'active' : ''}
                        onClick={() => setCurrentRoom('global')}
                    >
                        Global
                    </button>
                    <button
                        className={currentRoom === 'alliance' ? 'active' : ''}
                        onClick={() => setCurrentRoom('alliance')}
                        disabled={!player?.alliance_id}
                        title={!player?.alliance_id ? "Join an alliance first" : ""}
                    >
                        Alliance
                    </button>
                </div>
                <button className="close-btn" onClick={() => setIsOpen(false)}>➖</button>
            </div>

            <div className="chat-body">
                {activeMessages.length === 0 && <div className="chat-empty">No messages yet.</div>}
                {activeMessages.map(m => (
                    <div key={m.id} className={`chat-msg ${m.sender === player.username ? 'me' : ''}`}>
                        <span className="sender">{m.sender} <small>[{m.userId}]</small>:</span>
                        <span className="text">{m.text}</span>
                    </div>
                ))}
                <div ref={messagesEndRef} />
            </div>

            <form className="chat-input" onSubmit={handleSend}>
                <input
                    type="text"
                    value={inputText}
                    onChange={e => setInputText(e.target.value)}
                    placeholder={`Message ${currentRoom}...`}
                />
                <button type="submit">Send</button>
            </form>
        </div>
    );
}
