import { useEffect, useRef, useState } from 'react';
import STROKES from '../data/strokes.json';
import { checkDot, checkStroke, resample, similarity, type Pt } from '../engine/handwriting';
import { formOf, segments, shape, type Form } from '../engine/shaping';
import { letterOf } from '../lib/data';
import { finishWriting } from '../lib/game';
import { saveWork } from '../lib/store';
import { Icon, J, toast } from './kit';

/** The source strokes come from a font skeleton; a light Gaussian removes its pixel wobble and keeps the ends. */
function smooth(p: Pt[], sig = 13): Pt[] {
  const L = p.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0), n = Math.max(8, Math.round(L / 4)), r = resample(p, n), st = L / (n - 1), w = Math.ceil((2.5 * sig) / st);
  return r.map((_, i) => { const m = Math.min(w, i, n - 1 - i); let x = 0, y = 0, t = 0; for (let k = -m; k <= m; k++) { const g = Math.exp(-((k * st) ** 2) / (2 * sig * sig)); x += r[i + k][0] * g; y += r[i + k][1] * g; t += g; } return [+(x / t).toFixed(1), +(y / t).toFixed(1)]; });
}
export const S = Object.fromEntries(Object.entries(STROKES as unknown as Record<string, { s: Pt[][]; d: Pt[] }>).map(([k, v]) => [k, { s: v.s.map((p) => smooth(p)), d: v.d }]));
const path = (p: Pt[]) => 'M' + p.map((q) => q.join(' ')).join('L');
const len = (p: Pt[]) => p.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);

/** Plays the pen movement of a letter: body strokes first, then the dots. */
export function LetterAnim({ c, size = 220, auto = true }: { c: string; size?: number; auto?: boolean }) {
  const [n, set] = useState(auto ? 1 : 0); const t = S[c]; useEffect(() => { set(auto ? 1 : 0); }, [c, auto]);
  if (!t) return null; let at = 0;
  const L = t.s.map((p) => { const l = len(p), d = Math.max(0.5, l / 260), o = { p, l, d, at }; at += d + 0.25; return o; });
  return <button type="button" onClick={() => set((x) => x + 1)} aria-label={`Mainkan cara menulis ${letterOf(c)?.nama}`} className="group relative block rounded-2xl bg-paper" style={{ width: size, maxWidth: '100%', aspectRatio: '1', boxShadow: 'inset 0 0 0 1.5px var(--line)' }}>
    <svg viewBox="0 0 300 300" className="size-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {t.s.map((p, i) => <path key={i} d={path(p)} stroke="var(--line)" strokeWidth="20" />)}{t.d.map((d, i) => <circle key={i} cx={d[0]} cy={d[1]} r="12" fill="var(--line)" />)}
      {n > 0 && <g key={c + n}>{L.map(({ p, l, d, at }, i) => <path key={i} d={path(p)} stroke="var(--brand)" strokeWidth="16" strokeDasharray={l + 1} style={{ ['--len' as any]: l + 1, animation: `lukis ${d}s ${at}s ease-in-out both` }} />)}
        {t.d.map((d, i) => <circle key={i} cx={d[0]} cy={d[1]} r="11" fill="var(--brand)" style={{ animation: `muncul .15s ${at + i * 0.3}s both` }} />)}</g>}
      {t.s.length > 0 && <circle cx={t.s[0][0][0]} cy={t.s[0][0][1]} r="6" fill="var(--gold-fill)" />}
    </svg><span className="absolute end-2 top-2 text-brand"><Icon n="ulang" size={20} /></span></button>;
}

const FN: Record<Form, string> = { tunggal: 'Tunggal', awal: 'Awal', tengah: 'Tengah', akhir: 'Akhir' };
/** Shown right to left, the way the letter would sit in a word. */
export const Forms = ({ c, small }: { c: string; small?: boolean }) => <div dir="rtl" className="grid grid-cols-4 gap-2 text-center">{(['tunggal', 'awal', 'tengah', 'akhir'] as Form[]).map((f) => { const g = formOf(c, f); return <div key={f} className="rounded-xl bg-sunk px-1 pb-2"><div className="jawi overflow-visible" style={{ fontSize: small ? 28 : 36 }}>{g ?? <span className="text-mute text-base">tiada</span>}</div><div dir="ltr" className="text-[14px] text-mute">{FN[f]}</div></div>; })}</div>;

