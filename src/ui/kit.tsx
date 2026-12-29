import { useEffect, useRef, useState, type ReactNode } from 'react';
import { play, sourceOf } from '../lib/audio';
import { LEX } from '../lib/data';

const AR = /([\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff\u200d]+(?:[\s\u200d]+[\u0600-\u06ff\u0750-\u077f\u200d]+)*)/;
/** One Jawi run, right-to-left and never clipped. */
export const J = ({ children, className = '', klasik, style }: { children: ReactNode; className?: string; klasik?: boolean; style?: React.CSSProperties }) => <span lang="ms-Arab" dir="rtl" style={style} className={`jawi ${klasik ? 'klasik' : ''} ${className}`}>{children}</span>;
/** Malay prose with Jawi mixed in: each Jawi run gets its own direction and font. */
export const Mix = ({ t }: { t: string }) => <>{t.split(AR).map((x, i) => (i % 2 ? <J key={i} className="leading-none">{x}</J> : x))}</>;
export const jw = (r: string) => LEX[r.toLowerCase()]?.j ?? '';

const P: Record<string, string> = {
  utama: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z', belajar: 'M12 6c-2-1.6-5-2-8-2v14c3 0 6 .4 8 2 2-1.6 5-2 8-2V4c-3 0-6 .4-8 2zm0 0v14',
  latihan: 'm4 20 1-4L16 5l3 3L8 19zM14 7l3 3', ujian: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3', tutor: 'M4 5h16v11H10l-5 4v-4H4z', rujukan: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6',
  tetapan: 'M4 7h9m5 0h2M4 17h2m5 0h9M15.5 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', main: 'M8 5v14l11-7z', siput: 'M4 9v6h4l5 4V5L8 9z', bunyi: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11',
  kiri: 'm14 6-6 6 6 6', kanan: 'm10 6 6 6-6 6', tutup: 'M6 6l12 12M18 6 6 18', ya: 'm5 12.500 4.500 4.500L19 7.500', kunci: 'M7 11h10v9H7zM9 11V8a3 3 0 0 1 6 0v3', ulang: 'M5 12a7 7 0 1 0 2.200-5.100M5 4v4h4', api: 'M12 3c1 4 5 5.500 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 1.500 2C10.500 8 10.500 5.500 12 3z',
  padam: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', undur: 'M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10', simpan: 'M12 4v11m0 0 4-4m-4 4-4-4M5 20h14', mik: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3', cari: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm5-2 4 4', hantar: 'M12 20V5m0 0-6 6m6-6 6 6', mata: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
};
export const Icon = ({ n, size = 22, className = '' }: { n: keyof typeof P | string; size?: number; className?: string }) => <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}><path d={P[n]} /></svg>;

let push: (m: string) => void = () => {};
export const toast = (m: string) => push(m);
export function Toasts() {
  const [m, set] = useState<{ t: string; n: number } | null>(null); const n = useRef(0);
  useEffect(() => { push = (t) => set({ t, n: ++n.current }); }, []);
  useEffect(() => { if (!m) return; const x = setTimeout(() => set(null), 3800); return () => clearTimeout(x); }, [m]);
  return <div role="status" aria-live="polite" className="fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 pointer-events-none md:bottom-8">{m && <div key={m.n} className="masuk max-w-md rounded-xl bg-ink px-4 py-3 text-bg shadow-lg"><Mix t={m.t} /></div>}</div>;
}
const NOVOICE = 'Audio ini belum ada dan peranti anda tiada suara Melayu, jadi bunyinya tidak dapat dimainkan.';
let warned = false;
export async function say(k: string, slow = false) {
  const r = await play(k, slow);
  if (r === 'tiada') toast(NOVOICE); else if (r === 'peranti' && !warned) { warned = true; toast('Bunyi ini daripada suara peranti anda. Sebutannya mungkin kurang tepat.'); }
  return r;
}
/** Play and, optionally, slow. Shows honestly when nothing can be played. */
export function Audio({ k, slow, label, big, onField }: { k: string; slow?: boolean; label?: string; big?: boolean; onField?: boolean }) {
  const [on, set] = useState(0); const src = sourceOf(k);
  const go = async (s: boolean) => { set(s ? 2 : 1); await say(k, s); set(0); };
  const c = onField ? 'bg-onfield/15 text-onfield' : 'bg-tint text-brand';
  return <span className="inline-flex items-center gap-2">
    <button type="button" className={label ? `btn ${c}` : `icon-btn ${c}`} style={big ? { width: 84, height: 84 } : undefined} aria-label={label ? undefined : 'Dengar'} title={src === 'tiada' ? 'Audio belum ada' : 'Dengar'} onClick={() => go(false)}>
      <Icon n="bunyi" size={big ? 40 : 22} className={on === 1 ? 'animate-pulse' : src === 'tiada' ? 'opacity-40' : ''} />{label}</button>
    {slow && <button type="button" className={`btn ${c}`} onClick={() => go(true)}><span className={on === 2 ? 'animate-pulse' : ''}>Perlahan</span></button>}
  </span>;
}

