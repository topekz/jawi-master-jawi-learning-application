/** Spaced repetition and progress maths. Pure: every function takes and returns plain state. */
export interface Item { s: number; due: number; ok: number; no: number; t: number }
export interface Day { xp: number; ok: number; no: number; ulang: number; lulus: number; tulis: number; cabar?: 1 }
export interface State {
  v: 1; mula: number; nama: string; xp: number;
  streak: { n: number; best: number; last: string };
  items: Record<string, Item>;
  conf: Record<string, number>;
  lessons: Record<string, { best: number; tries: number; t: number }>;
  exams: Record<string, { best: number; tries: number; t: number }>;
  days: Record<string, Day>;
  write: Record<string, { best: number; n: number }>;
  badges: Record<string, number>;
  skill: Record<string, [number, number]>;
  set: { mod: 'mudah' | 'lanjut'; rumi: boolean };
}
export const DAY = 864e5;
export const GAP = [0, 1, 3, 7, 16, 35];
export const PASS = 0.8;

export const blank = (now = Date.now()): State => ({
  v: 1, mula: now, nama: '', xp: 0, streak: { n: 0, best: 0, last: '' }, items: {}, conf: {}, lessons: {}, exams: {}, days: {}, write: {}, badges: {}, skill: {}, set: { mod: 'mudah', rumi: true },
});
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const emptyDay = (): Day => ({ xp: 0, ok: 0, no: 0, ulang: 0, lulus: 0, tulis: 0 });

/** Within one day an item can rise to strength 2; further gains need the spaced gap to pass. */
export function review(it: Item | undefined, ok: boolean, now = Date.now()): Item {
  const p = it ?? { s: 0, due: 0, ok: 0, no: 0, t: 0 };
  if (!ok) { const s = Math.max(0, p.s - 2); return { ...p, s, no: p.no + 1, due: now + (s ? DAY : 6e5), t: now }; }
  const up = p.s < 2 || now >= p.due;
  const s = up ? Math.min(5, p.s + 1) : p.s;
  return { s, ok: p.ok + 1, no: p.no, due: up ? now + GAP[s] * DAY : p.due, t: now };
}
export const mastered = (i?: Item) => !!i && i.s >= 3;
export const dueItems = (st: State, now = Date.now()) => Object.entries(st.items).filter(([, i]) => i.due <= now && i.s < 5).sort((a, b) => a[1].s - b[1].s || a[1].due - b[1].due).map(([k]) => k);

export function touchStreak(st: State, now = Date.now()): State['streak'] {
  const today = dayKey(now); const { last, n, best } = st.streak;
  if (last === today) return st.streak;
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const nn = last === dayKey(y.getTime()) ? n + 1 : 1;
  return { n: nn, best: Math.max(best, nn), last: today };
}
/** The streak to show: it is broken if yesterday was missed. */
export function liveStreak(st: State, now = Date.now()): number {
  const y = new Date(now); y.setDate(y.getDate() - 1);
  return [dayKey(now), dayKey(y.getTime())].includes(st.streak.last) ? st.streak.n : 0;
}

export interface Weak { id: string; kind: 'huruf' | 'kata' | 'pasangan' | 'aturan'; label: string; score: number; a?: string; b?: string }
export function weakSpots(st: State): Weak[] {
  const out: Weak[] = [];
  for (const [k, n] of Object.entries(st.conf)) if (n >= 2) { const [a, b] = [...k]; out.push({ id: 'c:' + k, kind: 'pasangan', label: `${a} dan ${b}`, score: n * 1.5, a, b }); }
  for (const [k, i] of Object.entries(st.items)) {
    const tot = i.ok + i.no; if (i.no < 2 || i.no / tot < 0.3 || i.s >= 3) continue;
    const kind = k[0] === 'l' ? 'huruf' : k[0] === 'r' ? 'aturan' : k[0] === 'w' ? 'kata' : null;
    if (kind) out.push({ id: k, kind, label: k.slice(2), score: i.no * (i.no / tot) });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Two devices, one learner: keep the better / newer half of each record. */
export function merge(a: State, b: State): State {
  const pick = <T,>(x: Record<string, T>, y: Record<string, T>, f: (p: T, q: T) => T) => { const o = { ...x }; for (const k in y) o[k] = k in o ? f(o[k], y[k]) : y[k]; return o; };
  const sc = (p: any, q: any) => ({ best: Math.max(p.best, q.best), tries: Math.max(p.tries, q.tries), t: Math.max(p.t, q.t) });
  return {
    ...a, mula: Math.min(a.mula, b.mula), nama: a.nama || b.nama, xp: Math.max(a.xp, b.xp),
    streak: a.streak.last >= b.streak.last ? { ...a.streak, best: Math.max(a.streak.best, b.streak.best) } : { ...b.streak, best: Math.max(a.streak.best, b.streak.best) },
    items: pick(a.items, b.items, (p, q) => (p.t >= q.t ? p : q)), conf: pick(a.conf, b.conf, Math.max),
    lessons: pick(a.lessons, b.lessons, sc), exams: pick(a.exams, b.exams, sc),
    days: pick(a.days, b.days, (p, q) => (p.xp >= q.xp ? p : q)), write: pick(a.write, b.write, (p, q) => ({ best: Math.max(p.best, q.best), n: Math.max(p.n, q.n) })),
    badges: pick(a.badges, b.badges, Math.min), skill: pick(a.skill, b.skill, (p, q) => (p[0] + p[1] >= q[0] + q[1] ? p : q)),
  };
}