/** Letters glide from their separate shapes into the joined word. */
export function JoinAnim({ w, size = 44, auto = true }: { w: string; size?: number; auto?: boolean }) {
  const [on, set] = useState(false); const g = shape(w);
  useEffect(() => { set(false); if (!auto) return; const t = setTimeout(() => set(true), 900); return () => clearTimeout(t); }, [w, auto]);
  return <div><div className="grid min-h-28 place-items-center rounded-2xl bg-sunk px-3 py-4" style={{ fontSize: size }}>
    <div dir="rtl" lang="ms-Arab" className="jawi flex flex-wrap items-center justify-center" style={{ fontSize: '1em', columnGap: on ? 0 : '.5em', transition: 'column-gap .7s cubic-bezier(.5,0,.2,1)' }}>
      {on ? segments(w).map((s, i, all) => <span key={'s' + i} style={{ animation: 'muncul .35s both', paddingInlineEnd: i < all.length - 1 ? '.06em' : 0 }}>{s}</span>) : g.map((x, i) => <span key={i} className="text-gold">{x.char + x.marks}</span>)}
    </div></div>
    <div className="mt-2 flex flex-wrap gap-2"><button type="button" className="btn btn-soft" onClick={() => set((x) => !x)}>{on ? 'Pisahkan huruf' : 'Sambungkan'}</button></div></div>;
}

type Mode = 'jejak' | 'titik' | 'bebas';
const W = 300;
/**
 * Writing pad. `jejak` checks order and direction of each stroke; `titik` and `bebas` only compare the finished shape.
 * It never tries to recognise what was written.
 */
