import { build, exam, fromItems, seeded, targeted, type Question, type Verdict, type Rng } from '../engine/quiz';
import { DAY, PASS, dayKey, dueItems, emptyDay, mastered, review, touchStreak, liveStreak, weakSpots, type State } from '../engine/srs';
import { LESSONS, LETTERS, LEVELS, WORDS, lessonsOf, type Lesson } from './data';
import { getState, update } from './store';

export const SKILLS: Record<string, string> = { huruf: 'Mengenal huruf', sambung: 'Menyambung huruf', eja: 'Mengeja', baca: 'Membaca', dengar: 'Mendengar', aturan: 'Peraturan' };
const SKILL: Record<string, string[]> = {
  huruf: ['huruf-nama', 'nama-huruf', 'padan-huruf', 'huruf-dalam-kata', 'baris', 'baris-nama'], sambung: ['bentuk', 'bentuk-cari', 'padan-bentuk', 'sambung-ya', 'pecah'],
  eja: ['susun-kata', 'isi-kosong', 'ejaan-betul', 'rumi-jawi', 'susun-suku', 'taip-jawi', 'taip-ayat', 'suku-jawi', 'ejaan-frasa', 'isi-ayat', 'susun-ayat'],
  baca: ['jawi-rumi', 'jawi-maksud', 'padan-kata', 'taip-rumi', 'ayat-rumi', 'faham', 'susun-baris', 'baris-rumi', 'klasik-maksud'],
  dengar: ['dengar-huruf', 'dengar-suku', 'dengar-kata', 'imlak-kata', 'dengar-ayat', 'imlak-ayat'], aturan: ['peraturan', 'imbuhan', 'lama-baharu', 'pepet-taling', 'huruf-asal'],
};
const skillOf = (t: string) => Object.keys(SKILL).find((k) => SKILL[k].includes(t)) ?? 'eja';

export const day = (s: State) => s.days[dayKey()] ?? emptyDay();
const bump = (s: State, d: Partial<Record<'xp' | 'ok' | 'no' | 'ulang' | 'lulus' | 'tulis', number>>): State => {
  const k = dayKey(), c = { ...(s.days[k] ?? emptyDay()) }; for (const [a, n] of Object.entries(d)) (c as any)[a] += n;
  return { ...s, xp: s.xp + (d.xp ?? 0), days: { ...s.days, [k]: c }, streak: touchStreak(s) };
};

/** Record one answer. Only first tries change strength; a corrected retry earns a little XP. */
export function answer(q: Question, v: Verdict, first: boolean, reviewing = false) {
  update((s) => withBadges((() => {
    if (!first) return v.ok ? bump(s, { xp: 2 }) : s;
    const items = { ...s.items }, now = Date.now(); let ul = 0;
    for (const id of q.items) { if (id[0] === 'd' || id[0] === 'p') continue; if (reviewing || (items[id] && items[id].due <= now)) ul++; items[id] = review(items[id], v.ok, now); }
    const conf = { ...s.conf };
    for (const [a, b] of v.swaps) if (a && b && a !== b) { const k = [a, b].sort().join(''); conf[k] = (conf[k] ?? 0) + 1; }
    if (v.ok) for (const id of q.items) if (id.startsWith('l:')) for (const k in conf) if (k.includes(id[2])) { conf[k] -= 0.5; if (conf[k] <= 0) delete conf[k]; }
    const sk = skillOf(q.type), [a, b] = s.skill[sk] ?? [0, 0];
    return bump({ ...s, items, conf, skill: { ...s.skill, [sk]: v.ok ? [a + 1, b] : [a, b + 1] } }, v.ok ? { xp: 5, ok: 1, ulang: ul } : { no: 1, ulang: ul });
  })()));
}
const rec = (o: { best: number; tries: number; t: number } | undefined, r: number) => ({ best: Math.max(o?.best ?? 0, r), tries: (o?.tries ?? 0) + 1, t: Date.now() });
export function finishLesson(id: string, r: number) { update((s) => { const was = (s.lessons[id]?.best ?? 0) >= PASS; const p = r >= PASS; return withBadges(bump({ ...s, lessons: { ...s.lessons, [id]: rec(s.lessons[id], r) } }, p ? { xp: was ? 10 : 30, lulus: 1 } : {})); }); }
export function finishExam(id: string, r: number) { update((s) => { const was = (s.exams[id]?.best ?? 0) >= PASS; return withBadges(bump({ ...s, exams: { ...s.exams, [id]: rec(s.exams[id], r) } }, r >= PASS ? { xp: was ? 20 : 100, lulus: 1 } : {})); }); }
export function finishDaily() { update((s) => { const k = dayKey(); if (s.days[k]?.cabar) return s; const n = bump(s, { xp: 20 }); return withBadges({ ...n, days: { ...n.days, [k]: { ...n.days[k], cabar: 1 } } }); }); }
export function finishWriting(c: string, score: number) { update((s) => { const o = s.write[c]; return withBadges(bump({ ...s, write: { ...s.write, [c]: { best: Math.max(o?.best ?? 0, score), n: (o?.n ?? 0) + 1 } } }, { xp: 5, tulis: 1 })); }); }
export function rate(id: string, ok: boolean) { update((s) => withBadges(bump({ ...s, items: { ...s.items, [id]: review(s.items[id], ok) } }, { xp: ok ? 2 : 0, ulang: 1 }))); }

