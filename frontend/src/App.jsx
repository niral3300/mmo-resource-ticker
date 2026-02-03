import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { getToken } from './api';
import Login from './pages/Login';
import Game from './pages/Game';

function App() {
  const [token, setToken] = useState(getToken());

  useEffect(() => {
    const t = localStorage.getItem('steppe_token');
    setToken(t);
  }, []);

  const onLogin = (t) => {
    if (t) localStorage.setItem('steppe_token', t);
    setToken(t);
  };

  const onLogout = () => {
    localStorage.removeItem('steppe_token');
    setToken(null);
  };

  return (
    <Routes>
      <Route path="/login" element={token ? <Navigate to="/" replace /> : <Login onLogin={onLogin} />} />
      <Route path="/" element={token ? <Game token={token} onLogout={onLogout} /> : <Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
