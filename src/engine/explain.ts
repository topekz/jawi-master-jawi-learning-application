import { LEX, letterOf, ruleOf, type Rule } from '../lib/data';
import { spell, type Step } from './speller';
import { normalizeJawi } from './shaping';

const MAP: [RegExp, string][] = [
  [/^10/, 'lazim'], [/^8\.17/, 'homograf'], [/^8\.2/, 'darlung'], [/^8\.(3|6 KA|7)/, 'kaga'], [/^3\.(9|10|12)/, 'hamzah'], [/^12\.4/, 'inggeris'],
  [/^6\.2/, 'inggeris'], [/^4\.5\(iii\)/, 'pepet'], [/^8\.4/, 'pepet-akhir'], [/^9\.3/, 'suku-awal'], [/^5\./, 'diftong'], [/^6\.3/, 'qaf'], [/^8\.(5|6)/, 'akhir-a'],
  [/^8\.12/, 'akhir-a'], [/^4\.5/, 'pepet'], [/^4\.2/, 'vokal-a'], [/^7/, 'vokal-a'], [/^4\.[3467]/, 'vokal-iu'], [/^2\.2/, 'arah'],
];
export function ruleForStep(s: Step): string {
  if (s.rule === '8.6' && !s.jawi) return 'kaga';
  return MAP.find(([re]) => re.test(s.rule))?.[1] ?? 'vokal-a';
}
const ORDER = ['lazim', 'homograf', 'hamzah', 'kaga', 'darlung', 'pepet-akhir', 'diftong', 'inggeris', 'qaf', 'akhir-a', 'suku-awal', 'pepet', 'vokal-a', 'vokal-iu', 'arah'];
const ARAB = /[ثحخذصضطظعغة]|ى$/;
const FORMS: Record<string, string> = {};
for (const [id, list] of Object.entries({
  awalan: 'diambil diajar dibaca seorang seekor sebuah keempat keenam membaca menulis berlari belajar memasak seindah sebelas sepuluh seratus seribu',
  'akhiran-an': 'batuan bacaan makanan minuman tulisan keadaan persamaan perkataan penggunaan permohonan pelajaran tarian tinjauan nyanyian kebersihan ucapan',
  'akhiran-i': 'sukai lalui hargai mulai namai dahului', gantinama: 'rumahku rumahmu rumahnya bacalah apakah siapakah kawanku',
  ulang: 'jalan-jalan undang-undang lama-lama berhati-hati sikit-sikit', gabungan: 'matahari tanggungjawab kerjasama setiausaha warganegara sukarela kakitangan suruhanjaya pancaindera tandatangan',
  arab: 'masjid sabar syukur zaman wajib subuh salam selamat akal kitab izin faham fakir syarat rahsia abad sebab islam ramadan maksud waktu jawab',
})) for (const w of list.split(' ')) FORMS[w] = id;

export interface Explain { jawi: string; steps: Step[]; rule: Rule; why: string; exact: boolean }

/** Why a word is spelled the way it is. `exact` = the rule engine fully accounts for it. */
export function explainWord(rumi: string): Explain | null {
  const k = rumi.toLowerCase(); const l = LEX[k];
  if (!l) return null;
  const e = spell(l.p ?? k, { loan: !!l.loan, homograf: !!l.homo });
  const exact = normalizeJawi(e.jawi) === normalizeJawi(l.j);
  if (FORMS[k]) { const r = ruleOf(FORMS[k])!; return { jawi: l.j, steps: exact ? e.steps : [], rule: r, why: r.ringkas, exact }; }
  if (exact) {
    const s = [...e.steps].sort((a, b) => ORDER.indexOf(ruleForStep(a)) - ORDER.indexOf(ruleForStep(b)))[0];
    return { jawi: l.j, steps: e.steps, rule: ruleOf(ruleForStep(s))!, why: s.why, exact };
  }
  if (ARAB.test(l.j)) { const r = ruleOf(/ة$/.test(l.j) ? 'tamarbutah' : 'arab')!; return { jawi: l.j, steps: [], rule: r, why: `Kata serapan Arab ini mengekalkan ejaan asal, jadi ia tidak mengikut aturan kata Melayu.`, exact }; }
  if (l.loan) return { jawi: l.j, steps: [], rule: ruleOf('inggeris')!, why: ruleOf('inggeris')!.ringkas, exact };
  return { jawi: l.j, steps: [], rule: ruleOf('lazim')!, why: 'Ejaan ini ialah bentuk lazim yang mantap dalam daftar kata, walaupun berbeza sedikit daripada aturan umum. Ia perlu diingat.', exact };
}

/** Align a typed answer with the right one and name each difference. */
export function diagnose(typed: string, right: string): { notes: string[]; swaps: [string, string][] } {
  const a = [...normalizeJawi(typed)], b = [...normalizeJawi(right)];
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const notes: string[] = [], swaps: [string, string][] = [];
  let i = a.length, j = b.length;
  const nm = (c: string) => { const l = letterOf(c); return l ? `${c} (${l.nama})` : c === ' ' ? 'ruang' : c; };
  while (i || j) {
    if (i && j && a[i - 1] === b[j - 1]) { i--; j--; continue; }
    if (i && j && d[i][j] === d[i - 1][j - 1] + 1) {
      swaps.push([b[j - 1], a[i - 1]]); notes.unshift(`Anda menulis ${nm(a[i - 1])}, sepatutnya ${nm(b[j - 1])}.`); i--; j--;
    } else if (j && d[i][j] === d[i][j - 1] + 1) {
      notes.unshift(`Huruf ${nm(b[j - 1])} tertinggal.`); swaps.push([b[j - 1], '']); j--;
    } else { notes.unshift(`Huruf ${nm(a[i - 1])} tidak diperlukan.`); swaps.push(['', a[i - 1]]); i--; }
  }
  return { notes, swaps };
}