export function Pad({ c, mode, onDone, size }: { c: string; mode: Mode; onDone?: (score: number) => void; size?: number }) {
  const word = !S[c]; const [H, setH] = useState<[number, number]>([W, W]);
  const cv = useRef<HTMLCanvasElement>(null), ink = useRef<Pt[][]>([]), cur = useRef<Pt[] | null>(null), pid = useRef<number | null>(null);
  const [step, setStep] = useState(0), [msg, setMsg] = useState(''), [ok, setOk] = useState<boolean | null>(null), [scores, setScores] = useState<number[]>([]), [n, setN] = useState(0), [res, setRes] = useState<number | null>(null), [shown, setShown] = useState(true);
  const t = S[c]; const targets = t ? [...t.s.map((p) => ({ k: 's' as const, p })), ...t.d.map((d) => ({ k: 'd' as const, d }))] : [];
  const done = mode === 'jejak' && !word && step >= targets.length;
  useEffect(() => { setH(word ? [Math.max(420, Math.min(700, [...c].length * 78 + 120)), 260] : [W, W]); clear(); }, [c, mode]);
  function clear() { ink.current = []; cur.current = null; setStep(0); setMsg(''); setOk(null); setScores([]); setRes(null); setN(0); setShown(true); }
  const fontPx = () => Math.min(118, (H[0] - 60) / ([...c].length * 0.52));

  function glyph(x: CanvasRenderingContext2D, how: 'fill' | 'dot') { x.save(); x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `400 ${fontPx()}px "Noto Naskh Arabic"`; if (how === 'fill') x.fillText(c, H[0] / 2, 160); else { x.setLineDash([2, 6]); x.lineWidth = 2; x.strokeText(c, H[0] / 2, 160); } x.restore(); }
  function draw() {
    const k = cv.current; if (!k) return; const r = devicePixelRatio || 1, w = k.clientWidth, z = w / H[0]; const pw = Math.round(w * r), ph = Math.round(H[1] * z * r); if (k.width !== pw || k.height !== ph) { k.width = pw; k.height = ph; }
    const x = k.getContext('2d')!; x.setTransform(r * z, 0, 0, r * z, 0, 0); x.clearRect(0, 0, H[0], H[1]); x.lineCap = x.lineJoin = 'round';
    // Resolve theme colours through a probe, since canvas cannot read light-dark().
    const col = (v: string) => { k.style.color = `var(${v})`; const s = getComputedStyle(k).color; k.style.color = ''; return s; };
    const base = word ? 160 : 0; if (base) { x.strokeStyle = col('--line'); x.lineWidth = 1.5; x.beginPath(); x.moveTo(16, base); x.lineTo(H[0] - 16, base); x.stroke(); }
    const line = (p: Pt[], s: string, lw: number, dash: number[] = []) => { x.strokeStyle = s; x.lineWidth = lw; x.setLineDash(dash); x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); if (p.length === 1) x.lineTo(p[0][0] + 0.1, p[0][1]); x.stroke(); x.setLineDash([]); };
    const dot = (p: Pt, s: string, r0: number) => { x.fillStyle = s; x.beginPath(); x.arc(p[0], p[1], r0, 0, 7); x.fill(); };
    if (mode === 'jejak' || res !== null) { if (word) { x.fillStyle = col('--line'); glyph(x, 'fill'); } else { t.s.forEach((p) => line(p, col('--line'), 22)); t.d.forEach((d) => dot(d, col('--line'), 13)); } }
    else if (mode === 'titik') { if (word) { x.strokeStyle = col('--gold'); glyph(x, 'dot'); } else { t.s.forEach((p) => line(p, col('--gold'), 4, [1, 11])); t.d.forEach((d) => { x.strokeStyle = col('--gold'); x.lineWidth = 2.5; x.setLineDash([2, 5]); x.beginPath(); x.arc(d[0], d[1], 10, 0, 7); x.stroke(); x.setLineDash([]); }); } }
    ink.current.forEach((p) => line(p, col('--brand'), word ? 9 : 13)); if (cur.current) line(cur.current, col('--ink'), word ? 9 : 13);
    if (mode === 'jejak' && !word && !done) {
      const g = targets[step]; const go = col('--gold');
      if (g.k === 'd') { x.strokeStyle = go; x.lineWidth = 4; x.beginPath(); x.arc(g.d[0], g.d[1], 19, 0, 7); x.stroke(); }
      else { line(g.p, go, 3, [2, 9]); dot(g.p[0], go, 9); const L = len(g.p); let a = 0, i = 1; const want = Math.min(L * 0.5, 60); while (i < g.p.length - 1 && a < want) { a += Math.hypot(g.p[i][0] - g.p[i - 1][0], g.p[i][1] - g.p[i - 1][1]); i++; } const e = g.p[i], b = g.p[Math.max(0, i - 3)], an = Math.atan2(e[1] - b[1], e[0] - b[0]); x.fillStyle = go; x.beginPath(); x.moveTo(e[0] + 13 * Math.cos(an), e[1] + 13 * Math.sin(an)); x.lineTo(e[0] + 11 * Math.cos(an + 2.4), e[1] + 11 * Math.sin(an + 2.4)); x.lineTo(e[0] + 11 * Math.cos(an - 2.4), e[1] + 11 * Math.sin(an - 2.4)); x.fill(); }
    }
  }
  useEffect(() => { draw(); }); useEffect(() => { const o = new ResizeObserver(() => draw()); cv.current && o.observe(cv.current); document.fonts?.ready.then(draw); return () => o.disconnect(); });
  const at = (e: React.PointerEvent): Pt => { const b = cv.current!.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * H[0], ((e.clientY - b.top) / b.height) * H[1]]; };
  function down(e: React.PointerEvent) { if (pid.current !== null || done || res !== null) return; e.preventDefault(); pid.current = e.pointerId; try { cv.current!.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } cur.current = [at(e)]; draw(); }
  function move(e: React.PointerEvent) { if (e.pointerId !== pid.current || !cur.current) return; for (const v of (e.nativeEvent.getCoalescedEvents?.().length ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent])) cur.current.push(at(v as any)); draw(); }
  function up(e: React.PointerEvent) {
    if (e.pointerId !== pid.current) return; pid.current = null; const p = cur.current; cur.current = null; if (!p) return;
    if (mode === 'jejak' && !word) {
      const g = targets[step], r = g.k === 'd' ? checkDot(p, g.d) : checkStroke(p, g.p); setMsg(r.msg); setOk(r.ok);
      if (r.ok) { ink.current.push(p); const s = [...scores, r.score]; setScores(s); setStep(step + 1); if (step + 1 === targets.length) { const m = Math.round(s.reduce((a, b) => a + b, 0) / s.length); setMsg(`Siap! Ketepatan jejak ${m}%.`); finishWriting(c, m); onDone?.(m); } }
    } else ink.current.push(p);
    setN((v) => v + 1);
  }
  function judge() {
    let sc: number;
    if (word) {
      const mk = (f: (x: CanvasRenderingContext2D) => void) => { const k = document.createElement('canvas'); k.width = H[0]; k.height = H[1]; const x = k.getContext('2d', { willReadFrequently: true })!; x.lineCap = x.lineJoin = 'round'; f(x); return x.getImageData(0, 0, H[0], H[1]).data; };
      const thin = mk((x) => glyph(x, 'fill')), fat = mk((x) => { glyph(x, 'fill'); x.lineWidth = 16; x.lineJoin = 'round'; x.direction = 'rtl'; x.textAlign = 'center'; x.font = `400 ${fontPx()}px "Noto Naskh Arabic"`; x.strokeText(c, H[0] / 2, 160); });
      const pen = (w: number) => mk((x) => { x.lineWidth = w; ink.current.forEach((p) => { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); if (p.length < 3) x.lineTo(p[0][0] + 0.5, p[0][1]); x.stroke(); }); });
      const a = pen(20), b = pen(4); let g = 0, hit = 0, u = 0, inn = 0; for (let i = 3; i < thin.length; i += 4) { if (thin[i] > 90) { g++; if (a[i] > 90) hit++; } if (b[i] > 90) { u++; if (fat[i] > 90) inn++; } }
      sc = Math.round(100 * Math.min(hit / Math.max(1, g), 1) * (0.4 + 0.6 * (inn / Math.max(1, u))));
      setMsg(`Liputan bentuk ${sc}%. ${sc >= 75 ? 'Tulisan anda hampir menutup seluruh perkataan.' : 'Bandingkan dengan contoh, terutama titik dan sambungannya.'}`);
    } else {
      const r = similarity(ink.current, t); sc = r.score;
      setMsg(`Kemiripan bentuk ${sc}%. ${r.dots !== r.want ? `Titik sepatutnya ${r.want}, anda membuat ${r.dots}.` : sc >= 75 ? 'Bentuknya dekat dengan contoh.' : 'Bandingkan lengkung dan ekornya dengan contoh.'}`);
    }
    setRes(sc); setOk(sc >= 60); if (sc >= 40) { finishWriting(c, sc); onDone?.(sc); }
  }
  const has = n > 0 && ink.current.length > 0;
  return <div className="mx-auto w-full" style={{ maxWidth: size ?? (word ? 700 : 420) }}>
    <canvas ref={cv} role="img" aria-label={`Pad tulisan untuk ${letterOf(c)?.nama ?? c}. Tulis dengan jari, stilus atau tetikus.`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      className="block w-full rounded-2xl bg-paper" style={{ aspectRatio: `${H[0]}/${H[1]}`, touchAction: 'none', cursor: 'crosshair', boxShadow: `inset 0 0 0 2px ${ok === false ? 'var(--bad)' : 'var(--line)'}` }} />
    <p aria-live="polite" className={`mt-2 min-h-7 ${ok === false ? 'text-bad' : 'text-ink'}`}>{msg || (mode === 'jejak' && !word ? `Mulakan dari titik emas. Langkah ${Math.min(step + 1, targets.length)} daripada ${targets.length}.` : word ? 'Tulis dari kanan ke kiri, kemudian semak.' : 'Tulis hurufnya, kemudian semak.')}</p>
    <div className="mt-1 flex flex-wrap gap-2">
      {!(mode === 'jejak' && !word) && (res === null ? <button className="btn btn-main" disabled={!has} onClick={judge}>Semak bentuk</button> : <button className="btn btn-main" onClick={clear}>Cuba lagi</button>)}
      {mode === 'jejak' && !word && done && <button className="btn btn-main" onClick={clear}>Jejak sekali lagi</button>}
      <button className="btn btn-line" disabled={!has || (mode === 'jejak' && !word) || res !== null} hidden={mode === 'jejak' && !word} onClick={() => { ink.current.pop(); setN((v) => v + 1); }}><Icon n="undur" />Undur</button>
      <button className="btn btn-line" disabled={!has} onClick={clear}><Icon n="padam" />Padam</button>
      <button className="btn btn-line" disabled={!has || !shown} onClick={async () => { const r = await saveWork({ id: Date.now(), label: c, mode, box: H, strokes: ink.current, score: res ?? undefined }); setShown(false); toast(r ? 'Tulisan disimpan dalam galeri.' : 'Disimpan untuk sesi ini sahaja; pelayar tidak membenarkan simpanan kekal.'); }}><Icon n="simpan" />Simpan</button>
    </div></div>;
}
export const Word = ({ children, size = 40 }: { children: string; size?: number }) => <J style={{ fontSize: size }}>{children}</J>;
