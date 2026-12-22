const LOCAL_HOST_RE = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i;

function parseEnvUrl(raw) {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const isBrowser = typeof window !== 'undefined' && Boolean(window.location);
    if (isBrowser) {
      const pageHost = window.location.hostname || '';
      const pageIsLocal = LOCAL_HOST_RE.test(pageHost);
      const envIsLocal = LOCAL_HOST_RE.test(parsed.hostname);
      // Never allow a build-time localhost VITE_API_URL to break remote/HTTPS deployments
      if (envIsLocal && !pageIsLocal) {
        return '';
      }
      // Avoid mixed-content failures when served over HTTPS pointing at an HTTP localhost backend
      if (window.location.protocol === 'https:' && parsed.protocol === 'http:' && envIsLocal) {
        return '';
      }
    }
    return trimmed;
  } catch {
    return '';
  }
}

export function getApiBaseUrl() {
  const resolved = parseEnvUrl(import.meta.env.VITE_API_URL);
  if (!resolved) return '/api';
  if (resolved.startsWith('/')) return resolved.replace(/\/+$/, '') || '/api';
  return resolved.endsWith('/api') ? resolved : `${resolved}/api`;
}

export function getSocketUrl() {
  const resolved = parseEnvUrl(import.meta.env.VITE_API_URL);
  if (!resolved || resolved.startsWith('/')) {
    return typeof window !== 'undefined' ? window.location.origin : '';
  }
  return resolved.replace(/\/api\/?$/, '');
}
