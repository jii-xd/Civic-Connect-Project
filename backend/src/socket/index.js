/**
 * Socket.IO setup — JWT auth, room authorization, typing relay, presence.
 * Implements CONTRACT.md §5.
 */
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import config from '../config/index.js';
import User from '../models/User.js';

const cfg = config();

/** Track who's viewing which complaint for presence:update events. */
const presenceMap = new Map(); // complaintId → Set<userId>

export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: cfg.clientUrl,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 15000,
  });

  /* --------------------------------------------------------------- auth */
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));

      const decoded = jwt.verify(token, cfg.jwtSecret);
      const user = await User.findById(decoded.id).select('name role department').lean();
      if (!user) return next(new Error('User not found'));

      socket.user = {
        id: String(user._id),
        name: user.name,
        role: user.role,
        departmentId: user.department ? String(user.department) : null,
      };

      return next();
    } catch (err) {
      return next(new Error('Invalid token'));
    }
  });

  /* ------------------------------------------------------------- connect */
  io.on('connection', (socket) => {
    const { user } = socket;

    // Auto-join the user's personal room.
    socket.join(`user:${user.id}`);

    /* -------------------------------------------------------- join room */
    socket.on('join', ({ room }, ack) => {
      if (!room) return ack?.({ error: 'Room name required' });

      // Authorization per CONTRACT.md §5
      if (room.startsWith('user:')) {
        if (room !== `user:${user.id}`) return ack?.({ error: 'Forbidden' });
      } else if (room.startsWith('department:')) {
        const deptId = room.split(':')[1];
        if (user.role === 'CITIZEN') return ack?.({ error: 'Forbidden' });
        if (user.role === 'OFFICER' && user.departmentId !== deptId) {
          return ack?.({ error: 'Forbidden' });
        }
      } else if (room === 'admin:metrics') {
        if (user.role !== 'ADMIN') return ack?.({ error: 'Forbidden' });
      }
      // complaint:* and locality:* are open to any authenticated user.

      socket.join(room);

      // Track presence for complaint rooms.
      if (room.startsWith('complaint:')) {
        const complaintId = room.split(':')[1];
        if (!presenceMap.has(complaintId)) presenceMap.set(complaintId, new Set());
        presenceMap.get(complaintId).add(user.id);
        io.to(room).emit('presence:update', {
          complaintId,
          viewers: Array.from(presenceMap.get(complaintId)),
        });
      }

      return ack?.({ ok: true });
    });

    /* ------------------------------------------------------- leave room */
    socket.on('leave', ({ room }) => {
      if (!room) return;
      socket.leave(room);

      if (room.startsWith('complaint:')) {
        const complaintId = room.split(':')[1];
        const viewers = presenceMap.get(complaintId);
        if (viewers) {
          viewers.delete(user.id);
          if (viewers.size === 0) presenceMap.delete(complaintId);
          io.to(room).emit('presence:update', {
            complaintId,
            viewers: Array.from(viewers || []),
          });
        }
      }
    });

    /* ----------------------------------------------------------- typing */
    socket.on('typing', ({ complaintId }) => {
      if (complaintId) {
        socket.to(`complaint:${complaintId}`).emit('comment:typing', {
          complaintId,
          userId: user.id,
          name: user.name,
        });
      }
    });

    /* ------------------------------------------------------- disconnect */
    socket.on('disconnect', () => {
      // Clean up presence for all complaint rooms this user was in.
      for (const [complaintId, viewers] of presenceMap) {
        if (viewers.has(user.id)) {
          viewers.delete(user.id);
          if (viewers.size === 0) {
            presenceMap.delete(complaintId);
          }
          io.to(`complaint:${complaintId}`).emit('presence:update', {
            complaintId,
            viewers: Array.from(viewers),
          });
        }
      }
    });
  });

  return io;
}
