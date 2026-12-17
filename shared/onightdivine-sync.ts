import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getDatabase, ref, onValue, set, update, remove, onDisconnect, type Database } from 'firebase/database';
import { firebaseConfig, isFirebaseConfigured } from './config/firebase';

let app: FirebaseApp | null = null;
let db: Database | null = null;

function getDb(): Database | null {
  if (!isFirebaseConfigured()) return null;
  if (!db) {
    app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    db = getDatabase(app);
  }
  return db;
}

export function normalizeSyncCode(code: string | null | undefined): string {
  return (code || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function getSyncCodeFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return normalizeSyncCode(params.get('sync-code'));
}

const EASY_WORDS = ['STAR', 'NIGHT', 'JOY', 'PEACE', 'HOPE', 'LIGHT', 'ANGEL', 'SHEEP', 'MAGI', 'CROWN'];

export function generateEasySyncCode(): string {
  const word = EASY_WORDS[Math.floor(Math.random() * EASY_WORDS.length)];
  const num = Math.floor(10 + Math.random() * 90);
  return `${word}-${num}`;
}

export function isCloudSyncEnabled(): boolean {
  return isFirebaseConfigured();
}

export function subscribeNarrators(syncCode: string, cb: (names: Record<string, string>) => void): () => void {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return () => {};
  return onValue(ref(database, `onightdivine/${code}/narrators`), (snap) => {
    cb((snap.val() as Record<string, string>) || {});
  });
}

export async function saveNarratorsCloud(syncCode: string, names: Record<string, string>): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return;
  await set(ref(database, `onightdivine/${code}/narrators`), names);
}

export function subscribeChecklist(syncCode: string, cb: (state: Record<string, boolean>) => void): () => void {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return () => {};
  return onValue(ref(database, `onightdivine/${code}/checklist`), (snap) => {
    cb((snap.val() as Record<string, boolean>) || {});
  });
}

export async function saveChecklistCloud(syncCode: string, state: Record<string, boolean>): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return;
  await set(ref(database, `onightdivine/${code}/checklist`), state);
}

export interface RemotePayload {
  id: string;
  action: string;
  x?: number;
  y?: number;
  page?: string;
  active?: boolean;
  timestamp: number;
}

export function subscribeRemoteCommands(syncCode: string, cb: (payload: RemotePayload) => void): () => void {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return () => {};
  let lastId = '';
  let isInitial = true;
  const mountTime = Date.now();
  return onValue(ref(database, `onightdivine/${code}/remote`), (snap) => {
    const val = snap.val() as RemotePayload | null;
    if (isInitial) {
      isInitial = false;
      if (val?.id) lastId = val.id;
      return;
    }
    if (!val || !val.id || val.id === lastId) return;
    if (val.timestamp && val.timestamp <= mountTime) return;
    lastId = val.id;
    cb(val);
  });
}

export async function sendRemoteCommandCloud(
  syncCode: string,
  action: string,
  extra?: { x?: number; y?: number; page?: string; active?: boolean },
  commandId?: string
): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return;
  const payload: RemotePayload = {
    id: commandId || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    action,
    timestamp: Date.now(),
    ...(extra || {}),
  };
  await set(ref(database, `onightdivine/${code}/remote`), payload);
}

