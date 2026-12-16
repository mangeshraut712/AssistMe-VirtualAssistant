import { isSafeHttpUrl } from '../lib/urls';

const LOCAL_BACKEND_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

// Self-hosted HTTPS backends are supported. HTTP is for loopback or the current origin.
export function isAllowedBackendUrl(value) {
    if (!value) return true;
    if (!isSafeHttpUrl(value)) return false;
    const url = new URL(value.trim());
    if (url.username || url.password || url.search || url.hash) return false;
    return (
        url.protocol === 'https:' ||
        LOCAL_BACKEND_HOSTS.has(url.hostname) ||
        url.origin === window.location.origin
    );
}

export function sanitizeBackendUrl(value) {
    return isAllowedBackendUrl(value) ? (value || '').trim().replace(/\/+$/, '') : '';
}

// Never bundle a server credential into a public Pages build or forward it
// to an arbitrary host entered in Settings.
export function localAppHeaders(baseUrl) {
    if (!import.meta.env.DEV || !LOCAL_BACKEND_HOSTS.has(window.location.hostname)) return {};
    if (baseUrl && new URL(baseUrl, window.location.origin).origin !== window.location.origin)
        {return {};}
    const token = import.meta.env.VITE_APP_ACCESS_TOKEN;
    return token ? { 'X-App-Token': token } : {};
}
