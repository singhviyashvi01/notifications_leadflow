/**
 * wsService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Manages a single, persistent WebSocket connection to the Django Channels
 * notifications endpoint.  Reconnects automatically with exponential back-off.
 *
 * Usage (managed internally by useNotificationsWs hook — no direct call needed):
 *   import { createWsConnection } from './wsService';
 *   const ws = createWsConnection({ onMessage, onOpen, onClose });
 *   ws.close();   // clean-up
 * ─────────────────────────────────────────────────────────────────────────────
 */

const WS_BASE = import.meta.env.VITE_WS_BASE || 'ws://localhost:8000';
const WS_PATH = '/ws/notifications/';

/**
 * Reads the access_token from cookies (set by the Django HttpOnly auth flow).
 * Falls back to localStorage if a token was stored there (dev fallback).
 */
function getAccessToken() {
  // Try cookie first (HttpOnly cookies are NOT accessible to JS, but the app
  // stores a duplicate readable cookie called "access_token_readable" when
  // available, or we fall back to localStorage)
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('access_token='));
  if (match) return match.split('=')[1];

  // localStorage fallback (for dev / non-cookie auth flows)
  return localStorage.getItem('access_token') || null;
}

/**
 * Build the WebSocket URL.  Token is passed as a query param because
 * browsers don't allow custom headers on WS connections.
 */
function buildUrl(token) {
  const url = new URL(WS_PATH, WS_BASE.replace(/^http/, 'ws'));
  if (token) url.searchParams.set('token', token);
  return url.toString();
}

/**
 * Creates and returns a managed WebSocket wrapper.
 *
 * @param {object} handlers
 * @param {function} handlers.onMessage   - called with parsed JSON event objects
 * @param {function} [handlers.onOpen]    - called when connection established
 * @param {function} [handlers.onClose]   - called when connection closes (after retries exhausted)
 * @param {number}   [handlers.maxRetries=10] - max reconnect attempts (Infinity = unlimited)
 * @returns {{ close: function, send: function }}
 */
export function createWsConnection({ onMessage, onOpen, onClose, maxRetries = Infinity }) {
  let ws = null;
  let retryCount = 0;
  let retryTimer = null;
  let destroyed = false;

  function connect() {
    if (destroyed) return;

    const token = getAccessToken();
    const url = buildUrl(token);

    ws = new WebSocket(url);

    ws.onopen = () => {
      retryCount = 0;
      if (onOpen) onOpen();
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        onMessage(data);
      } catch {
        // Ignore malformed frames
      }
    };

    ws.onclose = (event) => {
      if (destroyed) return;
      // 4001 = auth rejected — don't retry
      if (event.code === 4001) {
        if (onClose) onClose('auth_failed');
        return;
      }
      if (retryCount >= maxRetries) {
        if (onClose) onClose('max_retries');
        return;
      }
      // Exponential back-off: 1s, 2s, 4s … capped at 30s
      const delay = Math.min(1000 * 2 ** retryCount, 30_000);
      retryCount += 1;
      retryTimer = setTimeout(connect, delay);
    };

    ws.onerror = () => {
      // onclose fires right after onerror — no extra handling needed
    };
  }

  connect();

  return {
    /** Send a raw JSON-serialisable object to the server. */
    send(data) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(data));
      }
    },
    /** Cleanly close the connection (no reconnect). */
    close() {
      destroyed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (ws) ws.close();
    },
  };
}
