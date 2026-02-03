import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { config } from './config.js';
import authRoutes from './routes/auth.js';
import villageRoutes from './routes/villages.js';
import mapRoutes from './routes/map.js';
import allianceRoutes from './routes/alliances.js';
import reportsRoutes from './routes/reports.js';
import { runTick, setNotificationCallback } from './game/engine.js';
import { verifyToken } from './auth.js';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

app.get('/api', (_, res) => {
  res.json({ ok: true, message: 'Steppe Khanate API', endpoints: ['/api/auth', '/api/villages', '/api/map', '/api/config'] });
});
app.get('/', (_, res) => {
  res.json({ ok: true, message: 'Steppe Khanate API', docs: 'Use /api/auth, /api/villages, /api/map, /api/config' });
});

app.use('/api/auth', authRoutes);
app.use('/api/villages', villageRoutes);
app.use('/api/map', mapRoutes);
app.use('/api/alliances', allianceRoutes);
app.use('/api/reports', reportsRoutes);

app.get('/api/config', (_, res) => {
  res.json({
    mapSize: config.mapSize,
    tickIntervalMs: config.tickIntervalMs,
    buildingCosts: config.buildingCosts,
    troopCosts: config.troopCosts,
  });
});

let tickHandle;
function startTick() {
  runTick();
  tickHandle = setInterval(runTick, config.tickIntervalMs);
}
startTick();

const onlineUsers = new Map(); // userId -> socketId

io.on('connection', (socket) => {
  const token = socket.handshake.auth?.token;
  const user = verifyToken(token);

  if (user) {
    const userId = user.id;

    // Check if user is already online
    if (onlineUsers.has(userId)) {
      const oldSocketId = onlineUsers.get(userId);
      // Disconnect previous socket
      io.to(oldSocketId).emit('force_logout', { message: 'Logged in from another device' });
      io.sockets.sockets.get(oldSocketId)?.disconnect();
    }

    // Register new session
    onlineUsers.set(userId, socket.id);
    socket.join(`player:${userId}`);
    console.log(`User ${user.username} (${userId}) connected [${socket.id}]`);

    // Chat Events
    socket.on('join_chat', (room) => {
      // Validate room? (Global is always ok; Alliance needs check)
      if (room === 'global') {
        socket.join('global');
      } else if (room.startsWith('alliance:')) {
        // quick check if user is in this alliance? 
        // For Alpha, trust the client or check token claims if they had alliance_id.
        // Let's just allow it for now or check db.
        socket.join(room);
      }
    });

    socket.on('send_message', (data) => {
      // data: { room, text }
      const { room, text } = data;
      if (!text) return;

      const msg = {
        id: Date.now(),
        sender: user.username,
        text: text,
        timestamp: Date.now()
      };

      io.to(room).emit('chat_message', { room, ...msg });
    });

    socket.on('disconnect', () => {
      if (onlineUsers.get(userId) === socket.id) {
        onlineUsers.delete(userId);
        console.log(`User ${user.username} (${userId}) disconnected`);
      }
    });
  } else {
    socket.disconnect();
  }
});

export function broadcastToPlayer(playerId, event, data) {
  if (playerId === 'BROADCAST') {
    io.emit(event, data);
  } else {
    io.to(`player:${playerId}`).emit(event, data);
  }
}

setNotificationCallback(broadcastToPlayer);

httpServer.listen(config.port, () => {
  console.log(`Steppe Khanate backend on http://localhost:${config.port}`);
});
