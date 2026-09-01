/**
 * CivicConnect AI — backend server entry point.
 *
 * Boots Express, Socket.IO, connects MongoDB, starts the queue worker,
 * and serves the API defined in CONTRACT.md §4.
 */
import 'dotenv/config';
import { createServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import config from './config/index.js';
import { connectDatabase } from './config/database.js';
import { initSocket } from './socket/index.js';
import { initPipeline, setIO } from './queue/pipeline.js';
import { initQueue } from './queue/queueManager.js';
import { generalLimiter } from './middleware/rateLimiter.js';
import { healthHandler } from './routes/meta.js';

// Route modules
import authRoutes from './routes/auth.js';
import complaintRoutes from './routes/complaints.js';
import communityRoutes from './routes/community.js';
import notificationRoutes from './routes/notifications.js';
import officerRoutes from './routes/officer.js';
import adminRoutes from './routes/admin.js';
import departmentRoutes from './routes/departments.js';
import metaRoutes from './routes/meta.js';

const cfg = config();
const app = express();
const server = createServer(app);

/* ------------------------------------------------------------ middleware */
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: cfg.clientUrl,
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Serve local uploads as static files.
if (cfg.storageDriver === 'local') {
  const uploadsDir = path.resolve(cfg.uploadDir);
  app.use('/uploads', express.static(uploadsDir));
}

app.use('/api', generalLimiter);

/* --------------------------------------------------------------- routes */
// Health — outside /api per CONTRACT §4.
app.get('/health', healthHandler);

// AUTH
app.use('/api/auth', authRoutes);

// COMPLAINTS (citizen)
app.use('/api/complaints', complaintRoutes);

// COMMUNITY (upvotes + comments — mounted under /api/complaints/:id)
app.use('/api/complaints', communityRoutes);

// NOTIFICATIONS
app.use('/api/notifications', notificationRoutes);

// OFFICER
app.use('/api/officer', officerRoutes);

// ADMIN
app.use('/api/admin', adminRoutes);

// DEPARTMENTS (public, authed)
app.use('/api/departments', departmentRoutes);

// META
app.use('/api/meta', metaRoutes);

/* ------------------------------------------------- error fallback */
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: { message: 'Route not found', code: 'NOT_FOUND' },
  });
});

// Global error handler.
app.use((err, _req, res, _next) => {
  console.error('[server] Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: { message: 'Internal server error', code: 'INTERNAL' },
  });
});

/* ------------------------------------------------------------ boot */
async function boot() {
  // 1. Connect to MongoDB
  await connectDatabase();

  // 2. Initialize Socket.IO
  const io = initSocket(server);
  app.set('io', io);

  // 3. Wire the pipeline to Socket.IO
  setIO(io);

  // 4. Initialize queue + pipeline worker
  initPipeline();
  await initQueue();

  // 5. Start listening
  server.listen(cfg.port, () => {
    console.log(`
╔══════════════════════════════════════════════╗
║   CivicConnect AI — Backend                  ║
║   Port:    ${String(cfg.port).padEnd(34)}║
║   Env:     ${String(cfg.nodeEnv).padEnd(34)}║
║   Queue:   ${String(cfg.queueDriver).padEnd(34)}║
║   Storage: ${String(cfg.storageDriver).padEnd(34)}║
║   ML:      ${String(cfg.mlEnabled ? 'enabled' : 'disabled (rule-based)').padEnd(34)}║
╚══════════════════════════════════════════════╝
    `);
  });
}

boot().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});

export default app;
