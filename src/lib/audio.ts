import map from '../data/audio.json';
/** key → [file, start, duration, passed the speech check]. */
const M = map as unknown as Record<string, [string, number, number, number]>;
export type Src = 'klip' | 'peranti' | 'tiada';
export const hasClip = (k: string) => !!M[k];
export const clipCount = () => Object.keys(M).length;

let el: HTMLAudioElement | null = null, ctx: OfflineAudioContext | null = null;
const files = new Map<string, Promise<AudioBuffer>>(), urls = new Map<string, string>();
let token = 0;

function wav(b: AudioBuffer, from: number, dur: number): Blob {
  const r = b.sampleRate, a = b.getChannelData(0).subarray(Math.floor(from * r), Math.floor((from + dur) * r));
  const d = new DataView(new ArrayBuffer(44 + a.length * 2)); const s = (o: number, t: string) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); d.setUint32(4, 36 + a.length * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, r, true); d.setUint32(28, r * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, a.length * 2, true);
  a.forEach((x, i) => d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return new Blob([d.buffer], { type: 'audio/wav' });
}
async function clip(k: string): Promise<string> {
  const hit = urls.get(k); if (hit) return hit;
  const [f, a, d] = M[k];
  let p = files.get(f);
  if (!p) {
    p = fetch(f).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => (ctx ??= new OfflineAudioContext(1, 1, 24000)).decodeAudioData(b));
    p.catch(() => files.delete(f)); files.set(f, p);
  }
  const u = URL.createObjectURL(wav(await p, a, d)); urls.set(k, u); return u;
}
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
/** iOS only lets an element play later if it first played inside a tap. */
export function unlock() { if (el) return; el = new Audio(); el.src = SILENT; el.play().catch(() => {}); }

export function voice(): { v: SpeechSynthesisVoice; ms: boolean } | null {
  try { const vs = speechSynthesis.getVoices(); const m = vs.find((v) => /^ms/i.test(v.lang)); if (m) return { v: m, ms: true }; const i = vs.find((v) => /^id/i.test(v.lang)); return i ? { v: i, ms: false } : null; } catch { return null; }
}
export const sourceOf = (k: string): Src => (hasClip(k) ? 'klip' : voice() ? 'peranti' : 'tiada');
export function stop() { token++; el?.pause(); try { speechSynthesis.cancel(); } catch { /* no speech */ } }

const spoken = (k: string) => { const t = k.slice(2); return k[0] === 'h' ? t.replace('-', ' ') : t; };
/** Plays a clip, else the device's Malay or Indonesian voice. Resolves with what was really heard. */
export async function play(k: string, slow = false): Promise<Src> {
  stop(); const me = ++token; unlock();
  if (hasClip(k)) {
    try {
      const u = await clip(k); if (me !== token) return 'klip';
      const a = el!; a.src = u; a.preservesPitch = true; a.playbackRate = slow ? 0.65 : 1; a.defaultPlaybackRate = a.playbackRate;
      await a.play(); await new Promise<void>((r) => { a.onended = a.onpause = a.onerror = () => r(); }); return 'klip';
    } catch { if (me !== token) return 'klip'; }
  }
  const v = voice(); if (!v) return 'tiada';
  return new Promise((r) => {
    const u = new SpeechSynthesisUtterance(spoken(k)); u.voice = v.v; u.lang = v.v.lang; u.rate = slow ? 0.55 : 0.9;
    u.onend = () => r('peranti'); u.onerror = () => r(me === token ? 'tiada' : 'peranti'); setTimeout(() => r('peranti'), 12000); speechSynthesis.speak(u);
  });
}
