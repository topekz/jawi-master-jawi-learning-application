/** Letter-joining logic (Pedoman 3.1–3.10). Pure functions, no DOM. */
export type Form = 'tunggal' | 'awal' | 'tengah' | 'akhir';
export const ZWJ = '\u200d';

/** Kelompok A (3.2): only ever joins to the letter before it. */
export const RIGHT_ONLY = new Set([...'اأإآدذرزوۏةىؤ']);
/** Kelompok C (3.2): never joins. */
export const NON_JOINING = new Set(['ء']);
const DIACRITIC = /[\u064b-\u0652\u0670]/;
const LETTER = /[\u0620-\u064a\u0671-\u06d3\u0750-\u077f]/;

export const isLetter = (c: string) => !!c && LETTER.test(c);
export const isDual = (c: string) => isLetter(c) && !RIGHT_ONLY.has(c) && !NON_JOINING.has(c);
export const joinsPrev = (c: string) => isLetter(c) && !NON_JOINING.has(c);

export interface Glyph { char: string; form: Form; marks: string; display: string }

/** The contextual form of every letter in a word, plus a stand-alone string that renders it. */
export function shape(word: string): Glyph[] {
  const units: { char: string; marks: string }[] = [];
  for (const c of word) {
    if (DIACRITIC.test(c) && units.length) units[units.length - 1].marks += c;
    else units.push({ char: c, marks: '' });
  }
  return units.map((u, i) => {
    const prev = units[i - 1]?.char, next = units[i + 1]?.char;
    const r = !!prev && isDual(prev) && joinsPrev(u.char);
    const l = isDual(u.char) && !!next && joinsPrev(next);
    const form: Form = r && l ? 'tengah' : r ? 'akhir' : l ? 'awal' : 'tunggal';
    return { ...u, form, display: (r ? ZWJ : '') + u.char + u.marks + (l ? ZWJ : '') };
  });
}

/** Connected runs: "رومه" → ["ر","و","مه"]. */
export function segments(word: string): string[] {
  const out: string[] = [];
  shape(word).forEach((g) => {
    if (g.form === 'tunggal' || g.form === 'awal') out.push(g.char + g.marks);
    else out[out.length - 1] += g.char + g.marks;
  });
  return out;
}

export function formOf(char: string, form: Form): string | null {
  if (form === 'tunggal') return char;
  if (NON_JOINING.has(char)) return null;
  if (form === 'akhir') return ZWJ + char;
  if (RIGHT_ONLY.has(char)) return null;
  return form === 'awal' ? char + ZWJ : ZWJ + char + ZWJ;
}

/** Fold look-alike code points so typed answers compare fairly. */
export function normalizeJawi(s: string): string {
  return s.normalize('NFC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u0640\ufeff]/g, '')
    .replace(/ك/g, 'ک').replace(/[ڬگ]/g, 'ݢ').replace(/پ/g, 'ڽ').replace(/ٴ/g, 'ء')
    .replace(/2/g, '٢').replace(/[،,.؟?!؛;:"“”«»()]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
