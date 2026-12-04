/**
 * Environment-aware HTTP & WebSocket endpoint resolution.
 * Uses relative/same-origin paths by default (ideal for single Render Web Service)
 * and optionally supports split-origin deployment via VITE_BACKEND_URL / VITE_WS_URL.
 */

export function getBackendHttpBase(): string {
  const envUrl = import.meta.env.VITE_BACKEND_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }
  return '';
}

export function getWebSocketUrl(): string {
  const envWs = import.meta.env.VITE_WS_URL?.trim();
  if (envWs) {
    return envWs;
  }

  const envBackend = import.meta.env.VITE_BACKEND_URL?.trim();
  if (envBackend) {
    try {
      const parsed = new URL(envBackend);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}/ws`;
    } catch {
      // Fall through to window.location
    }
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}
