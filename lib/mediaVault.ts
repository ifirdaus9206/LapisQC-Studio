'use client';

/**
 * Fasa 1: IndexedDB Media Vault
 * Menyimpan imej 4 babak, klip video MP4, suara TTS, muzik latar, dan video akhir
 * secara automatik mengikut projectId supaya TIDAK HILANG bila halaman di-refresh.
 */

const DB_NAME = 'lapisqc_media_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'assets';

export interface StoredPanelAsset {
  dataUrl: string;
  dataBase64: string;
  mimeType: string;
  videoBlob?: Blob;
}

export interface StoredProjectAudio {
  bgmBlob?: Blob;
  bgmModelUsed?: string;
  ttsBmBlob?: Blob;
  ttsEnBlob?: Blob;
}

export interface StoredFinalVideo {
  blob: Blob;
  mimeType: string;
  resolution: '720p' | '1080p';
  createdAt: number;
}

export interface StoredArchivedVideo {
  id: string;
  dateStr: string;
  label: string;
  blob: Blob;
  mimeType: string;
  resolution: '720p' | '1080p';
  createdAt: number;
}

export interface RestoredArchivedVideo {
  id: string;
  dateStr: string;
  label: string;
  url: string;
  mimeType: string;
  resolution: '720p' | '1080p';
  createdAt: number;
}

export interface StoredPromoClip {
  id: string;
  label: string;
  imageDataUrl: string;
  imageBase64: string;
  imageMimeType: string;
  videoBlob: Blob;
  createdAt: number;
}

export interface RestoredPromoClip {
  id: string;
  label: string;
  imageDataUrl: string;
  imageBase64: string;
  imageMimeType: string;
  videoUrl: string;
  videoBlob: Blob;
  createdAt: number;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = await openVaultDb();
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Abaikan jika storan pelayar penuh atau mod privasi menyekat IndexedDB
  }
}

