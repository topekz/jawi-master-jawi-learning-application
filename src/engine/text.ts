import { LEX } from '../lib/data';
import { addShortPrefix, addSuffix, spell, type Suffix } from './speller';
import { normalizeJawi } from './shaping';

export type Src = 'sah' | 'senarai' | 'bentuk' | 'jangkaan' | 'lain';
export interface Tok { rumi: string; jawi: string; src: Src }
const PUNCT: Record<string, string> = { ',': '،', '?': '؟', ';': '؛', '%': '٪' };
const digits = (s: string) => s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);

let kamus: Map<string, string> | null = null;
let kamusRev: Map<string, string[]> | null = null;
/** 65k-word community list; loaded only when the converter needs it. */
export async function loadKamus(): Promise<boolean> {
  if (kamus) return true;
  try {
    const r = await fetch('kamus.csv');
    if (!r.ok) return false;
    setKamus(await r.text());
    return true;
  } catch { return false; }
}
export function setKamus(csv: string) {
  kamus = new Map(csv.split('\n').map((l) => { const i = l.indexOf(','); return [l.slice(0, i), l.slice(i + 1)] as [string, string]; }));
  kamusRev = null;
}
export const inKamus = (w: string) => kamus?.get(w);

const known = (w: string): [string, Src] | null => LEX[w] ? [LEX[w].j, 'sah'] : kamus?.has(w) ? [kamus.get(w)!, 'senarai'] : null;

/** Derive an affixed form from a known base (13.x, 14.x, 15.x, 16.x). */
function derive(w: string): string | null {
  for (const s of ['kah', 'lah', 'nya', 'kan', 'ku', 'mu', 'an', 'i'] as Suffix[]) {
    if (w.length > s.length + 2 && w.endsWith(s)) {
      const b = w.slice(0, -s.length), k = known(b) ?? (s.length > 2 ? wrap(derive(b)) : null);
      if (k) return addSuffix(b, k[0], s).jawi;
    }
  }
  for (const p of ['di', 'ke', 'se'] as const) {
    if (w.startsWith(p) && w.length > 4) { const k = known(w.slice(2)); if (k) return addShortPrefix(p, k[0]).jawi; }
  }
  if (w.startsWith('ber') && known(w.slice(3))) { const j = known(w.slice(3))![0]; return 'بر' + j; }
  if (w.startsWith('ter') && known(w.slice(3))) return 'تر' + known(w.slice(3))![0];
  return null;
}
const wrap = (j: string | null): [string, Src] | null => (j ? [j, 'bentuk'] : null);

export function wordToJawi(raw: string): Tok {
  const w = raw.toLowerCase().normalize('NFC');
  const plain = w.replace(/é/g, 'e');
  const k = known(plain);
  if (k) return { rumi: raw, jawi: k[0], src: k[1] };
  const h = plain.split('-');
  if (h.length === 2 && h[0] === h[1]) { const t = wordToJawi(h[0]); return { rumi: raw, jawi: t.jawi + '٢', src: t.src === 'sah' ? 'bentuk' : t.src }; }
  if (h.length > 1) { const t = h.map(wordToJawi); return { rumi: raw, jawi: t.map((x) => x.jawi).join('-'), src: t.some((x) => x.src === 'jangkaan') ? 'jangkaan' : 'bentuk' }; }
  const d = derive(plain);
  if (d) return { rumi: raw, jawi: d, src: 'bentuk' };
  return { rumi: raw, jawi: spell(w).jawi, src: 'jangkaan' };
}

/** Tokenise Rumi text and spell it; di/ke join the word that follows (14.1). */
export function toJawi(text: string): Tok[] {
  const parts = text.match(/[a-zA-Zé]+(?:[-'’][a-zA-Zé]+)*|\d+|\s+|[^\sa-zA-Zé\d]/g) ?? [];
  const out: Tok[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (/^[a-zA-Zé]/.test(p)) {
      const low = p.toLowerCase();
      if ((low === 'di' || low === 'ke') && /^\s+$/.test(parts[i + 1] ?? '') && /^[a-zA-Zé]/.test(parts[i + 2] ?? '')) {
        const t = wordToJawi(parts[i + 2]);
        out.push({ rumi: `${p} ${parts[i + 2]}`, jawi: addShortPrefix(low, t.jawi).jawi, src: t.src }); i += 2;
      } else out.push(wordToJawi(p));
    } else if (/^\s+$/.test(p)) out.push({ rumi: p, jawi: p.includes('\n') ? '\n' : ' ', src: 'lain' });
    else out.push({ rumi: p, jawi: digits(PUNCT[p] ?? p), src: 'lain' });
  }
  return out;
}
export const jawiText = (t: string) => toJawi(t).map((x) => x.jawi).join('');
export const isWordTok = (t: Tok) => t.src !== 'lain';

let lexRev: Map<string, string[]> | null = null;
/** All Rumi readings of a Jawi word. Jawi is often ambiguous, so this returns a list. */
export function readings(jawi: string): string[] {
  const n = normalizeJawi(jawi);
  if (!lexRev) { lexRev = new Map(); for (const [r, l] of Object.entries(LEX)) { const k = normalizeJawi(l.j); lexRev.set(k, [...(lexRev.get(k) ?? []), r]); } }
  if (kamus && !kamusRev) { kamusRev = new Map(); for (const [r, j] of kamus) kamusRev.set(j, [...(kamusRev.get(j) ?? []), r]); }
  const get = (x: string) => [...new Set([...(lexRev!.get(x) ?? []), ...(kamusRev?.get(x) ?? [])])];
  const direct = get(n);
  if (direct.length) return direct;
  if (n.endsWith('٢')) return get(n.slice(0, -1)).map((r) => `${r}-${r}`);
  for (const [h, r] of [['د', 'di '], ['ک', 'ke ']] as const) if (n.startsWith(h)) {
    const rest = n.slice(1).replace(/^أ/, 'ا'); const g = get(rest); if (g.length) return g.map((x) => r + x);
  }
  for (const [s, r] of [['ڽ', 'nya'], ['کو', 'ku'], ['مو', 'mu'], ['له', 'lah'], ['که', 'kah']] as const) if (n.endsWith(s)) {
    const g = get(n.slice(0, -s.length)); if (g.length) return g.map((x) => x + r);
  }
  return [];
}