export const passed = (s: State, id: string) => (s.lessons[id]?.best ?? 0) >= PASS;
export const examPassed = (s: State, id: string) => (s.exams[id]?.best ?? 0) >= PASS;
export const levelOpen = (s: State, n: number) => n === 1 || examPassed(s, `tahap-${n - 1}`);
export const lessonOpen = (s: State, l: Lesson) => { if (!levelOpen(s, l.level)) return false; if (examPassed(s, `tahap-${l.level}`)) return true; const L = lessonsOf(l.level), i = L.findIndex((x) => x.id === l.id); return i === 0 || passed(s, L[i - 1].id) || passed(s, l.id); };
export const levelPct = (s: State, n: number) => (examPassed(s, `tahap-${n}`) ? 1 : lessonsOf(n).filter((l) => passed(s, l.id)).length / (lessonsOf(n).length + 1));
export const overall = (s: State) => LEVELS.reduce((a, l) => a + levelPct(s, l.n), 0) / LEVELS.length;
export const currentLevel = (s: State) => LEVELS.find((l) => !examPassed(s, `tahap-${l.n}`))?.n ?? 8;
export const letterDone = (s: State, c: string) => mastered(s.items['l:' + c]);
export const lettersDone = (s: State) => LETTERS.filter((l) => letterDone(s, l.c)).length;
export const wordsDone = (s: State) => WORDS.filter((w) => mastered(s.items['w:' + w.rumi.toLowerCase()])).length;
export const learning = (s: State, p: string) => Object.keys(s.items).filter((k) => k.startsWith(p) && !mastered(s.items[k])).length;
export const skillPct = (s: State, k: string) => { const [a, b] = s.skill[k] ?? [0, 0]; return a + b >= 5 ? a / (a + b) : null; };

export interface Next { href: string; label: string; why: string }
export function nextStep(s: State): Next {
  const due = dueItems(s).length;
  if (due >= 12) return { href: '#latihan-ulangkaji', label: 'Ulang kaji dahulu', why: `${due} perkara sudah sampai masa untuk diulang supaya tidak lupa.` };
  const n = currentLevel(s), l = lessonsOf(n).find((x) => !passed(s, x.id));
  if (l) return { href: `#p-${l.id}`, label: l.tajuk, why: l.matlamat };
  if (!examPassed(s, `tahap-${n}`)) return { href: `#ujian-tahap-${n}`, label: `Ujian Tahap ${n}`, why: 'Semua pelajaran sudah lulus. Lepasi ujian ini untuk membuka tahap seterusnya.' };
  if (!examPassed(s, 'akhir')) return { href: '#ujian-akhir', label: 'Peperiksaan akhir', why: 'Anda sudah menamatkan lapan tahap.' };
  return { href: '#latihan', label: 'Latihan bebas', why: 'Kursus sudah khatam. Kekalkan kemahiran dengan latihan ringkas setiap hari.' };
}

