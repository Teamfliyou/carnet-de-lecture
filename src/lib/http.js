import { Capacitor, CapacitorHttp } from '@capacitor/core';

const TIMEOUT = 12000;

// Sur le téléphone, la requête passe par Android ; dans le navigateur, par fetch.
async function request(url, type, signal) {
  signal?.throwIfAborted();
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({ url, responseType: type, connectTimeout: TIMEOUT, readTimeout: TIMEOUT });
    signal?.throwIfAborted();
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    return type === 'json' && typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  }
  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  signal?.addEventListener('abort', stop);
  const timer = setTimeout(stop, TIMEOUT);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await (type === 'json' ? res.json() : res.text());
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

export const getJson = (url, signal) => request(url, 'json', signal);
export const getText = (url, signal) => request(url, 'text', signal);
