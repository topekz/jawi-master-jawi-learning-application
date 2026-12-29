/** Stroke tracing check and shape similarity. This is NOT handwriting recognition. */
export type Pt = [number, number];
export function resample(p: Pt[], n = 32): Pt[] {
  if (p.length < 2) return Array.from({ length: n }, () => p[0] ?? [0, 0]);
  const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const L = s.at(-1)!; const out: Pt[] = []; let k = 1;
  for (let i = 0; i < n; i++) {
    const t = (L * i) / (n - 1); while (k < s.length - 1 && s[k] < t) k++;
    const f = s[k] === s[k - 1] ? 0 : (t - s[k - 1]) / (s[k] - s[k - 1]);
    out.push([p[k - 1][0] + f * (p[k][0] - p[k - 1][0]), p[k - 1][1] + f * (p[k][1] - p[k - 1][1])]);
  }
  return out;
}
export const length = (p: Pt[]) => p.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
const mean = (a: Pt[], b: Pt[]) => a.reduce((s, p, i) => s + Math.hypot(p[0] - b[i][0], p[1] - b[i][1]), 0) / a.length;

export interface StrokeResult { ok: boolean; score: number; msg: string }
/** Coordinates are in the 300×300 letter box. */
export function checkStroke(user: Pt[], target: Pt[]): StrokeResult {
  const u = resample(user), t = resample(target);
  const fwd = mean(u, t), rev = mean(u, [...t].reverse() as Pt[]);
  const lu = length(user), lt = length(target);
  const score = Math.max(0, Math.round(100 - Math.max(0, fwd - 5) * 2.6));
  if (Math.hypot(u[0][0] - t[0][0], u[0][1] - t[0][1]) > 48 && rev < fwd) return { ok: false, score: 0, msg: 'Arahnya terbalik. Mulakan dari titik emas dan ikut anak panah.' };
  if (Math.hypot(u[0][0] - t[0][0], u[0][1] - t[0][1]) > 48) return { ok: false, score: 0, msg: 'Mulakan dari titik emas.' };
  if (lu < lt * 0.6) return { ok: false, score, msg: 'Belum habis. Teruskan garisan sampai ke hujung.' };
  if (fwd > 26) return { ok: false, score, msg: 'Garisan tersasar. Cuba ikut titik-titik perlahan-lahan.' };
  return { ok: true, score, msg: score >= 85 ? 'Kemas sekali!' : 'Bagus, urutan betul.' };
}
export function checkDot(user: Pt[], dot: Pt): StrokeResult {
  const cx = user.reduce((s, p) => s + p[0], 0) / user.length, cy = user.reduce((s, p) => s + p[1], 0) / user.length;
  const d = Math.hypot(cx - dot[0], cy - dot[1]);
  if (length(user) > 60) return { ok: false, score: 0, msg: 'Sekarang giliran titik. Sentuh sahaja, jangan tarik garisan.' };
  return d < 34 ? { ok: true, score: Math.round(100 - d), msg: 'Titik di tempatnya.' } : { ok: false, score: 0, msg: 'Titik itu jauh daripada tempatnya.' };
}
const box = (P: Pt[]) => { const x = P.map((p) => p[0]), y = P.map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
function fit(P: Pt[]): Pt[] { const [a, b, c, d] = box(P); const z = 200 / Math.max(c - a, d - b, 1); return P.map(([x, y]) => [(x - (a + c) / 2) * z, (y - (b + d) / 2) * z]); }
const near = (p: Pt, Q: Pt[]) => Math.min(...Q.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));

/** Size- and position-independent similarity (0–100) plus a dot count check. */
export function similarity(user: Pt[][], tpl: { s: Pt[][]; d: Pt[] }): { score: number; dots: number; want: number } {
  const dots = user.filter((s) => length(s) < 26), body = user.filter((s) => length(s) >= 26);
  if (!body.length) return { score: 0, dots: dots.length, want: tpl.d.length };
  const U = fit(body.flatMap((s) => resample(s, 48))), T = fit(tpl.s.flatMap((s) => resample(s, 48)));
  const d = (U.reduce((s, p) => s + near(p, T), 0) / U.length + T.reduce((s, p) => s + near(p, U), 0) / T.length) / 2;
  let score = 100 - Math.max(0, d - 4) * 4.2;
  if (dots.length !== tpl.d.length) score -= 20;
  return { score: Math.max(0, Math.round(score)), dots: dots.length, want: tpl.d.length };
}