export function levelExam(n: number, r: Rng = Math.random): Question[] { return exam(lessonsOf(n).map((l) => l.quiz), 15, r); }
export function finalExam(r: Rng = Math.random): Question[] { return exam(LEVELS.flatMap((l) => lessonsOf(l.n).filter((_, i) => i % 2 === 0 || l.n > 5).map((x) => x.quiz)), 40, r); }
export function weekKey(t = Date.now()) { const d = new Date(t); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dayKey(d.getTime()); }
const known = (s: State) => LESSONS.filter((l) => passed(s, l.id) || examPassed(s, `tahap-${l.level}`));
export const canWeekly = (s: State) => known(s).length >= 3;
export function weeklyExam(s = getState(), r: Rng = Math.random): Question[] { const w = weakSpots(s).slice(0, 6).map((x) => (x.kind === 'pasangan' ? 'l:' + x.a : x.id)); const a = fromItems(w, 6, r); return [...a, ...exam(known(s).map((l) => l.quiz), 20 - a.length, r)]; }
export function dailyQuiz(s = getState()): Question[] { const r = seeded(dayKey()); const k = known(s); return exam((k.length ? k : LESSONS.slice(0, 2)).map((l) => l.quiz), 5, r); }
export function reviewQuiz(s = getState(), n = 12, r: Rng = Math.random): Question[] { return fromItems(dueItems(s).slice(0, 40), n, r); }
export function weakQuiz(s = getState(), n = 10, r: Rng = Math.random): Question[] {
  const w = weakSpots(s); const p = w.filter((x) => x.kind === 'pasangan').slice(0, 2);
  const a = p.flatMap((x) => targeted(x.a!, x.b!, Math.ceil(n / (p.length + 1)), r)); const ids = w.filter((x) => x.kind !== 'pasangan').map((x) => x.id);
  return [...a, ...fromItems(ids, Math.max(0, n - a.length), r)].slice(0, n);
}
/** Difficulty follows recent accuracy. */
export function ability(s: State): 1 | 2 | 3 { let ok = 0, no = 0; for (const k of Object.keys(s.days).sort().slice(-7)) { ok += s.days[k].ok; no += s.days[k].no; } const p = ok / Math.max(1, ok + no); const base = currentLevel(s) >= 6 ? 3 : currentLevel(s) >= 4 ? 2 : 1; return (ok + no < 10 ? base : Math.max(1, Math.min(3, base + (p > 0.88 ? 1 : p < 0.6 ? -1 : 0)))) as 1 | 2 | 3; }
export function wordsFor(d: 1 | 2 | 3): string[] { const w = WORDS.filter((x) => (d === 1 ? x.tahap <= 1 : d === 2 ? x.tahap <= 2 : x.tahap >= 2)); return (w.length > 15 ? w : WORDS).map((x) => x.rumi.toLowerCase()); }
export { build };

export const missions = (s: State) => { const d = day(s); return [
  { t: 'Ulang kaji 10 perkara', n: d.ulang, of: 10, href: '#latihan-ulangkaji' }, { t: 'Lulus satu kuiz', n: d.lulus, of: 1, href: '#belajar' }, { t: 'Tulis 3 huruf atau perkataan', n: d.tulis, of: 3, href: '#latihan-tulis' }]; };
export function week(s: State) { const a: { k: string; d: string; xp: number }[] = []; const st = new Date(weekKey() + 'T12:00:00').getTime(); for (let i = 0; i < 7; i++) { const k = dayKey(st + i * DAY); a.push({ k, d: 'INSRKJS'[i], xp: s.days[k]?.xp ?? 0 }); } return a; }
export const weekGoal = (s: State) => { const w = week(s); return { xp: w.reduce((a, d) => a + d.xp, 0), days: w.filter((d) => d.xp > 0).length, xpOf: 300, daysOf: 5 }; };

