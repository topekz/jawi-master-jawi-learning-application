import { describe, expect, it } from 'vitest';
import { formOf, isDual, normalizeJawi, segments, shape } from '../src/engine/shaping';
import { spell, syllabify, addSuffix } from '../src/engine/speller';
import { jawiText, readings, setKamus, toJawi, wordToJawi } from '../src/engine/text';
import { diagnose, explainWord } from '../src/engine/explain';
import { build, check, misspell, seeded, sylParts } from '../src/engine/quiz';
import { blank, merge, review, touchStreak, weakSpots, DAY, dayKey } from '../src/engine/srs';
import { checkDot, checkStroke, similarity, type Pt } from '../src/engine/handwriting';
import { ARCHAIC, LESSONS, LETTERS, LEVELS, LEX, PASSAGES, RULES, SENTS, WORDS, letterOf, ruleOf, sentOf } from '../src/lib/data';
import STROKES from '../src/data/strokes.json';
import cases from './pedoman_cases.json';
import fs from 'node:fs';

describe('penyambungan huruf', () => {
  it('has all 37 letters, each with strokes and a correct joining group', () => {
    expect(LETTERS).toHaveLength(37); expect(new Set(LETTERS.map((l) => l.c)).size).toBe(37);
    for (const l of LETTERS) { expect(STROKES).toHaveProperty(l.c); expect(l.kelompok, l.c).toBe(l.c === 'ء' ? 'C' : isDual(l.c) ? 'B' : 'A'); }
  });
  it('gives every letter the right contextual form between two joining letters', () => {
    for (const { c, kelompok } of LETTERS) {
      const g = shape('ب' + c + 'ب');
      expect(g[1].form, c).toBe(kelompok === 'B' ? 'tengah' : kelompok === 'A' ? 'akhir' : 'tunggal');
      expect(g[2].form, c).toBe(kelompok === 'B' ? 'akhir' : 'tunggal');
      expect(!!formOf(c, 'awal')).toBe(kelompok === 'B'); expect(!!formOf(c, 'akhir')).toBe(kelompok !== 'C');
    }
  });
  it('breaks runs after group A letters', () => {
    expect(segments('رومه')).toEqual(['ر', 'و', 'مه']); expect(segments('دادا')).toEqual(['د', 'ا', 'د', 'ا']); expect(segments('مسجد')).toEqual(['مسجد']);
    for (const l of Object.values(LEX)) expect(segments(l.j.replace(/[\s٢-]/g, '')).join('')).toBe(l.j.replace(/[\s٢-]/g, ''));
  });
  it('folds look-alike code points', () => { expect(normalizeJawi('كاك')).toBe('کاک'); expect(normalizeJawi('گيگي')).toBe('ݢيݢي'); });
});

describe('ejaan', () => {
  it('matches the Pedoman examples it claims as rule-explained', () => {
    const list = (Array.isArray(cases) ? cases : Object.entries(cases)) as any[]; let same = 0, n = 0;
    for (const c of list) { const r = c.rumi ?? c.input ?? c[0], j = c.pedoman ?? c.expected ?? c[1]; if (typeof r !== 'string') continue; n++; if (LEX[r]?.s === 'P' && r !== 'bahagia') expect(normalizeJawi(LEX[r].j), r).toBe(normalizeJawi(j)); if (normalizeJawi(spell(r).jawi) === normalizeJawi(j)) same++; }
    expect(n).toBeGreaterThan(200); expect(same).toBeGreaterThanOrEqual(135);
  });
  it.each([['kata', 'کات'], ['dada', 'دادا'], ['kepala', 'کڤالا'], ['saya', 'ساي'], ['bunga', 'بوڠا'], ['guru', 'ݢورو'], ['laut', 'لاءوت'], ['pulau', 'ڤولاو'], ['rumah', 'رومه'], ['sekolah', 'سکوله'], ['nyamuk', 'ڽاموق'], ['cawan', 'چاون']])('%s → %s', (r, j) => expect(wordToJawi(r).jawi).toBe(j));
  it('joins di and ke, doubles with ٢ and adds suffixes by rule', () => { expect(jawiText('di rumah')).toBe('درومه'); expect(jawiText('ke sekolah')).toBe('کسکوله'); expect(jawiText('buku-buku')).toBe('بوکو٢'); expect(addSuffix('baca', LEX.baca.j, 'an').jawi).toBe('باچاءن'); expect(syllabify('makanan')).toEqual(['ma', 'ka', 'nan']); });
  it('covers every word of every lesson, sentence and passage with a checked spelling', () => {
    const miss = new Set<string>(); const texts = [...SENTS.map((s) => s.rumi), ...WORDS.flatMap((w) => [w.rumi, w.ayat]), ...PASSAGES.flatMap((p) => [...p.lines, ...(p.speakers ?? [])])];
    for (const t of texts) for (const k of toJawi(t)) if (k.src === 'jangkaan') miss.add(k.rumi);
    for (const l of LESSONS) for (const w of l.quiz.words ?? []) if (!LEX[w]) miss.add(w); for (const a of ARCHAIC) if (!LEX[a.rumi]) miss.add(a.rumi);
    expect([...miss]).toEqual([]);
  });
  it('uses only standard Malay Jawi letters', () => { const ok = new Set([...LETTERS.map((l) => l.c), 'أ', 'إ', 'ئ', 'ؤ', 'آ', '٢', '-', ' ']); for (const [r, l] of Object.entries(LEX)) for (const c of l.j) expect(ok.has(c), `${r}: ${c}`).toBe(true); });
  it('explains every word and names each typing mistake', () => {
    for (const w of Object.keys(LEX)) { const e = explainWord(w)!; expect(e.why.length, w).toBeGreaterThan(5); expect(e.rule, w).toBeTruthy(); }
    expect(diagnose('فاڤن', 'ڤاڤن').swaps).toEqual([['ڤ', 'ف']]);
  });
  it('reads Jawi back to Rumi, including ambiguous words', () => { expect(readings('رومه')).toContain('rumah'); expect(readings(LEX.buku.j)).toContain('buku'); setKamus(fs.readFileSync('public/kamus.csv', 'utf8')); expect(wordToJawi('zirafah').src).not.toBe('jangkaan'); });
});

