/**
 * useNotificationsWs.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Drop-in replacement for the existing polling logic in Navbar2.jsx.
 *
 * Returns the same shape as the original state so Navbar2 needs minimal changes:
 *   { notifications, unreadCount, toasts, dismissToast,
 *     handleMarkRead, handleMarkAllRead, loadNotifications }
 *
 * Strategy:
 *  1. On mount: fetch current notification list via REST (same as before).
 *  2. Open a WebSocket.  When a "notification" event arrives, prepend it to
 *     the list and show a toast — no polling needed.
 *  3. Keep the 8-second poll as a fallback (fires check-reminders + refreshes
 *     the list) so calendar reminders still work when WS is disconnected.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { fetchNotifications, markNotificationRead, markAllNotificationsRead } from '../services/notificationService';
import { createWsConnection } from '../services/wsService';
import api from '../utils/api';

export function useNotificationsWs() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount]     = useState(0);
  const [toasts, setToasts]               = useState([]);

  const lastSeenIdRef = useRef(null);
  const wsRef         = useRef(null);

  // ── Toast helpers ────────────────────────────────────────────────────────

  const showToast = useCallback((message, toastId) => {
    setToasts(prev => {
      if (prev.find(t => t.id === toastId)) return prev;
      return [...prev, { id: toastId, message }];
    });
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== toastId));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // ── REST load (initial + fallback poll) ──────────────────────────────────

  const loadNotifications = useCallback(async () => {
    try {
      await api.post('/api/scheduling/check-reminders/').catch(() => {});
      const data = await fetchNotifications();
      const incoming = data.notifications || [];

      // Detect new unread items since last poll (fallback path)
      if (lastSeenIdRef.current !== null && incoming.length > 0) {
        const newOnes = incoming.filter(
          n => !n.is_read && n.id > lastSeenIdRef.current
        );
        newOnes.forEach(n => showToast(n.message, n.id));
      }

      if (incoming.length > 0) {
        lastSeenIdRef.current = Math.max(...incoming.map(n => n.id));
      }

      setNotifications(incoming);
      setUnreadCount(data.unread_count || 0);
    } catch {
      // Silently ignore — bell just shows 0
    }
  }, [showToast]);

  // ── WebSocket handler ────────────────────────────────────────────────────

  const handleWsMessage = useCallback((data) => {
    switch (data.type) {
      case 'connection_established':
        // Server sends initial unread count on connect
        setUnreadCount(data.unread_count ?? 0);
        break;

      case 'notification': {
        const n = {
          id:           data.id,
          message:      data.message,
          type:         data.notification_type,
          is_read:      false,
          created_at:   data.created_at,
        };

        // Prepend new notification to the list
        setNotifications(prev => {
          // Deduplicate by id
          if (prev.find(x => x.id === n.id)) return prev;
          return [n, ...prev];
        });

        setUnreadCount(prev => prev + 1);
        showToast(n.message, n.id);

        // Update high-water mark
        if (lastSeenIdRef.current === null || n.id > lastSeenIdRef.current) {
          lastSeenIdRef.current = n.id;
        }
        break;
      }

      case 'unread_count':
        setUnreadCount(data.unread_count);
        break;

      default:
        break;
    }
  }, [showToast]);

  // ── Lifecycle ────────────────────────────────────────────────────────────

  useEffect(() => {
    // 1. Initial REST load
    loadNotifications();

    // 2. WebSocket connection
    wsRef.current = createWsConnection({
      onMessage: handleWsMessage,
      onClose:   () => { /* WS closed — fallback poll keeps things alive */ },
    });

    // 3. Fallback poll every 15s (reduced from 8s since WS handles real-time)
    const pollInterval = setInterval(loadNotifications, 15_000);

    return () => {
      clearInterval(pollInterval);
      if (wsRef.current) wsRef.current.close();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Mark read helpers ────────────────────────────────────────────────────

  const handleMarkRead = useCallback(async (id) => {
    await markNotificationRead(id);
    setNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, is_read: true } : n))
    );
    setUnreadCount(prev => Math.max(0, prev - 1));
  }, []);

  const handleMarkAllRead = useCallback(async () => {
    await markAllNotificationsRead();
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    setUnreadCount(0);
  }, []);

  return {
    notifications,
    unreadCount,
    toasts,
    dismissToast,
    handleMarkRead,
    handleMarkAllRead,
    loadNotifications,
  };
}
