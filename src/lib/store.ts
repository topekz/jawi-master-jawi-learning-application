import { get, set, del } from 'idb-keyval';
import { useSyncExternalStore } from 'react';
import { blank, merge, type State } from '../engine/srs';
import { use } from './claude';

const KEY = 'jawi-master', OFF = 'jawi-segerak-off';
let state: State = blank();
const subs = new Set<() => void>();
export type Store = 'indexeddb' | 'localstorage' | 'tiada';
export const status: { store: Store; sync: 'tiada' | 'ok' | 'gagal' | 'mati'; ready: boolean } = { store: 'tiada', sync: 'tiada', ready: false };
const emit = () => subs.forEach((f) => f());
/** Status lives outside the state object, so give React a new reference to notice it. */
const ping = () => { state = { ...state }; emit(); };
export const getState = () => state;
export function useStore<T>(sel: (s: State) => T): T { return sel(useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state)); }

const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); return true; } catch { return false; } } };
const valid = (x: any): x is State => !!x && x.v === 1 && typeof x.xp === 'number' && !!x.items && !!x.lessons && !!x.streak;
export const heal = (x: any): State | null => (valid(x) ? { ...blank(), ...x, set: { ...blank().set, ...x.set } } : null);

async function read(): Promise<State | null> {
  try { const v = await get(KEY); status.store = 'indexeddb'; if (v) return heal(v); } catch { status.store = 'tiada'; }
  const raw = ls.get(KEY);
  if (status.store === 'tiada' && ls.set(KEY + '-t', '1')) status.store = 'localstorage';
  try { return raw ? heal(JSON.parse(raw)) : null; } catch { return null; }
}
async function write(s: State) {
  if (status.store === 'indexeddb') { try { await set(KEY, s); return; } catch { status.store = 'localstorage'; } }
  if (!ls.set(KEY, JSON.stringify(s))) status.store = 'tiada';
}
let t: ReturnType<typeof setTimeout> | undefined, dirty = false;
export async function flush() { clearTimeout(t); if (dirty) { dirty = false; await write(state); } }
export function update(f: (s: State) => State) {
  const n = f(state); if (n === state) return;
  state = n; dirty = true; emit(); clearTimeout(t); t = setTimeout(flush, 250); cloudSoon();
}

export async function boot() {
  // A slow read must never be overwritten by an empty start: merge it in whenever it lands.
  const got = read().then((s) => { if (s) { state = { ...merge(s, state), set: s.set }; emit(); } });
  await Promise.race([got, new Promise((r) => setTimeout(r, 4000))]);
  status.ready = true; emit();
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'hidden') return flush();
    // Another tab may have moved on: take the better half of both.
    const o = await read().catch(() => null); if (o && !dirty) { state = { ...merge(o, state), set: state.set }; emit(); }
  });
  void cloud();
}

/** Optional sync: a document only this signed-in person can read. */
let doc: any = null, canWrite = false, busy = false, ct: ReturnType<typeof setTimeout> | undefined;
export const syncOff = () => ls.get(OFF) === '1';
export async function cloud() {
  if (syncOff()) { status.sync = 'mati'; ping(); return; }
  try {
    const [db, user] = await Promise.all([use('db'), use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    doc = db.doc(`data/users/${id}/progress`);
    const snap = await doc.get(); if (snap.metadata?.fromCache && !snap.exists) return;
    if (snap.exists) { const c = heal(structuredClone(snap.data()?.state ? JSON.parse(snap.data().state) : null)); if (c) { state = { ...merge(state, c), set: state.set }; dirty = true; await flush(); } }
    canWrite = true; status.sync = 'ok'; ping(); cloudSoon();
  } catch { status.sync = 'gagal'; ping(); }
}
function cloudSoon() { if (!canWrite || syncOff()) return; clearTimeout(ct); ct = setTimeout(push, 4000); }
async function push() {
  if (busy) return cloudSoon(); busy = true;
  try { await doc.set({ state: JSON.stringify(state), t: Date.now() }); status.sync = 'ok'; } catch { status.sync = 'gagal'; }
  busy = false; ping();
}
export function setSync(on: boolean) { ls.set(OFF, on ? '0' : '1'); if (on) { status.sync = 'tiada'; void cloud(); } else { canWrite = false; status.sync = 'mati'; ping(); } }

export async function reset() {
  state = blank(); dirty = true; await flush(); emit();
  if (canWrite) await push();
  try { await del(GAL); } catch { /* nothing saved */ }
}
export function importState(text: string): boolean { try { const s = heal(JSON.parse(text)); if (!s) return false; update((c) => merge(c, s)); return true; } catch { return false; } }
export const exportState = () => JSON.stringify(state);

/** Saved handwriting: strokes only, newest first, at most 60. */
const GAL = 'jawi-galeri';
export interface Work { id: number; label: string; mode: string; box: [number, number]; strokes: [number, number][][]; score?: number }
let mem: Work[] = [];
export async function works(): Promise<Work[]> { try { return (await get(GAL)) ?? mem; } catch { return mem; } }
export async function saveWork(w: Work): Promise<boolean> {
  const a = [{ ...w, strokes: w.strokes.map((s) => s.map(([x, y]) => [Math.round(x), Math.round(y)] as [number, number])) }, ...(await works())].slice(0, 60);
  mem = a; try { await set(GAL, a); return true; } catch { return false; }
}
export async function dropWork(id: number) { const a = (await works()).filter((w) => w.id !== id); mem = a; try { await set(GAL, a); } catch { /* memory only */ } return a; }
