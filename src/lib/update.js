// Cherche une version plus récente publiée sur GitHub et l'installe.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { getJson } from './http.js';

const LATEST = 'https://api.github.com/repos/Teamfliyou/carnet-de-lecture/releases/latest';
const Updater = registerPlugin('Updater');

export function isNewer(candidate, current) {
  const parts = (v) => String(v).replace(/^v/, '').split('.').map((n) => Number(n) || 0);
  const [a, b] = [parts(candidate), parts(current)];
  for (let i = 0; i < 3; i += 1) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return false;
}

export function updateFrom(release, current) {
  const apk = release?.assets?.find((a) => a.name.endsWith('.apk'));
  if (!apk || !isNewer(release.tag_name, current)) return null;
  return { version: release.tag_name.replace(/^v/, ''), url: apk.browser_download_url };
}

export async function checkUpdate(current) {
  if (!Capacitor.isNativePlatform()) return null;
  return updateFrom(await getJson(LATEST), current);
}

export const installUpdate = (update) => Updater.install({ url: update.url });