export function subscribeGlowPos(
  syncCode: string,
  page: string,
  cb: (pos: { x: number; y: number } | null) => void
): () => void {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return () => {};
  const safeKey = page.replace(/[.#$\[\]/]/g, '_');
  return onValue(ref(database, `onightdivine/${code}/glow/${safeKey}`), (snap) => {
    const val = snap.val() as { x?: number; y?: number } | null;
    if (val && typeof val.x === 'number' && typeof val.y === 'number') {
      cb({ x: val.x, y: val.y });
    }
  });
}

export async function saveGlowPosCloud(syncCode: string, page: string, x: number, y: number): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return;
  const safeKey = page.replace(/[.#$\[\]/]/g, '_');
  await set(ref(database, `onightdivine/${code}/glow/${safeKey}`), { x, y });
}

export interface CurrentSceneState {
  page: string;
  title?: string;
  updatedAt: number;
}

export function subscribeCurrentScene(
  syncCode: string,
  cb: (state: CurrentSceneState | null) => void
): () => void {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return () => {};
  return onValue(ref(database, `onightdivine/${code}/currentScene`), (snap) => {
    cb((snap.val() as CurrentSceneState) || null);
  });
}

export async function saveCurrentSceneCloud(syncCode: string, page: string, title?: string): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return;
  await set(ref(database, `onightdivine/${code}/currentScene`), {
    page,
    title: title || page,
    updatedAt: Date.now(),
  });
}

export interface AnimalLayout {
  x: number;
  y: number;
  size: number;
}

export function subscribeAnimalsLayout(
  syncCode: string,
  cb: (layouts: Record<string, AnimalLayout>) => void
): () => void {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return () => {};
  return onValue(ref(database, `onightdivine/${code}/animals`), (snap) => {
    cb((snap.val() as Record<string, AnimalLayout>) || {});
  });
}

export async function saveAnimalLayoutCloud(
  syncCode: string,
  animal: string,
  layout: AnimalLayout
): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return;
  await set(ref(database, `onightdivine/${code}/animals/${animal}`), layout);
}

export interface ScreenInfo {
  id: string;
  name: string;
  page: string;
  title?: string;
  online: boolean;
  lastSeen: number;
}

function sanitizeScreenKey(screenId: string): string {
  return screenId.replace(/[.#$\[\]/]/g, '_');
}

export async function registerScreenCloud(syncCode: string, screen: ScreenInfo): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code || !screen.id) return;
  const safeId = sanitizeScreenKey(screen.id);
  const screenRef = ref(database, `onightdivine/${code}/screens/${safeId}`);
  await update(screenRef, {
    id: safeId,
    name: screen.name,
    page: screen.page,
    title: screen.title || screen.page,
    online: true,
    lastSeen: Date.now(),
  });
  try {
    await onDisconnect(screenRef).update({
      online: false,
      lastSeen: Date.now(),
    });
  } catch {
    // Ignore onDisconnect errors when offline
  }
}

export async function renameScreenCloud(syncCode: string, screenId: string, name: string): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code || !screenId) return;
  const safeId = sanitizeScreenKey(screenId);
  await update(ref(database, `onightdivine/${code}/screens/${safeId}`), {
    name: name.trim() || safeId,
  });
}

export async function removeScreenCloud(syncCode: string, screenId: string): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code || !screenId) return;
  const safeId = sanitizeScreenKey(screenId);
  await Promise.all([
    remove(ref(database, `onightdivine/${code}/screens/${safeId}`)),
    remove(ref(database, `onightdivine/${code}/blackout/${safeId}`)),
  ]);
}

export function subscribeScreens(
  syncCode: string,
  cb: (screens: Record<string, ScreenInfo>) => void
): () => void {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return () => {};
  return onValue(ref(database, `onightdivine/${code}/screens`), (snap) => {
    cb((snap.val() as Record<string, ScreenInfo>) || {});
  });
}

export async function setScreenBlackoutCloud(
  syncCode: string,
  screenId: string,
  blackedOut: boolean
): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code || !screenId) return;
  const safeId = sanitizeScreenKey(screenId);
  await set(ref(database, `onightdivine/${code}/blackout/${safeId}`), Boolean(blackedOut));
}

export async function setAllScreensBlackoutCloud(
  syncCode: string,
  screenIds: string[],
  blackedOut: boolean
): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code || !screenIds.length) return;
  const updates: Record<string, boolean> = {};
  screenIds.forEach((id) => {
    updates[sanitizeScreenKey(id)] = Boolean(blackedOut);
  });
  await update(ref(database, `onightdivine/${code}/blackout`), updates);
}

export function subscribeBlackoutMap(
  syncCode: string,
  cb: (blackoutMap: Record<string, boolean>) => void
): () => void {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return () => {};
  return onValue(ref(database, `onightdivine/${code}/blackout`), (snap) => {
    cb((snap.val() as Record<string, boolean>) || {});
  });
}

export function subscribeScreenBlackout(
  syncCode: string,
  screenId: string,
  cb: (blackedOut: boolean) => void
): () => void {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code || !screenId) return () => {};
  const safeId = sanitizeScreenKey(screenId);
  return onValue(ref(database, `onightdivine/${code}/blackout/${safeId}`), (snap) => {
    cb(Boolean(snap.val()));
  });
}

export function subscribeGlobalBlackout(
  syncCode: string,
  cb: (active: boolean) => void
): () => void {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return () => {};
  return onValue(ref(database, `onightdivine/${code}/globalBlackout`), (snap) => {
    cb(Boolean(snap.val()));
  });
}

export async function saveGlobalBlackoutCloud(syncCode: string, active: boolean): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return;
  await set(ref(database, `onightdivine/${code}/globalBlackout`), Boolean(active));
}

export async function saveIntroIndexCloud(syncCode: string, index: number): Promise<void> {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return;
  await set(ref(database, `onightdivine/${code}/introIndex`), index);
}

export function subscribeIntroIndex(
  syncCode: string,
  cb: (index: number) => void
): () => void {
  const code = normalizeSyncCode(syncCode);
  const database = getDb();
  if (!database || !code) return () => {};
  return onValue(ref(database, `onightdivine/${code}/introIndex`), (snap) => {
    const val = snap.val();
    if (typeof val === 'number' && Number.isFinite(val)) {
      cb(val);
    }
  });
}
