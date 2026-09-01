import { useEffect, useRef } from 'react';

import { useSocket } from '../contexts/SocketContext';

/**
 * Subscribe to a socket event for the lifetime of the calling component.
 *
 * The handler is held in a ref so a fresh closure on every render does not
 * churn the subscription — the listener is attached once per socket/event and
 * always removed on unmount.
 *
 * @param {string} event   event name from CONTRACT.md section 5
 * @param {Function} handler
 * @param {boolean} [enabled=true]
 */
export default function useSocketEvent(event, handler, enabled = true) {
  const { socket } = useSocket();
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!socket || !event || !enabled) return undefined;
    const listener = (...args) => handlerRef.current?.(...args);
    socket.on(event, listener);
    return () => {
      socket.off(event, listener);
    };
  }, [socket, event, enabled]);
}

export { useSocketEvent };
