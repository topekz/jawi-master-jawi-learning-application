import { ARCHAIC, CONFUSE, LETTERS, LEX, PASSAGES, RULES, SENTS, WORDS, letterOf, ruleOf, sentOf, wordOf, type QuizSpec, type Rule } from '../lib/data';
import { diagnose, explainWord } from './explain';
import { formOf, isDual, normalizeJawi, segments, shape, type Form } from './shaping';
import { addSuffix, spell, syllabify, type Suffix } from './speller';
import { jawiText, readings, toJawi, wordToJawi } from './text';
import audioMap from '../data/audio.json';

export interface Explain { correct: string; correctJawi?: boolean; why: string; rule?: Rule; example?: { jawi: string; rumi: string } }
interface Base { id: string; type: string; prompt: string; big?: string; bigJawi?: boolean; audio?: string; items: string[]; ex: Explain }
export interface Choice extends Base { kind: 'choice'; opts: string[]; optJawi: boolean; ans: string; opt2?: Record<string, string> }
export interface Typed extends Base { kind: 'type'; kb: 'jawi' | 'rumi'; ans: string; accept: string[] }
export interface Order extends Base { kind: 'order'; tiles: string[]; ans: string[]; joiner: '' | ' '; rtl: boolean }
export interface Match extends Base { kind: 'match'; pairs: [string, string][]; rightJawi: boolean }
export type Question = Choice | Typed | Order | Match;

