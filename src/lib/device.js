// Ce qui diffère entre le téléphone (Capacitor) et le navigateur.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const isNative = Capacitor.isNativePlatform();

function shrink(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (img.width < 20) { reject(new Error('Image vide')); return; }
      const k = Math.min(1, 360 / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('Image illisible'));
    img.src = src;
  });
}

const readAsDataUrl = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

export const coverFromFile = async (file) => shrink(await readAsDataUrl(file));

// Copie la couverture sur l'appareil pour l'avoir hors connexion.
export async function coverFromUrl(url) {
  if (isNative) {
    const res = await CapacitorHttp.get({ url, responseType: 'blob' });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    return shrink(`data:image/jpeg;base64,${res.data}`);
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return shrink(await readAsDataUrl(await res.blob()));
}

export async function shareBackup(json, name) {
  if (isNative) {
    const { uri } = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try {
      await Share.share({ title: 'Sauvegarde du carnet de lecture', files: [uri] });
    } catch (e) {
      if (!/cancel/i.test(e?.message || '')) throw e;
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
