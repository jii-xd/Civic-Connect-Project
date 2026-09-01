import { useEffect } from 'react';

import { useSocket } from '../contexts/SocketContext';

/**
 * Join a socket room while the calling component is mounted and leave it on
 * unmount. Rooms are reference counted in SocketContext, and re-entered
 * automatically after a reconnect.
 *
 * @param {string|null|undefined} room  e.g. `complaint:123`, `department:9`
 * @param {boolean} [enabled=true]
 */
export default function useRoom(room, enabled = true) {
  const { joinRoom, leaveRoom, socket } = useSocket();

  useEffect(() => {
    if (!room || !enabled || !socket) return undefined;
    joinRoom(room);
    return () => leaveRoom(room);
  }, [room, enabled, socket, joinRoom, leaveRoom]);
}

export { useRoom };