const RANKS: [number, string][] = [[0, 'Pemula'], [150, 'Pengenal huruf'], [500, 'Penyambung'], [1200, 'Pengeja'], [2500, 'Pembaca'], [4500, 'Penulis'], [7500, 'Juru khat'], [11000, 'Munsyi']];
export const rank = (xp: number) => { const i = RANKS.findLastIndex(([n]) => xp >= n); const nx = RANKS[i + 1]; return { n: i + 1, name: RANKS[i][1], from: RANKS[i][0], next: nx?.[0] ?? null, nextName: nx?.[1] }; };

export const BADGES: { id: string; nama: string; cara: string; huruf: string; ok: (s: State) => boolean }[] = [
  { id: 'mula', nama: 'Langkah pertama', cara: 'Lulus satu pelajaran', huruf: 'ا', ok: (s) => Object.values(s.lessons).some((l) => l.best >= PASS) },
  { id: 'sempurna', nama: 'Tanpa cela', cara: 'Dapat 100% dalam satu kuiz', huruf: 'ك', ok: (s) => [...Object.values(s.lessons), ...Object.values(s.exams)].some((l) => l.best >= 1) },
  { id: 'huruf6', nama: 'Enam huruf Melayu', cara: 'Kuasai چ ڠ ڤ ݢ ۏ ڽ', huruf: 'ڤ', ok: (s) => [...'چڠڤݢۏڽ'].every((c) => letterDone(s, c)) },
  { id: 'huruf37', nama: 'Abjad lengkap', cara: 'Kuasai semua 37 huruf', huruf: 'ي', ok: (s) => lettersDone(s) === LETTERS.length },
  { id: 'kata50', nama: 'Lima puluh kata', cara: 'Kuasai 50 perkataan', huruf: 'کـ', ok: (s) => wordsDone(s) >= 50 },
  { id: 'kata150', nama: 'Kaya kosa kata', cara: 'Kuasai 150 perkataan', huruf: 'ق', ok: (s) => wordsDone(s) >= 150 },
  { id: 'rentak3', nama: 'Tiga hari', cara: 'Belajar 3 hari berturut-turut', huruf: '٣', ok: (s) => s.streak.best >= 3 },
  { id: 'rentak7', nama: 'Seminggu penuh', cara: 'Belajar 7 hari berturut-turut', huruf: '٧', ok: (s) => s.streak.best >= 7 },
  { id: 'rentak30', nama: 'Istiqamah', cara: 'Belajar 30 hari berturut-turut', huruf: '٣٠', ok: (s) => s.streak.best >= 30 },
  { id: 'tulis20', nama: 'Tangan rajin', cara: 'Selesaikan 20 latihan menulis', huruf: 'ن', ok: (s) => Object.values(s.write).reduce((a, w) => a + w.n, 0) >= 20 },
  { id: 'aturan', nama: 'Dal-Ra-Lam-Wau-Nga', cara: 'Lulus pelajaran 7-1', huruf: 'د', ok: (s) => passed(s, '7-1') },
  { id: 'khatam', nama: 'Khatam', cara: 'Lulus peperiksaan akhir', huruf: '۞', ok: (s) => examPassed(s, 'akhir') },
];
const fresh = new Set<(b: string) => void>();
export const onBadge = (f: (b: string) => void) => { fresh.add(f); return () => { fresh.delete(f); }; };
function withBadges(s: State): State {
  const add = BADGES.filter((b) => !s.badges[b.id] && b.ok(s)); if (!add.length) return s;
  setTimeout(() => add.forEach((b) => fresh.forEach((f) => f(b.nama))), 300);
  return { ...s, badges: { ...s.badges, ...Object.fromEntries(add.map((b) => [b.id, Date.now()])) } };
}
export { liveStreak, dueItems, weakSpots, dayKey, PASS };
