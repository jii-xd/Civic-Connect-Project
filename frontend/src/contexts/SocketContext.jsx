/* eslint-disable react-refresh/only-export-components -- provider and hook ship together */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';

import { API_ORIGIN } from '../api/client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || API_ORIGIN || (typeof window !== 'undefined' ? window.location.origin : '');

export const CONNECTION = {
  IDLE: 'idle',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  RECONNECTING: 'reconnecting',
  DISCONNECTED: 'disconnected',
};

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [status, setStatus] = useState(CONNECTION.IDLE);
  const [lastError, setLastError] = useState(null);

  /**
   * Rooms are reference counted: two components can watch the same complaint
   * room and the first unmount must not tear the room out from under the other.
   */
  const roomCounts = useRef(new Map());
  const socketRef = useRef(null);

  useEffect(() => {
    if (!token || !isAuthenticated) {
      setStatus(CONNECTION.IDLE);
      return undefined;
    }

    setStatus(CONNECTION.CONNECTING);
    const instance = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 700,
      reconnectionDelayMax: 8000,
      timeout: 12000,
    });

    socketRef.current = instance;
    setSocket(instance);

    function onConnect() {
      setStatus(CONNECTION.CONNECTED);
      setLastError(null);
      // Re-enter every room we were watching before the drop.
      for (const room of roomCounts.current.keys()) {
        instance.emit('join', { room });
      }
    }
    function onDisconnect() {
      setStatus(CONNECTION.DISCONNECTED);
    }
    function onConnectError(error) {
      setStatus(CONNECTION.RECONNECTING);
      setLastError(error?.message || 'Live updates are unavailable');
    }
    function onReconnectAttempt() {
      setStatus(CONNECTION.RECONNECTING);
    }

    instance.on('connect', onConnect);
    instance.on('disconnect', onDisconnect);
    instance.on('connect_error', onConnectError);
    instance.io.on('reconnect_attempt', onReconnectAttempt);

    return () => {
      instance.off('connect', onConnect);
      instance.off('disconnect', onDisconnect);
      instance.off('connect_error', onConnectError);
      instance.io.off('reconnect_attempt', onReconnectAttempt);
      instance.removeAllListeners();
      instance.disconnect();
      socketRef.current = null;
      roomCounts.current.clear();
      setSocket(null);
      setStatus(CONNECTION.IDLE);
    };
  }, [token, isAuthenticated]);

  /** Join a room, or bump its reference count if already joined. */
  const joinRoom = useCallback((room) => {
    if (!room) return;
    const counts = roomCounts.current;
    const next = (counts.get(room) || 0) + 1;
    counts.set(room, next);
    if (next === 1) socketRef.current?.emit('join', { room });
  }, []);

  /** Release one hold on a room; the last release actually leaves it. */
  const leaveRoom = useCallback((room) => {
    if (!room) return;
    const counts = roomCounts.current;
    const next = (counts.get(room) || 0) - 1;
    if (next > 0) {
      counts.set(room, next);
      return;
    }
    counts.delete(room);
    socketRef.current?.emit('leave', { room });
  }, []);

  /** Tell the room someone is composing a comment. */
  const emitTyping = useCallback((complaintId) => {
    if (complaintId) socketRef.current?.emit('typing', { complaintId });
  }, []);

  const value = useMemo(
    () => ({
      socket,
      status,
      lastError,
      isConnected: status === CONNECTION.CONNECTED,
      isLive: status === CONNECTION.CONNECTED,
      joinRoom,
      leaveRoom,
      emitTyping,
    }),
    [socket, status, lastError, joinRoom, leaveRoom, emitTyping],
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) throw new Error('useSocket must be used inside <SocketProvider>');
  return context;
}

export default SocketContext;
