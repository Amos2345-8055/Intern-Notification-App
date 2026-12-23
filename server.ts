import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import {Server as SocketIOServer} from 'socket.io';
import {verifyToken} from './server/auth.ts';
import {PORT} from './server/config.ts';
import {setSocketServer} from './server/notifier.ts';
import {announcementsRouter} from './server/routes/announcements.ts';
import {authRouter} from './server/routes/auth.ts';
import {dashboardRouter} from './server/routes/dashboard.ts';
import {filesRouter} from './server/routes/files.ts';
import {internsRouter} from './server/routes/interns.ts';
import {invitationsRouter} from './server/routes/invitations.ts';
import {notificationsRouter} from './server/routes/notifications.ts';
import {tasksRouter} from './server/routes/tasks.ts';
import {startDeadlineScheduler} from './server/scheduler.ts';
import {connectDatabase, db} from './server/store.ts';

async function bootstrap(): Promise<void> {
  await connectDatabase();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '1mb'}));
  app.use(express.urlencoded({extended: false}));

  // API Routes
  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  app.use('/api/auth', authRouter);
  app.use('/api/interns', internsRouter);
  app.use('/api/invitations', invitationsRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/files', filesRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/announcements', announcementsRouter);

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'API endpoint not found'});
  });

  const server = http.createServer(app);

  // Attach Socket.io to same HTTP server (same-origin, JWT-authenticated)
  const io = new SocketIOServer(server, {
    path: '/socket.io',
    cors: {
      origin: false,
    },
  });

  io.use(async (socket, next) => {
    const token =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : null;
    if (!token) {
      next(new Error('Authentication required'));
      return;
    }
    const payload = verifyToken(token);
    if (!payload) {
      next(new Error('Invalid session token'));
      return;
    }
    const user = await db.users.findById(payload.sub);
    if (!user || !user.isActive) {
      next(new Error('Account inactive'));
      return;
    }
    socket.data.userId = user._id;
    socket.data.role = user.role;
    next();
  });

  io.on('connection', async (socket) => {
    const userId = String(socket.data.userId);
    const role = String(socket.data.role);
    socket.join(`user:${userId}`);
    socket.join(`role:${role}`);

    const notifications = await db.notifications.listByRecipient(userId);
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    socket.emit('notifications:sync', {unreadCount});
  });

  setSocketServer(io);
  startDeadlineScheduler();

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.resolve(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Cadence server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