describe('kuiz', () => {
  it('builds a full, answerable set for every lesson', () => {
    for (const l of LESSONS) for (let s = 0; s < 4; s++) {
      const qs = build(l.quiz, seeded(l.id + s)); expect(qs.length, l.id).toBeGreaterThanOrEqual(Math.min(6, l.quiz.n));
      for (const q of qs) {
        expect(check(q, q.kind === 'match' ? true : (q as any).ans).ok, q.prompt).toBe(true); expect(q.ex.why).toBeTruthy();
        if (q.kind === 'choice') { expect(new Set(q.opts).size).toBe(q.opts.length); expect(q.opts.filter((o) => check(q, o).ok), q.prompt + q.ans).toHaveLength(1); }
        if (q.kind === 'order') { const t = [...q.tiles]; for (const a of q.ans) { const i = t.indexOf(a); expect(i, q.prompt).toBeGreaterThanOrEqual(0); t.splice(i, 1); } }
      }
    }
  });
  it('never offers the right spelling as a wrong one', () => { for (const w of Object.keys(LEX)) for (const m of misspell(w, seeded(w), 4)) expect(normalizeJawi(m)).not.toBe(normalizeJawi(LEX[w].j)); });
  it('splits rule-spelled words into syllable tiles that rebuild the word', () => { let n = 0; for (const w of Object.keys(LEX)) if (LEX[w].r && sylParts(w).join('') === LEX[w].j) n++; expect(n).toBeGreaterThan(400); });
  it('lessons refer only to content that exists', () => { expect(LEVELS).toHaveLength(8); for (const l of LESSONS) { for (const b of l.blocks) { if (b.t === 'rule') expect(ruleOf(b.x)).toBeTruthy(); if (b.t === 'letters' || b.t === 'trace') for (const c of b.x) expect(letterOf(c)).toBeTruthy(); if (b.t === 'words' || b.t === 'join' || b.t === 'why') for (const w of b.x) expect(LEX[w], w).toBeTruthy(); if (b.t === 'sents') for (const s of b.x) expect(sentOf(s) ?? s).toBeTruthy(); if (b.t === 'passage') expect(PASSAGES.some((p) => p.id === b.x)).toBe(true); } for (const r of l.quiz.rules ?? []) expect(ruleOf(r)).toBeTruthy(); } for (const r of RULES) expect(r.ref).toMatch(/\d/); });
});

describe('ulangan berjarak', () => {
  it('needs spaced success before a thing counts as mastered', () => { const t = 1e12; let i = review(undefined, true, t); i = review(i, true, t + 1000); expect(i.s).toBe(2); i = review(i, true, t + 2000); expect(i.s).toBe(2); i = review(i, true, i.due + 1); expect(i.s).toBe(3); expect(i.due).toBeGreaterThan(t + 7 * DAY); expect(review(i, false, t).s).toBe(1); });
  it('counts streaks over midnight and resets after a gap', () => { const d = new Date(2026, 4, 10, 23, 50).getTime(); let s = blank(d); s = { ...s, streak: touchStreak(s, d) }; s = { ...s, streak: touchStreak(s, d + 12e5) }; expect(s.streak.n).toBe(2); expect(touchStreak(s, d + 4 * DAY).n).toBe(1); expect(dayKey(d)).toBe('2026-05-10'); });
  it('merges two devices and finds weak pairs', () => { const a = { ...blank(1), xp: 50, conf: { 'فڤ': 3 } }, b = { ...blank(2), xp: 80, lessons: { '1-1': { best: 1, tries: 1, t: 1 } } }; const m = merge(a, b); expect(m.xp).toBe(80); expect(m.lessons['1-1'].best).toBe(1); expect(weakSpots(m)[0].kind).toBe('pasangan'); });
});

describe('jejak tulisan', () => {
  const T = STROKES as unknown as Record<string, { s: Pt[][]; d: Pt[] }>;
  it('accepts a true trace and rejects reversed, short and stray strokes, for every letter', () => {
    for (const [c, t] of Object.entries(T)) { for (const p of t.s) { expect(checkStroke(p, p).ok, c).toBe(true); expect(checkStroke(p.slice(0, Math.floor(p.length / 3)), p).ok, c).toBe(false); expect(checkStroke(p.map(([x, y]) => [x + 70, y + 60] as Pt), p).ok, c).toBe(false); } for (const d of t.d) expect(checkDot([d], d).ok).toBe(true); expect(similarity([...t.s, ...t.d.map((d) => [d])], t).score, c).toBeGreaterThan(90); }
    expect(checkStroke([...T['ا'].s[0]].reverse(), T['ا'].s[0]).ok).toBe(false);
  });
  it('scores a different letter lower and notices missing dots', () => { const a = T['ب'], b = T['ج']; expect(similarity(b.s, a).score).toBeLessThan(60); expect(similarity(a.s, a).dots).toBe(0); });
});
