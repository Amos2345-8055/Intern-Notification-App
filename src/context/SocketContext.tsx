import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {io, type Socket} from 'socket.io-client';
import {apiRequest} from '../api';
import type {NotificationItem} from '../types';
import {useAuth} from './AuthContext';

interface SocketContextValue {
  connected: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  latestToast: NotificationItem | null;
  dismissToast: () => void;
  refreshNotifications: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  dataVersion: number;
  bumpDataVersion: () => void;
}

const SocketContext = createContext<SocketContextValue | null>(null);

export function SocketProvider({children}: {children: ReactNode}) {
  const {token, user} = useAuth();
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [latestToast, setLatestToast] = useState<NotificationItem | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const toastTimerRef = useRef<number | null>(null);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!token) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const res = await apiRequest<{
        notifications: NotificationItem[];
        unreadCount: number;
      }>('/api/notifications');
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // Non-fatal background sync error
    }
  }, [token]);

  const dismissToast = useCallback(() => {
    setLatestToast(null);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!token || !user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConnected(false);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    void refreshNotifications();

    const socket = io({
      path: '/socket.io',
      auth: {token},
      reconnectionAttempts: 8,
      reconnectionDelay: 1500,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      void refreshNotifications();
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('notifications:sync', (payload: {unreadCount?: number}) => {
      if (typeof payload?.unreadCount === 'number') {
        setUnreadCount(payload.unreadCount);
      }
    });

    socket.on('notification:created', (item: NotificationItem) => {
      setNotifications((prev) => {
        if (prev.some((n) => n._id === item._id)) return prev;
        return [item, ...prev];
      });
      setUnreadCount((count) => count + 1);
      setLatestToast(item);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        setLatestToast(null);
      }, 6000);
    });

    socket.on('task:changed', () => {
      setDataVersion((v) => v + 1);
    });

    socket.on('announcement:created', () => {
      setDataVersion((v) => v + 1);
    });

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, user, refreshNotifications]);

  const markRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n._id === id ? {...n, isRead: true, readAt: new Date().toISOString()} : n)),
    );
    try {
      const res = await apiRequest<{unreadCount: number}>(
        `/api/notifications/${encodeURIComponent(id)}/read`,
        {method: 'PATCH'},
      );
      setUnreadCount(res.unreadCount);
    } catch {
      void refreshNotifications();
    }
  }, [refreshNotifications]);

  const markAllRead = useCallback(async () => {
    setNotifications((prev) =>
      prev.map((n) => ({...n, isRead: true, readAt: n.readAt || new Date().toISOString()})),
    );
    setUnreadCount(0);
    try {
      await apiRequest('/api/notifications/read-all', {method: 'PATCH'});
    } catch {
      void refreshNotifications();
    }
  }, [refreshNotifications]);

  return (
    <SocketContext.Provider
      value={{
        connected,
        notifications,
        unreadCount,
        latestToast,
        dismissToast,
        refreshNotifications,
        markRead,
        markAllRead,
        dataVersion,
        bumpDataVersion,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
}