async function idbDelete(key: string): Promise<void> {
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

function panelKey(projectId: string, panelNumber: number) {
  return `proj:${projectId}:panel:${panelNumber}`;
}

function audioKey(projectId: string) {
  return `proj:${projectId}:audio`;
}

function finalVideoKey(projectId: string) {
  return `proj:${projectId}:final_video`;
}

function videoArchiveKey(projectId: string) {
  return `proj:${projectId}:video_archive`;
}

export async function savePanelImageToVault(
  projectId: string,
  panelNumber: 1 | 2 | 3 | 4,
  asset: { dataUrl: string; dataBase64: string; mimeType: string }
): Promise<void> {
  const existing = await idbGet<StoredPanelAsset>(panelKey(projectId, panelNumber));
  await idbSet<StoredPanelAsset>(panelKey(projectId, panelNumber), {
    ...existing,
    dataUrl: asset.dataUrl,
    dataBase64: asset.dataBase64,
    mimeType: asset.mimeType,
  });
}

export async function savePanelVideoToVault(
  projectId: string,
  panelNumber: 1 | 2 | 3 | 4,
  videoBlob: Blob
): Promise<void> {
  const existing = await idbGet<StoredPanelAsset>(panelKey(projectId, panelNumber));
  await idbSet<StoredPanelAsset>(panelKey(projectId, panelNumber), {
    dataUrl: existing?.dataUrl ?? '',
    dataBase64: existing?.dataBase64 ?? '',
    mimeType: existing?.mimeType ?? 'image/png',
    videoBlob,
  });
}

export async function saveProjectAudioToVault(
  projectId: string,
  patch: Partial<StoredProjectAudio>
): Promise<void> {
  const existing = (await idbGet<StoredProjectAudio>(audioKey(projectId))) ?? {};
  await idbSet<StoredProjectAudio>(audioKey(projectId), {
    ...existing,
    ...patch,
  });
}

export async function saveFinalVideoToVault(
  projectId: string,
  video: StoredFinalVideo,
  addToArchive = true
): Promise<StoredArchivedVideo[]> {
  await idbSet<StoredFinalVideo>(finalVideoKey(projectId), video);
  const existing = (await idbGet<StoredArchivedVideo[]>(videoArchiveKey(projectId))) ?? [];
  if (!addToArchive) {
    return existing;
  }
  const d = new Date(video.createdAt);
  const dateStr = d.toISOString().slice(0, 10);
  const sameDayCount = existing.filter((v) => v.dateStr === dateStr).length + 1;
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const entry: StoredArchivedVideo = {
    id: `vid_${video.createdAt}`,
    dateStr,
    label: `Video #${sameDayCount} · ${timeStr}`,
    blob: video.blob,
    mimeType: video.mimeType,
    resolution: video.resolution,
    createdAt: video.createdAt,
  };
  const next = [entry, ...existing].slice(0, 10);
  await idbSet<StoredArchivedVideo[]>(videoArchiveKey(projectId), next);
  return next;
}

export async function deleteArchivedVideoFromVault(
  projectId: string,
  archiveId: string
): Promise<StoredArchivedVideo[]> {
  const existing = (await idbGet<StoredArchivedVideo[]>(videoArchiveKey(projectId))) ?? [];
  const next = existing.filter((item) => item.id !== archiveId);
  await idbSet<StoredArchivedVideo[]>(videoArchiveKey(projectId), next);
  return next;
}

export interface RestoredProjectVault {
  panels: Record<
    number,
    { dataUrl: string; dataBase64: string; mimeType: string; videoUrl?: string; videoBlob?: Blob }
  >;
  bgmUrl?: string;
  bgmBlob?: Blob;
  bgmModelUsed?: string;
  ttsBmUrl?: string;
  ttsBmBlob?: Blob;
  ttsEnUrl?: string;
  ttsEnBlob?: Blob;
  finalVideoUrl?: string;
  finalVideoBlob?: Blob;
  finalVideoResolution?: '720p' | '1080p';
  finalVideoMimeType?: string;
  videoArchive: RestoredArchivedVideo[];
  promoLibrary: RestoredPromoClip[];
  lockedPromoId: string | null;
}

function promoLibraryKey(projectId: string) {
  return `proj:${projectId}:promoLibrary`;
}

function lockedPromoKey(projectId: string) {
  return `proj:${projectId}:lockedPromoId`;
}

export async function savePromoClipToLibrary(
  projectId: string,
  input: Omit<StoredPromoClip, 'id' | 'createdAt'>,
  lockImmediately = true
): Promise<{ list: StoredPromoClip[]; lockedId: string | null }> {
  const existing = (await idbGet<StoredPromoClip[]>(promoLibraryKey(projectId))) ?? [];
  const id = `promo_${Date.now()}`;
  const entry: StoredPromoClip = {
    id,
    label: input.label || `Video Promosi #${existing.length + 1}`,
    imageDataUrl: input.imageDataUrl,
    imageBase64: input.imageBase64,
    imageMimeType: input.imageMimeType,
    videoBlob: input.videoBlob,
    createdAt: Date.now(),
  };
  const next = [entry, ...existing].slice(0, 8);
  await idbSet<StoredPromoClip[]>(promoLibraryKey(projectId), next);
  if (lockImmediately) {
    await idbSet<string>(lockedPromoKey(projectId), id);
  }
  const lockedId = lockImmediately
    ? id
    : (await idbGet<string>(lockedPromoKey(projectId))) ?? null;
  return { list: next, lockedId };
}

export async function setLockedPromoClipId(
  projectId: string,
  promoId: string | null
): Promise<void> {
  if (!promoId) {
    await idbDelete(lockedPromoKey(projectId));
  } else {
    await idbSet<string>(lockedPromoKey(projectId), promoId);
  }
}

export async function deletePromoClipFromLibrary(
  projectId: string,
  promoId: string
): Promise<{ list: StoredPromoClip[]; lockedId: string | null }> {
  const existing = (await idbGet<StoredPromoClip[]>(promoLibraryKey(projectId))) ?? [];
  const next = existing.filter((item) => item.id !== promoId);
  await idbSet<StoredPromoClip[]>(promoLibraryKey(projectId), next);
  let lockedId = (await idbGet<string>(lockedPromoKey(projectId))) ?? null;
  if (lockedId === promoId) {
    lockedId = next[0]?.id ?? null;
    await setLockedPromoClipId(projectId, lockedId);
  }
  return { list: next, lockedId };
}

export async function loadProjectVault(projectId: string): Promise<RestoredProjectVault> {
  const panels: RestoredProjectVault['panels'] = {};
  for (const n of [1, 2, 3, 4] as const) {
    const stored = await idbGet<StoredPanelAsset>(panelKey(projectId, n));
    if (stored?.dataUrl) {
      panels[n] = {
        dataUrl: stored.dataUrl,
        dataBase64: stored.dataBase64,
        mimeType: stored.mimeType,
        ...(stored.videoBlob
          ? { videoBlob: stored.videoBlob, videoUrl: URL.createObjectURL(stored.videoBlob) }
          : {}),
      };
    }
  }

  const audio = await idbGet<StoredProjectAudio>(audioKey(projectId));
  const finalVid = await idbGet<StoredFinalVideo>(finalVideoKey(projectId));
  const rawArchive = (await idbGet<StoredArchivedVideo[]>(videoArchiveKey(projectId))) ?? [];
  const videoArchive: RestoredArchivedVideo[] = rawArchive
    .filter((v) => Boolean(v?.blob))
    .map((v) => ({
      id: v.id,
      dateStr: v.dateStr,
      label: v.label,
      url: URL.createObjectURL(v.blob),
      mimeType: v.mimeType,
      resolution: v.resolution,
      createdAt: v.createdAt,
    }));

  const rawPromos = (await idbGet<StoredPromoClip[]>(promoLibraryKey(projectId))) ?? [];
  const promoLibrary: RestoredPromoClip[] = rawPromos
    .filter((p) => Boolean(p?.videoBlob))
    .map((p) => ({
      ...p,
      videoUrl: URL.createObjectURL(p.videoBlob),
    }));
  const lockedPromoId = (await idbGet<string>(lockedPromoKey(projectId))) ?? null;

  return {
    panels,
    videoArchive,
    promoLibrary,
    lockedPromoId,
    ...(audio?.bgmBlob
      ? { bgmBlob: audio.bgmBlob, bgmUrl: URL.createObjectURL(audio.bgmBlob) }
      : {}),
    ...(audio?.bgmModelUsed ? { bgmModelUsed: audio.bgmModelUsed } : {}),
    ...(audio?.ttsBmBlob
      ? { ttsBmBlob: audio.ttsBmBlob, ttsBmUrl: URL.createObjectURL(audio.ttsBmBlob) }
      : {}),
    ...(audio?.ttsEnBlob
      ? { ttsEnBlob: audio.ttsEnBlob, ttsEnUrl: URL.createObjectURL(audio.ttsEnBlob) }
      : {}),
    ...(finalVid?.blob
      ? {
          finalVideoBlob: finalVid.blob,
          finalVideoUrl: URL.createObjectURL(finalVid.blob),
          finalVideoResolution: finalVid.resolution,
          finalVideoMimeType: finalVid.mimeType,
        }
      : {}),
  };
}

export async function clearActiveDraftVaultOnly(projectId: string): Promise<void> {
  await Promise.all([
    idbDelete(panelKey(projectId, 1)),
    idbDelete(panelKey(projectId, 2)),
    idbDelete(panelKey(projectId, 3)),
    idbDelete(panelKey(projectId, 4)),
    idbDelete(audioKey(projectId)),
    idbDelete(finalVideoKey(projectId)),
  ]);
}

export async function clearProjectVault(projectId: string): Promise<void> {
  await Promise.all([
    idbDelete(panelKey(projectId, 1)),
    idbDelete(panelKey(projectId, 2)),
    idbDelete(panelKey(projectId, 3)),
    idbDelete(panelKey(projectId, 4)),
    idbDelete(audioKey(projectId)),
    idbDelete(finalVideoKey(projectId)),
    idbDelete(videoArchiveKey(projectId)),
  ]);
}