export const Bar = ({ v, label, tone = 'brand' }: { v: number; label: string; tone?: 'brand' | 'gold' | 'field' }) => <div role="progressbar" aria-label={label} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100} className={`h-2.5 overflow-hidden rounded-full ${tone === 'field' ? 'bg-onfield/20' : 'bg-sunk'}`}><div className={`h-full rounded-full transition-[width] duration-500 ${tone === 'brand' ? 'bg-brandfill' : 'bg-goldfill'}`} style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%` }} /></div>;
export const Head = ({ t, sub, back, right }: { t: string; sub?: string; back?: string; right?: ReactNode }) => <header className="mb-5 flex flex-wrap items-start gap-x-3 gap-y-2 pt-6">
  {back && <a href={back} className="icon-btn -ms-2 text-brand" aria-label="Kembali"><Icon n="kiri" /></a>}
  <div className="flex-1 basis-60"><h1><Mix t={t} /></h1>{sub && <p className="mt-1.5 max-w-prose text-mute"><Mix t={sub} /></p>}</div>{right}</header>;
export const Chips = <T extends string>({ all, v, on, label }: { all: [T, string][]; v: T; on: (x: T) => void; label: string }) => <div role="group" aria-label={label} className="flex flex-wrap gap-2">{all.map(([k, t]) => <button key={k} type="button" className="chip" aria-pressed={k === v} onClick={() => on(k)}><Mix t={t} /></button>)}</div>;
/** A two-step button in place of a browser confirm dialog. */
export function Sure({ children, ask, onYes, className = 'btn btn-line' }: { children: ReactNode; ask: string; onYes: () => void; className?: string }) {
  const [a, set] = useState(false);
  return a ? <span className="inline-flex flex-wrap items-center gap-2"><span>{ask}</span><button className="btn bg-badtint text-bad" onClick={() => { set(false); onYes(); }}>Ya, teruskan</button><button className="btn btn-line" onClick={() => set(false)}>Batal</button></span> : <button className={className} onClick={() => set(true)}>{children}</button>;
}
export const go = (h: string) => { location.hash = h.replace(/^#/, ''); };
export function copy(t: string) { navigator.clipboard?.writeText(t).then(() => toast('Disalin.'), () => toast('Pelayar ini tidak membenarkan salinan. Pilih teks dan salin sendiri.')); }

/** Bintang khatam: eight points for eight levels, each filling with gold as its level is learned. */
export function Star({ v, size = 260, children, cur }: { v: number[]; size?: number; children?: ReactNode; cur?: number }) {
  const pt = (r: number, a: number) => { const t = ((a - 90) * Math.PI) / 180; return [100 + r * Math.cos(t), 100 + r * Math.sin(t)]; };
  return <div className="relative grid place-items-center" style={{ width: size, height: size, maxWidth: '100%' }}>
    <svg viewBox="0 0 200 200" className="absolute inset-0 size-full" role="img" aria-label={`Kemajuan lapan tahap: ${v.map((x, i) => `Tahap ${i + 1} ${Math.round(x * 100)}%`).join(', ')}`} style={{ animation: 'khatam .7s cubic-bezier(.2,.8,.2,1)' }}>
      {v.map((x, i) => {
        // Points run right to left, like the script.
        const a = -i * 45, id = `b${i}`, c = pt(52, a), l = pt(68, a - 22.5), r = pt(68, a + 22.5), t = pt(96, a), p = [c, r, t, l].map((q) => q.join()).join(' ');
        const len = 96 - 50; const reach = 50 + len * x;
        return <g key={i}><clipPath id={id}><circle cx="100" cy="100" r={reach} /></clipPath><polygon points={p} fill="var(--on-field)" fillOpacity={i + 1 === cur ? 0.22 : 0.11} /><polygon points={p} fill="var(--gold-fill)" clipPath={`url(#${id})`} /><polygon points={p} fill="none" stroke="var(--on-field)" strokeOpacity={i + 1 === cur ? 0.95 : 0.35} strokeWidth={i + 1 === cur ? 1.8 : 1} strokeLinejoin="round" /></g>;
      })}
      <circle cx="100" cy="100" r="47" fill="none" stroke="var(--gold-fill)" strokeOpacity=".55" strokeWidth="1" />
    </svg><div className="relative text-center">{children}</div></div>;
}