export type Rng = () => number;
export function seeded(seed: string): Rng {
  let h = 2166136261; for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const shuffle = <T,>(a: T[], r: Rng): T[] => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const pick = <T,>(a: T[], r: Rng): T => a[Math.floor(r() * a.length)];
const uniq = <T,>(a: T[]) => [...new Set(a)];

const AUDIO = audioMap as unknown as Record<string, [string, number, number, number]>;
/** Only clips that passed the speech-recognition check are used in listening questions. */
export const verified = (k: string) => AUDIO[k]?.[3] === 1;

const J = (r: string) => LEX[r]?.j ?? wordToJawi(r).jawi;
const POS: Record<Form, string> = { tunggal: 'bersendirian', awal: 'di awal', tengah: 'di tengah', akhir: 'di akhir' };

function confusers(c: string, r: Rng, n = 3, ok: (x: string) => boolean = () => true): string[] {
  const near = shuffle(uniq(CONFUSE.filter((g) => g.includes(c)).flat()).filter((x) => x !== c && ok(x)), r);
  const far = shuffle(LETTERS.map((l) => l.c).filter((x) => x !== c && !near.includes(x) && ok(x)), r);
  return [...near, ...far].slice(0, n);
}
const letterEx = (c: string): Explain => {
  const l = letterOf(c)!; const w = l.contoh[0];
  return { correct: `${c}  (${l.nama})`, correctJawi: false, why: l.nota, rule: ruleOf(c === 'ڽ' ? 'nya' : c === 'ء' ? 'hamzah' : c === 'ة' ? 'tamarbutah' : 'sambung'), example: w ? { jawi: J(w), rumi: w } : undefined };
};
export function wordEx(w: string, showRumi = false): Explain {
  const e = explainWord(w); const rule = e?.rule;
  const other = rule?.contoh.find((x) => x !== w && LEX[x]);
  return { correct: showRumi ? w : J(w), correctJawi: !showRumi, why: e?.why ?? 'Ikut ejaan dalam daftar kata.', rule, example: other ? { jawi: J(other), rumi: other } : undefined };
}
const sentEx = (rumi: string, asRumi: boolean): Explain => ({
  correct: asRumi ? rumi : jawiText(rumi), correctJawi: !asRumi, why: 'Baca dari kanan ke kiri, satu perkataan demi satu. Kata sendi di dan ke dirangkaikan dengan kata selepasnya.', rule: ruleOf(/\b(di|ke) /i.test(rumi) ? 'sendi' : 'arah'), example: { jawi: jawiText('Saya makan nasi.'), rumi: 'Saya makan nasi.' },
});

/** Wrong spellings a learner might really write. Never returns a valid spelling of the same word. */
export function misspell(w: string, r: Rng, n = 3): string[] {
  const right = J(w), out = new Set<string>();
  const l = LEX[w]; const st = l ? spell(l.p ?? w, { loan: !!l.loan, homograf: !!l.homo }) : null;
  if (st && normalizeJawi(st.jawi) !== normalizeJawi(right)) out.add(st.jawi);
  const plainA = [...w].reduce((s, c, i) => s + (/[aiueo]/.test(c) ? (i === 0 && c !== 'a' ? 'ا' : '') + ({ a: 'ا', i: 'ي', u: 'و', o: 'و', e: '' } as any)[c] : ''), '');
  void plainA;
  if (/[aeiou]$/.test(w) && w.endsWith('a')) out.add(right.endsWith('ا') ? right.slice(0, -1) : right + 'ا');
  if (right.includes('ء')) out.add(right.replace('ء', ''));
  if (right.includes('أ')) out.add(right.replace('أ', 'ا'));
  if (/ق$/.test(right)) out.add(right.slice(0, -1) + 'ک'); else if (/ک$/.test(right) && /k$/.test(w)) out.add(right.slice(0, -1) + 'ق');
  if (/ة$/.test(right)) { out.add(right.slice(0, -1) + 'ت'); out.add(right.slice(0, -1) + 'ه'); }
  for (const [a, b] of [['ڤ', 'ف'], ['چ', 'ج'], ['ڠ', 'غ'], ['ڽ', 'ن'], ['ݢ', 'ک'], ['ۏ', 'و'], ['ش', 'س'], ['ص', 'س'], ['ط', 'ت'], ['ح', 'ه'], ['ع', 'ا'], ['ذ', 'ز'], ['ظ', 'ز'], ['ب', 'ت']]) if (right.includes(a)) out.add(right.replace(a, b));
  const i = right.search(/[ايو](?!$)/);
  if (i > 0) out.add(right.slice(0, i) + right.slice(i + 1));
  if (/[^aeiou]a[^aeiou]+$/.test(w) && /[^اةء]$/.test(right)) out.add(right.slice(0, -1) + 'ا' + right.slice(-1));
  const bad = (x: string) => normalizeJawi(x) === normalizeJawi(right) || !x;
  const all = [...out].filter((x) => !bad(x));
  // Rule-based mistakes first (they were added first), the rest at random.
  return uniq([...all.slice(0, 2), ...shuffle(all.slice(2), r)]).slice(0, n);
}

const similar = (w: string, pool: string[], r: Rng, n: number, key: (x: string) => string = (x) => x) => {
  const target = J(w), k = key(w);
  const cand = uniq([...pool, ...WORDS.map((x) => x.rumi.toLowerCase())]).filter((x) => x !== w && key(x) !== k && J(x) !== target);
  const score = (x: string) => (pool.includes(x) ? 1 : 0) + (x[0] === w[0] ? 1.4 : 0) + (x.at(-1) === w.at(-1) ? 0.8 : 0) - Math.abs(J(x).length - target.length) * 0.5 + r() * 1.5;
  const s = cand.map((x) => [x, score(x)] as const).sort((a, b) => b[1] - a[1]).map(([x]) => x);
  const out: string[] = []; const seen = new Set([k]);
  for (const x of s) if (!seen.has(key(x))) { seen.add(key(x)); out.push(x); if (out.length === n) break; }
  return out;
};

const V3 = { a: 'َ', i: 'ِ', u: 'ُ' } as const;
const VN = { a: 'fathah', i: 'kasrah', u: 'dammah' } as const;
const VL = { a: 'ا', i: 'ي', u: 'و' } as const;
const CJ: Record<string, string> = Object.fromEntries([['b', 'ب'], ['c', 'چ'], ['d', 'د'], ['g', 'ݢ'], ['h', 'ه'], ['j', 'ج'], ['k', 'ک'], ['l', 'ل'], ['m', 'م'], ['n', 'ن'], ['p', 'ڤ'], ['r', 'ر'], ['s', 'س'], ['t', 'ت'], ['w', 'و'], ['y', 'ي'], ['ng', 'ڠ'], ['ny', 'ڽ']]);
export const sylJawi = (s: string) => CJ[s.slice(0, -1)] + VL[s.at(-1) as 'a'];

let uid = 0;
type Ctx = { q: QuizSpec; r: Rng; letters: string[]; words: string[]; sents: string[] };
type Gen = (c: Ctx) => Question | null;
const mk = <T extends { kind: string }>(type: string, x: T): T & { id: string; type: string } => ({ id: `q${++uid}`, type, ...x });
const choice = (type: string, r: Rng, o: Omit<Choice, 'kind' | 'id' | 'type' | 'opts'> & { wrong: string[] }): Choice | null => {
  const { wrong, ...rest } = o; const opts = uniq([o.ans, ...wrong.filter((x) => x && x !== o.ans)]);
  return opts.length < 2 ? null : (mk(type, { kind: 'choice' as const, ...rest, opts: shuffle(opts, r) }) as Choice);
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

const G: Record<string, Gen> = {
  'huruf-nama': ({ letters, r }) => { const c = pick(letters, r), l = letterOf(c)!; return choice('huruf-nama', r, { prompt: 'Apakah nama huruf ini?', big: c, bigJawi: true, ans: l.nama, optJawi: false, wrong: confusers(c, r).map((x) => letterOf(x)!.nama), items: ['l:' + c], ex: letterEx(c) }); },
  'nama-huruf': ({ letters, r }) => { const c = pick(letters, r), l = letterOf(c)!; return choice('nama-huruf', r, { prompt: `Pilih huruf ${l.nama} (bunyi ${l.rumi}).`, ans: c, optJawi: true, wrong: confusers(c, r), items: ['l:' + c], ex: letterEx(c) }); },
  'dengar-huruf': ({ letters, r }) => {
    const ok = letters.filter((c) => verified(letterOf(c)!.audio)); if (!ok.length) return null;
    const c = pick(ok, r), a = letterOf(c)!.audio; const same = letterOf(c)!.nama.split(' ')[0];
    return choice('dengar-huruf', r, { prompt: 'Dengar, kemudian pilih hurufnya.', audio: a, ans: c, optJawi: true, wrong: confusers(c, r, 3, (x) => letterOf(x)!.audio !== a && letterOf(x)!.nama.split(' ')[0] !== same), items: ['l:' + c], ex: letterEx(c) });
  },
  'padan-huruf': ({ letters, r }) => { const s = shuffle(letters, r).slice(0, 4); if (s.length < 3) return null; return mk('padan-huruf', { kind: 'match' as const, prompt: 'Padankan huruf dengan namanya.', pairs: s.map((c) => [c, letterOf(c)!.nama] as [string, string]), rightJawi: false, items: s.map((c) => 'l:' + c), ex: letterEx(s[0]) }); },
  'huruf-dalam-kata': ({ letters, r }) => { const c = pick(letters.filter((x) => letterOf(x)!.contoh.length), r); if (!c) return null; const w = pick(letterOf(c)!.contoh, r); const has = new Set(J(w)); return choice('huruf-dalam-kata', r, { prompt: `Huruf manakah ada dalam perkataan ini (${w})?`, big: J(w), bigJawi: true, ans: c, optJawi: true, wrong: confusers(c, r, 3, (x) => !has.has(x)), items: ['l:' + c], ex: letterEx(c) }); },
  bentuk: ({ letters, r }) => {
    const c = pick(letters.filter((x) => formOf(x, 'akhir')), r); if (!c) return null;
    const fs = (['awal', 'tengah', 'akhir'] as Form[]).filter((f) => formOf(c, f)); const f = pick(fs, r);
    return choice('bentuk', r, { prompt: `Ini bentuk ${f} bagi huruf apa?`, big: formOf(c, f)!, bigJawi: true, ans: c, optJawi: true, wrong: confusers(c, r, 3, (x) => (f === 'akhir' ? !!formOf(x, f) : isDual(x)) && !(f !== 'akhir' && c === 'ي' && x === 'ى')), items: ['f:' + c], ex: { ...letterEx(c), why: `${letterOf(c)!.nama} ${POS[f]} ditulis ${formOf(c, f)}. Cari titik dan lengkungnya.` } });
  },
  'bentuk-cari': ({ letters, r }) => {
    const c = pick(letters.filter(isDual), r); if (!c) return null; const f = pick(['awal', 'tengah', 'akhir'] as Form[], r);
    return choice('bentuk-cari', r, { prompt: `Bagaimanakah ${c} (${letterOf(c)!.nama}) ditulis ${POS[f]} kata?`, ans: formOf(c, f)!, optJawi: true, wrong: [...(['tunggal', 'awal', 'tengah', 'akhir'] as Form[]).filter((x) => x !== f).map((x) => formOf(c, x)!)], items: ['f:' + c], ex: { ...letterEx(c), correct: formOf(c, f)!, correctJawi: true, why: `Di awal, huruf bersambung ke kiri sahaja. Di tengah, kedua-dua belah. Di akhir, ke kanan sahaja.` } });
  },
  'padan-bentuk': ({ letters, r }) => { const s = shuffle(letters.filter(isDual), r).slice(0, 4); if (s.length < 3) return null; const f = pick(['awal', 'tengah'] as Form[], r); return mk('padan-bentuk', { kind: 'match' as const, prompt: `Padankan huruf dengan bentuk ${f}nya.`, pairs: s.map((c) => [c, formOf(c, f)!] as [string, string]), rightJawi: true, items: s.map((c) => 'f:' + c), ex: letterEx(s[0]) }); },
  'sambung-ya': ({ letters, r }) => { const c = pick(letters, r), y = isDual(c); return mk('sambung-ya', { kind: 'choice' as const, prompt: `Adakah ${c} (${letterOf(c)!.nama}) menyambung ke huruf selepasnya?`, big: c, bigJawi: true, opts: ['Ya', 'Tidak'], optJawi: false, ans: y ? 'Ya' : 'Tidak', items: ['f:' + c], ex: { correct: y ? 'Ya' : 'Tidak', why: y ? `${c} ialah huruf Kelompok B: ia menyambung di kedua-dua belah.` : c === 'ء' ? 'Hamzah ialah Kelompok C: ia tidak menyambung dengan mana-mana huruf.' : `${c} ialah huruf Kelompok A: ia hanya menyambung dengan huruf sebelumnya.`, rule: ruleOf('sambung'), example: { jawi: J('rumah'), rumi: 'rumah' } } }); },
  pecah: ({ words, r }) => { const w = pick(words, r); const n = segments(J(w)).length; return choice('pecah', r, { prompt: `Berapakah rangkaian (kumpulan huruf bersambung) dalam "${w}"?`, big: J(w), bigJawi: true, ans: String(n), optJawi: false, wrong: [n - 1, n + 1, n + 2].filter((x) => x > 0).map(String), items: ['w:' + w], ex: { correct: `${n}: ${segments(J(w)).join('  ')}`, why: 'Rangkaian terputus selepas setiap huruf Kelompok A (ا ة د ذ ر ز و ۏ ى) dan di sekeliling hamzah.', rule: ruleOf('sambung'), example: { jawi: J('dada'), rumi: 'dada' } } }); },
  'susun-kata': ({ words, r }) => { const w = pick(words.filter((x) => { const n = [...J(x)].length; return n >= 3 && n <= 9; }), r); if (!w) return null; const a = [...J(w)]; const extra = a.length < 7 ? confusers(a.find((c) => CONFUSE.some((g) => g.includes(c)) && letterOf(c)) ?? 'ب', r, 2, (x) => !a.includes(x)) : []; return mk('susun-kata', { kind: 'order' as const, prompt: `Bina perkataan "${w}".`, tiles: shuffle([...a, ...extra], r), ans: a, joiner: '' as const, rtl: true, audio: 'w:' + w, items: ['w:' + w], ex: wordEx(w) }); },
  baris: ({ q, r }) => { const c = pick(q.cons!, r), v = pick(['a', 'i', 'u'] as const, r); return choice('baris', r, { prompt: 'Apakah bunyi suku kata Arab ini?', big: CJ[c] + V3[v], bigJawi: true, ans: c + v, optJawi: false, wrong: ['a', 'i', 'u'].filter((x) => x !== v).map((x) => c + x), items: ['b:' + VN[v]], ex: { correct: c + v, why: `Tanda ini ialah ${VN[v]}, bunyi ${v}.`, rule: ruleOf('vokal-iu'), example: { jawi: 'مَ مِ مُ', rumi: 'ma, mi, mu' } } }); },
  'baris-nama': ({ q, r }) => { const c = CJ[pick(q.cons!, r)]; const T: [string, string, string][] = [['ْ', 'sukun', 'konsonan mati tanpa vokal'], ['ّ', 'syaddah', 'bunyi digandakan'], ['ً', 'tanwin fathah', 'bunyi -an'], ['ٍ', 'tanwin kasrah', 'bunyi -in'], ['ٌ', 'tanwin dammah', 'bunyi -un'], ['َ', 'fathah', 'bunyi a'], ['ِ', 'kasrah', 'bunyi i'], ['ُ', 'dammah', 'bunyi u']]; const t = pick(T, r); return choice('baris-nama', r, { prompt: 'Apakah nama tanda pada huruf ini?', big: c + t[0], bigJawi: true, ans: t[1], optJawi: false, wrong: shuffle(T.filter((x) => x !== t), r).slice(0, 3).map((x) => x[1]), items: ['b:' + t[1]], ex: { correct: t[1], why: `${cap(t[1])}: ${t[2]}.`, example: { jawi: 'بً بٍ بٌ', rumi: 'ban, bin, bun' } } }); },
  'dengar-suku': ({ q, r }) => { const all = q.cons!.flatMap((c) => ['a', 'i', 'u'].map((v) => c + v)); const ok = all.filter((s) => verified('k:' + s)); if (!ok.length) return null; const s = pick(ok, r); const same = ['a', 'i', 'u'].map((v) => s.slice(0, -1) + v).filter((x) => x !== s); return choice('dengar-suku', r, { prompt: 'Dengar, kemudian pilih suku kata yang betul.', audio: 'k:' + s, ans: sylJawi(s), optJawi: true, wrong: [...same, pick(all.filter((x) => x.slice(0, -1) !== s.slice(0, -1)), r)].map(sylJawi), items: ['k:' + s], ex: { correct: `${sylJawi(s)}  (${s})`, why: `Bunyi ${s.at(-1)} ditulis dengan huruf ${VL[s.at(-1) as 'a']}.`, rule: ruleOf('vokal-iu'), example: { jawi: 'بو', rumi: 'bu' } } }); },
  'suku-jawi': ({ q, r }) => { const all = q.cons!.flatMap((c) => ['a', 'i', 'u'].map((v) => c + v)); const s = pick(all, r); return choice('suku-jawi', r, { prompt: `Pilih suku kata "${s}".`, ans: sylJawi(s), optJawi: true, wrong: [...['a', 'i', 'u'].map((v) => s.slice(0, -1) + v).filter((x) => x !== s), pick(all.filter((x) => x.slice(0, -1) !== s.slice(0, -1)), r)].map(sylJawi), items: ['k:' + s], ex: { correct: `${sylJawi(s)}  (${s})`, why: `${CJ[s.slice(0, -1)]} + ${VL[s.at(-1) as 'a']} = ${sylJawi(s)}.`, rule: ruleOf('vokal-iu'), example: { jawi: 'کو', rumi: 'ku' } } }); },
  'isi-kosong': ({ words, r }) => {
    const w = pick(words, r), a = [...J(w)]; const cand = a.map((c, i) => [c, i] as const).filter(([c]) => letterOf(c) && a.filter((x) => x === c).length === 1); if (!cand.length || a.length < 3) return null;
    const vow = cand.filter(([c]) => 'اويىءقکة'.includes(c)); const [c, i] = pick(vow.length && r() < 0.7 ? vow : cand, r);
    const extra = 'اويىء'.includes(c) ? shuffle([...'اويىء'].filter((x) => x !== c), r).slice(0, 3) : confusers(c, r);
    const okx = extra.filter((x) => { const t = [...a]; t[i] = x; return normalizeJawi(t.join('')) !== normalizeJawi(J(w)); });
    return choice('isi-kosong', r, { prompt: `Huruf apakah yang tertinggal? (${w})`, big: a.map((x, k) => (k === i ? '⬚' : x)).join(' '), bigJawi: true, ans: c, optJawi: true, wrong: okx, items: ['w:' + w], ex: wordEx(w) });
  },
  'ejaan-betul': ({ words, r }) => { const w = pick(words, r); return choice('ejaan-betul', r, { prompt: `Ejaan manakah betul bagi "${w}"?`, ans: J(w), optJawi: true, wrong: misspell(w, r), items: ['w:' + w], ex: wordEx(w) }); },
  'jawi-rumi': ({ words, r }) => { const w = pick(words, r); const same = new Set(readings(J(w))); return choice('jawi-rumi', r, { prompt: 'Bagaimanakah perkataan ini dibaca?', big: J(w), bigJawi: true, ans: w, optJawi: false, wrong: similar(w, words, r, 6).filter((x) => !same.has(x)).slice(0, 3), items: ['w:' + w], ex: wordEx(w, true) }); },
  'rumi-jawi': ({ words, r }) => { const w = pick(words, r); return choice('rumi-jawi', r, { prompt: 'Pilih ejaan Jawi yang betul.', big: w, ans: J(w), optJawi: true, wrong: [...misspell(w, r, 1), ...similar(w, words, r, 2).map(J)], items: ['w:' + w], ex: wordEx(w) }); },
  'jawi-maksud': ({ words, r }) => { const w = pick(words.filter(wordOf), r); if (!w) return null; return choice('jawi-maksud', r, { prompt: 'Apakah maksud perkataan ini?', big: J(w), bigJawi: true, ans: cap(wordOf(w)!.arti), optJawi: false, wrong: similar(w, words.filter(wordOf), r, 3, (x) => wordOf(x)!.arti).map((x) => cap(wordOf(x)!.arti)), items: ['w:' + w], ex: wordEx(w, true) }); },
  'dengar-kata': ({ words, r }) => { const ok = words.filter((w) => verified('w:' + w)); if (!ok.length) return null; const w = pick(ok, r); return choice('dengar-kata', r, { prompt: 'Dengar, kemudian pilih ejaannya.', audio: 'w:' + w, ans: J(w), optJawi: true, wrong: [...misspell(w, r, 1), ...similar(w, words, r, 2).map(J)], items: ['w:' + w], ex: wordEx(w) }); },
  'padan-kata': ({ words, r }) => { const s: string[] = []; for (const w of shuffle(words, r)) if (!s.some((x) => J(x) === J(w))) { s.push(w); if (s.length === 4) break; } if (s.length < 3) return null; return mk('padan-kata', { kind: 'match' as const, prompt: 'Padankan perkataan Jawi dengan Rumi.', pairs: s.map((w) => [J(w), w] as [string, string]), rightJawi: false, items: s.map((w) => 'w:' + w), ex: wordEx(s[0], true) }); },
  'pepet-taling': ({ words, r }) => { const w = pick(words.filter((x) => (LEX[x]?.p ?? x).match(/[eé]/g)?.length === 1), r); if (!w) return null; const t = /é/.test(LEX[w].p ?? ''); return mk('pepet-taling', { kind: 'choice' as const, prompt: `Apakah jenis bunyi e dalam "${w}"?`, big: J(w), bigJawi: true, opts: ['e pepet (lemah)', 'é taling (jelas)'], optJawi: false, ans: t ? 'é taling (jelas)' : 'e pepet (lemah)', items: ['w:' + w], ex: { ...wordEx(w), correct: t ? 'é taling' : 'e pepet', correctJawi: false, why: t ? 'Bunyi e jelas, jadi ditulis dengan huruf ي.' : 'Bunyi e lemah. Di tengah kata ia tidak ditulis; di awal kata ia ditulis dengan alif.', rule: ruleOf('pepet') } }); },
  'susun-suku': ({ words, r }) => { const w = pick(words.filter((x) => LEX[x]?.r && syllabify(LEX[x].p ?? x).length >= 2), r); if (!w) return null; const l = LEX[w]; const parts = sylParts(w); if (parts.join('') !== l.j) return null; const o = pick(words.filter((x) => x !== w && LEX[x]?.r), r); const ex = o ? sylParts(o).filter((p) => !parts.includes(p)).slice(0, 1) : []; return mk('susun-suku', { kind: 'order' as const, prompt: `Susun suku kata untuk membina "${w}".`, tiles: shuffle([...parts, ...ex], r), ans: parts, joiner: '' as const, rtl: true, audio: 'w:' + w, items: ['w:' + w], ex: { ...wordEx(w), why: `${syllabify(l.p ?? w).join(' + ').replace(/é/g, 'e')} = ${l.j}` } }); },
  'taip-jawi': ({ words, r }) => { const w = pick(words, r); return mk('taip-jawi', { kind: 'type' as const, prompt: 'Taip perkataan ini dalam Jawi.', big: w, kb: 'jawi' as const, ans: J(w), accept: [J(w)], items: ['w:' + w], ex: wordEx(w) }); },
  'taip-rumi': ({ words, r }) => { const w = pick(words, r); return mk('taip-rumi', { kind: 'type' as const, prompt: 'Taip bacaannya dalam Rumi.', big: J(w), bigJawi: true, kb: 'rumi' as const, ans: w, accept: uniq([w, ...readings(J(w))]), items: ['w:' + w], ex: wordEx(w, true) }); },
  'imlak-kata': ({ words, r }) => { const ok = words.filter((w) => verified('w:' + w)); if (!ok.length) return null; const w = pick(ok, r); return mk('imlak-kata', { kind: 'type' as const, prompt: 'Dengar dan taip dalam Jawi.', audio: 'w:' + w, kb: 'jawi' as const, ans: J(w), accept: [J(w)], items: ['w:' + w, 'd:kata'], ex: wordEx(w) }); },
  'huruf-asal': ({ words, r }) => { const ar = words.filter((w) => /[ثحخذصضطظعغة]/.test(J(w))); if (!ar.length) return null; const w = pick(ar, r); const ml = WORDS.filter((x) => LEX[x.rumi.toLowerCase()]?.r && !LEX[x.rumi.toLowerCase()]?.loan).map((x) => x.rumi.toLowerCase()).filter((x) => !/[ثحخذصضطظعغة]/.test(J(x))); return choice('huruf-asal', r, { prompt: 'Yang manakah kata serapan Arab?', ans: J(w), optJawi: true, wrong: shuffle(ml, r).slice(0, 3).map(J), items: ['r:arab'], ex: { ...wordEx(w), why: `${w} mengandungi huruf ${[...J(w)].filter((c) => 'ثحخذصضطظعغة'.includes(c)).join(' ')}, yang lazimnya hadir dalam kata serapan Arab.`, rule: ruleOf('arab') } }); },
  peraturan: ({ q, words, r }) => {
    const id = pick(q.rules ?? [], r); const rule = ruleOf(id); if (!rule) return null;
    if (r() < 0.5) return choice('peraturan', r, { prompt: `Pilih pernyataan yang betul tentang "${rule.tajuk}".`, ans: rule.ringkas, optJawi: false, wrong: shuffle(RULES.filter((x) => x.id !== id), r).slice(0, 2).map((x) => x.ringkas), items: ['r:' + id], ex: { correct: rule.ringkas, why: rule.mudah, rule, example: LEX[rule.contoh[0]] ? { jawi: J(rule.contoh[0]), rumi: rule.contoh[0] } : undefined } });
    const w = pick(words.filter((x) => explainWord(x)?.rule.id === id), r); if (!w) return null;
    return choice('peraturan', r, { prompt: `Peraturan manakah menerangkan ejaan "${w}"?`, big: J(w), bigJawi: true, ans: rule.tajuk, optJawi: false, wrong: shuffle(RULES.filter((x) => x.id !== id && !['arah', 'sambung', 'vokal-a', 'vokal-iu', 'pepet', 'akhir-a'].includes(x.id)), r).slice(0, 3).map((x) => x.tajuk), items: ['r:' + id], ex: wordEx(w) });
  },
  imbuhan: ({ q, r }) => {
    const A: [string, string, string, string][] = q.rules?.[0] === 'awalan'
      ? [['di-', 'ambil', 'diambil', ''], ['di-', 'ajar', 'diajar', ''], ['di-', 'baca', 'dibaca', ''], ['se-', 'orang', 'seorang', ''], ['se-', 'ekor', 'seekor', ''], ['se-', 'buah', 'sebuah', ''], ['ke-', 'empat', 'keempat', ''], ['ke-', 'enam', 'keenam', '']]
      : q.rules?.[0] === 'akhiran-i' ? [['suka', '-i', 'sukai', 'i'], ['lalu', '-i', 'lalui', 'i'], ['harga', '-i', 'hargai', 'i'], ['rumah', '-nya', 'rumahnya', 'nya'], ['rumah', '-ku', 'rumahku', 'ku'], ['baca', '-lah', 'bacalah', 'lah']]
      : [['batu', '-an', 'batuan', 'an'], ['baca', '-an', 'bacaan', 'an'], ['makan', '-an', 'makanan', 'an'], ['minum', '-an', 'minuman', 'an'], ['tulis', '-an', 'tulisan', 'an']];
    const [a, b, w, suf] = pick(A, r); const good = J(w); const base = J(a.replace('-', ''));
    const wrong = suf ? uniq([base + (suf === 'an' ? 'ن' : 'ي'), base + (suf === 'an' ? 'ان' : 'ءي'), base + (suf === 'an' ? 'ءن' : 'اءي'), suf !== 'an' && suf !== 'i' ? base + 'ا' + addSuffix(a, '', suf as Suffix).jawi : '']) : misspell(w, r);
    return choice('imbuhan', r, { prompt: `${a} + ${b} = "${w}". Pilih ejaannya.`, ans: good, optJawi: true, wrong: shuffle(wrong.filter((x) => x && x !== good), r).slice(0, 3), items: ['r:' + (q.rules?.[0] ?? 'awalan'), 'w:' + w], ex: { ...wordEx(w), ...(suf && { why: addSuffix(a, base, suf as Suffix).why }) } });
  },
  'susun-ayat': ({ sents, r }) => orderSent('susun-ayat', pick(sents, r), r),
  'ayat-rumi': ({ sents, r }) => { const s = pick(sents, r); return choice('ayat-rumi', r, { prompt: 'Apakah bacaan ayat ini?', big: jawiText(s), bigJawi: true, ans: s, optJawi: false, wrong: shuffle(uniq([...sents, ...SENTS.map((x) => x.rumi)]).filter((x) => x !== s), r).sort((a, b) => Math.abs(a.length - s.length) - Math.abs(b.length - s.length)).slice(0, 3), items: ['s:' + s], ex: sentEx(s, true) }); },
  'dengar-ayat': ({ sents, r }) => { const ok = sents.filter((s) => verified('s:' + s)); if (!ok.length) return null; const s = pick(ok, r); return choice('dengar-ayat', r, { prompt: 'Dengar, kemudian pilih ayatnya.', audio: 's:' + s, ans: jawiText(s), optJawi: true, wrong: shuffle(uniq([...sents, ...SENTS.map((x) => x.rumi)]).filter((x) => x !== s), r).slice(0, 2).map(jawiText), items: ['s:' + s], ex: sentEx(s, false) }); },
  'isi-ayat': ({ sents, r }) => { const s = pick(sents, r); const t = toJawi(s); const c = t.map((x, i) => [x, i] as const).filter(([x]) => x.src !== 'lain' && !x.rumi.includes(' ') && x.rumi.length > 3 && LEX[x.rumi.toLowerCase()]); if (!c.length) return null; const [x, i] = pick(c, r); return choice('isi-ayat', r, { prompt: `Lengkapkan ayat: "${s}"`, big: t.map((y, k) => (k === i ? '۔۔۔۔' : y.jawi)).join(''), bigJawi: true, ans: x.jawi, optJawi: true, wrong: similar(x.rumi.toLowerCase(), [], r, 3).map(J), items: ['w:' + x.rumi.toLowerCase()], ex: wordEx(x.rumi.toLowerCase()) }); },
  'imlak-ayat': ({ sents, r }) => { const ok = sents.filter((s) => verified('s:' + s)); if (!ok.length) return null; const s = pick(ok, r); return typed('imlak-ayat', s, 'Dengar dan taip ayat ini dalam Jawi.', true); },
  'taip-ayat': ({ sents, r }) => typed('taip-ayat', pick(sents, r), 'Taip ayat ini dalam Jawi.', false),
  'ejaan-frasa': ({ q, r }) => { const f = pick(q.frasa!, r); const good = jawiText(f); const [p, w] = f.split(' '); const h = p === 'di' ? 'د' : 'ک'; return choice('ejaan-frasa', r, { prompt: `Pilih ejaan yang betul bagi "${f}".`, ans: good, optJawi: true, wrong: [`${h} ${J(w)}`, `${h}ي${J(w)}`, `${h}${J(w)}`].filter((x) => x !== good), items: ['r:sendi'], ex: { correct: good, correctJawi: true, why: ruleOf('sendi')!.ringkas, rule: ruleOf('sendi'), example: { jawi: jawiText('di rumah'), rumi: 'di rumah' } } }); },
  faham: ({ q, r }) => { const p = PASSAGES.find((x) => x.id === q.passage)!; const k = pick(p.qs, r); return choice('faham', r, { prompt: k.q, big: p.lines.map(jawiText).join(p.kind === 'pantun' || p.kind === 'klasik' ? '\n' : ' '), bigJawi: true, ans: cap(k.a), optJawi: false, wrong: k.d.map(cap), items: ['p:' + p.id], ex: { correct: cap(k.a), why: `Cari dalam petikan: ${p.lines.find((l) => l.toLowerCase().includes(k.a.toLowerCase().split(' ').at(-1)!)) ?? p.lines[0]}`, rule: ruleOf('arah'), example: { jawi: jawiText(p.lines[0]), rumi: p.lines[0] } } }); },
  'susun-baris': ({ q, r }) => { const p = PASSAGES.find((x) => x.id === q.passage)!; const l = p.lines.filter((x) => { const n = x.split(' ').length; return n >= 3 && n <= 10; }); return l.length ? orderSent('susun-baris', pick(l, r), r) : null; },
  'baris-rumi': ({ q, r }) => { const p = PASSAGES.find((x) => x.id === q.passage)!; const l = p.lines.filter((x) => x.includes(' ')); const s = pick(l, r); return choice('baris-rumi', r, { prompt: 'Apakah bacaan baris ini?', big: jawiText(s), bigJawi: true, ans: s, optJawi: false, wrong: shuffle(l.filter((x) => x !== s), r).slice(0, 3), items: ['p:' + p.id], ex: sentEx(s, true) }); },
  'lama-baharu': ({ r }) => { const O: [string, string, string, string][] = [['serai', 'سري', '5.1', 'diftong'], ['rayau', 'رايو', '5.2', 'diftong'], ['naik', 'نائيک', '6.3', 'qaf'], ['datuk', 'داتوء', '6.3', 'qaf'], ['lantik', 'لنتيق', '8.17', 'homograf']]; const o = pick(O, r), m = r() < 0.5; return choice('lama-baharu', r, { prompt: m ? `Pilih ejaan MODEN bagi "${o[0]}".` : `Pilih ejaan LAMA bagi "${o[0]}".`, ans: m ? J(o[0]) : o[1], optJawi: true, wrong: [m ? o[1] : J(o[0]), ...misspell(o[0], r, 3).filter((x) => x !== o[1]).slice(0, 1)], items: ['r:' + o[3]], ex: { correct: `${J(o[0])} (moden), ${o[1]} (lama)`, why: `Pedoman ${o[2]} menerangkan perubahan ini. Kedua-duanya betul mengikut zamannya, tetapi ejaan moden digunakan hari ini.`, rule: ruleOf(o[3]), example: { jawi: J('pulau'), rumi: 'pulau' } } }); },
  'klasik-maksud': ({ r }) => { const a = pick(ARCHAIC, r); return choice('klasik-maksud', r, { prompt: `Apakah maksud "${a.rumi}"?`, big: J(a.rumi), bigJawi: true, ans: a.maksud, optJawi: false, wrong: shuffle(ARCHAIC.filter((x) => x !== a), r).slice(0, 3).map((x) => x.maksud), items: ['a:' + a.rumi], ex: { correct: a.maksud, why: `${cap(a.rumi)} lazim ditemui dalam hikayat dan surat lama.`, rule: ruleOf('arab'), example: { jawi: J('hikayat'), rumi: 'hikayat' } } }); },
};

/** Jawi pieces of a word, split at its Rumi syllables. */
export function sylParts(w: string): string[] {
  const l = LEX[w], src = l?.p ?? w, e = spell(src, { loan: !!l?.loan, homograf: !!l?.homo });
  if (e.exception) return [e.jawi];
  const out: string[] = []; let si = 0, acc = '', got = '';
  for (const s of e.steps) { acc += s.jawi; got += s.rumi; if (got === e.syl[si]) { out.push(acc); acc = ''; got = ''; si++; } }
  if (acc) out.push(acc);
  // Hamzah carriers and one-letter pieces still read fine as tiles; empty ones do not.
  return out.filter(Boolean);
}
function orderSent(type: string, s: string, r: Rng): Order | null {
  const t = toJawi(s).filter((x) => x.src !== 'lain').map((x) => x.jawi); if (t.length < 2) return null;
  let tiles = shuffle(t, r); if (tiles.join() === t.join()) tiles = [...t].reverse();
  return mk(type, { kind: 'order' as const, prompt: `Susun: "${s}"`, tiles, ans: t, joiner: ' ' as const, rtl: true, audio: 's:' + s, items: ['s:' + s], ex: sentEx(s, false) }) as Order;
}
function typed(type: string, s: string, prompt: string, a: boolean): Typed {
  const j = normalizeJawi(jawiText(s));
  return mk(type, { kind: 'type' as const, prompt, ...(a ? { audio: 's:' + s } : { big: s }), kb: 'jawi' as const, ans: j, accept: [j], items: ['s:' + s, ...(a ? ['d:ayat'] : [])], ex: sentEx(s, false) }) as Typed;
}

export const TYPES = Object.keys(G);
export function build(q: QuizSpec, r: Rng = Math.random): Question[] {
  const c: Ctx = { q, r, letters: q.letters ?? [], words: (q.words ?? []).filter((w) => LEX[w]), sents: (q.sents ?? []).map((id) => (id.length < 5 ? sentOf(id)?.rumi : id) ?? id) };
  const need: Record<string, boolean> = {};
  const out: Question[] = []; const seen = new Set<string>();
  for (let tries = 0; out.length < q.n && tries < q.n * 14; tries++) {
    const type = q.types[tries % q.types.length]; if (need[type]) continue;
    let x: Question | null = null;
    try { x = G[type]?.(c) ?? null; } catch { x = null; }
    if (!x) continue;
    const key = x.type + '|' + x.prompt + '|' + (x.big ?? '') + '|' + (x.audio ?? '') + (x.kind === 'choice' ? x.ans : '');
    if (seen.has(key)) continue;
    seen.add(key); out.push(x);
  }
  return out;
}
/** Interleave several specs into one exam. */
export function exam(specs: QuizSpec[], n: number, r: Rng = Math.random): Question[] {
  const per = Math.max(1, Math.ceil(n / Math.max(1, specs.length)));
  const pools = shuffle(specs, r).map((s) => build({ ...s, types: shuffle(s.types, r), n: per }, r));
  const out: Question[] = [];
  for (let i = 0; out.length < n && i < per; i++) for (const p of pools) if (p[i] && out.length < n) out.push(p[i]);
  return out;
}
export function targeted(a: string, b: string, n: number, r: Rng = Math.random): Question[] {
  const L = [a, b].filter((c) => letterOf(c)); if (!L.length) return [];
  const words = Object.keys(LEX).filter((w) => L.some((c) => LEX[w].j.includes(c)) && w.length < 9);
  return build({ types: ['huruf-nama', 'dengar-huruf', 'huruf-dalam-kata', 'ejaan-betul', 'nama-huruf', 'isi-kosong', 'taip-jawi'], letters: L, words: shuffle(words, r).slice(0, 25), n }, r);
}
/** Turn due review ids back into questions. */
export function fromItems(ids: string[], n: number, r: Rng = Math.random): Question[] {
  const g = (p: string) => ids.filter((i) => i.startsWith(p)).map((i) => i.slice(2));
  const letters = uniq([...g('l:')]).filter(letterOf), forms = g('f:').filter(letterOf), words = g('w:').filter((w) => LEX[w]), rules = g('r:').filter(ruleOf), sents = g('s:'), arch = g('a:');
  const specs: QuizSpec[] = [];
  if (letters.length) specs.push({ types: ['huruf-nama', 'nama-huruf', 'dengar-huruf', 'huruf-dalam-kata'], letters, n });
  if (forms.length) specs.push({ types: ['bentuk', 'bentuk-cari', 'sambung-ya'], letters: forms, n });
  if (words.length) specs.push({ types: ['jawi-rumi', 'rumi-jawi', 'ejaan-betul', 'dengar-kata', 'taip-jawi', 'taip-rumi', 'susun-kata'], words, n });
  if (rules.length) specs.push({ types: ['peraturan'], rules, words: Object.keys(LEX), n });
  if (sents.length) specs.push({ types: ['ayat-rumi', 'susun-ayat'], sents, n });
  if (arch.length) specs.push({ types: ['klasik-maksud'], n });
  return specs.length ? exam(specs, n, r) : [];
}

export interface Verdict { ok: boolean; notes: string[]; swaps: [string, string][] }
export function check(q: Question, a: string | string[] | boolean): Verdict {
  if (q.kind === 'match') return { ok: a === true, notes: [], swaps: [] };
  if (q.kind === 'choice') {
    const ok = a === q.ans; const swaps: [string, string][] = [];
    if (!ok && typeof a === 'string') {
      const la = LETTERS.find((l) => l.c === a || l.nama === a)?.c, lb = LETTERS.find((l) => l.c === q.ans || l.nama === q.ans)?.c;
      if (la && lb) swaps.push([lb, la]); else if (q.optJawi && !/\s/.test(a)) return { ok, ...pickNotes(a, q.ans) };
    }
    return { ok, notes: [], swaps };
  }
  if (q.kind === 'order') { const s = (a as string[]).join(q.joiner), t = q.ans.join(q.joiner); const ok = normalizeJawi(s) === normalizeJawi(t); return ok || q.joiner === ' ' ? { ok, notes: ok ? [] : ['Semak urutan perkataan. Ingat, mula dari kanan.'], swaps: [] } : { ok, ...pickNotes(s, t) }; }
  if (q.kb === 'rumi') { const n = (x: string) => x.toLowerCase().replace(/é/g, 'e').replace(/[^a-z\s-]/g, '').replace(/\s+/g, ' ').trim(); const v = n(a as string); return { ok: q.accept.some((x) => n(x) === v), notes: [], swaps: [] }; }
  const v = normalizeJawi(a as string); const ok = q.accept.some((x) => normalizeJawi(x) === v);
  return { ok, ...(ok ? { notes: [], swaps: [] } : pickNotes(v, q.ans)) };
}
function pickNotes(a: string, b: string) { const d = diagnose(a, b); return { notes: d.notes.slice(0, 3), swaps: d.swaps.length <= 3 ? d.swaps : [] }; }
/** Glyph data for tile display. */
export const tileShape = shape;
