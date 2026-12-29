import { diagnose, explainWord } from '../engine/explain';
import { build, targeted, type Question } from '../engine/quiz';
import { normalizeJawi } from '../engine/shaping';
import { readings, wordToJawi } from '../engine/text';
import { use, inClaude } from './claude';
import { LETTERS, LEX, RULES, letterOf, type Rule } from './data';
import { currentLevel, nextStep, weakQuiz, weakSpots } from './game';
import { getState } from './store';

export type Mode = 'mudah' | 'lanjut';
export interface Reply { text: string; quiz?: Question[]; links?: [string, string][]; ai?: boolean; unverified?: string[]; miss?: boolean }
const CONTRAST: Record<string, string> = { 'فڤ': 'ف ada satu titik di atas dan berbunyi f. ڤ ada tiga titik di atas dan berbunyi p, seperti dalam ڤاڤن (papan).', 'غڠ': 'غ ada satu titik dan berbunyi gh. ڠ ada tiga titik dan berbunyi ng, seperti dalam بوڠا (bunga).', 'جچ': 'ج ada satu titik di dalam perut. چ ada tiga titik dan berbunyi c, seperti dalam چاون (cawan).', 'نڽ': 'ن ada satu titik. ڽ ada tiga titik dan berbunyi ny.', 'کݢ': 'ک tiada titik. ݢ ada satu titik di atas dan berbunyi g.', 'وۏ': 'و tiada titik. ۏ ada satu titik di atas dan berbunyi v.' };
const KEY: [RegExp, string][] = [[/dal.?ra.?lam|darlung/i, 'darlung'], [/ka.?ga\b/i, 'kaga'], [/hamzah/i, 'hamzah'], [/diftong/i, 'diftong'], [/pepet|taling/i, 'pepet'], [/marbutah/i, 'tamarbutah'], [/qaf|huruf k (di )?(akhir|hujung)/i, 'qaf'], [/akhiran.*-?an\b/i, 'akhiran-an'], [/akhiran/i, 'akhiran-i'], [/awalan|imbuhan/i, 'awalan'], [/kata sendi|\bdi dan ke\b/i, 'sendi'], [/kata ulang|angka dua/i, 'ulang'], [/majmuk/i, 'gabungan'], [/arab/i, 'arab'], [/inggeris/i, 'inggeris'], [/ejaan lazim|pengecualian/i, 'lazim'], [/sambung|berpaut|terputus|bentuk huruf/i, 'sambung'], [/arah|kanan ke kiri/i, 'arah'], [/alif/i, 'vokal-a'], [/vokal/i, 'vokal-iu'], [/ganti nama/i, 'gantinama']];
const stop = new Set('kenapa mengapa macam mana bagaimana cara eja ejaan dieja mengeja perkataan kata huruf apa apakah itu ini yang dalam jawi rumi dan atau dengan tolong saya beri bagi untuk tentang terangkan beza perbezaan antara ditulis tulis adalah ialah boleh nak tak tidak lagi contoh soalan latihan betul salah semak ajar maksud dibaca baca kenapakah pakai guna'.split(' '));

const wordReply = (w: string, m: Mode): string => {
  const e = explainWord(w)!; const steps = e.steps.map((s, i) => `${i + 1}. **${s.rumi}** → ${s.jawi || 'tidak ditulis'}: ${s.why}`).join('\n');
  const other = e.rule.contoh.filter((x) => x !== w && LEX[x]).slice(0, 3).map((x) => `${LEX[x].j} (${x})`).join(', ');
  return `**${w}** dieja ${e.jawi}.\n\n${steps ? 'Langkah demi langkah:\n' + steps : e.why}\n\n**Peraturan: ${e.rule.tajuk}**\n${e.rule[m]}${other ? `\n\nContoh lain: ${other}.` : ''}${m === 'lanjut' ? `\n\nRujukan: Pedoman Umum Ejaan Jawi, bahagian ${e.rule.ref}.` : ''}`;
};
const ruleReply = (r: Rule, m: Mode) => `**${r.tajuk}**\n${r.ringkas}\n\n${r[m]}\n\nContoh: ${r.contoh.map((x) => `${LEX[x]?.j ?? wordToJawi(x).jawi} (${x})`).join(', ')}.${m === 'lanjut' ? `\n\nRujukan: Pedoman Umum Ejaan Jawi, bahagian ${r.ref}.` : ''}`;
const pairReply = (a: string, b: string): string => { const A = letterOf(a)!, B = letterOf(b)!; const c = CONTRAST[a + b] ?? CONTRAST[b + a]; const w = (l: typeof A) => l.contoh.filter((x) => LEX[x]).slice(0, 2).map((x) => `${LEX[x].j} (${x})`).join(', '); return `**${a} (${A.nama})** dan **${b} (${B.nama})**\n${c ?? `${a}: ${A.nota}\n${b}: ${B.nota}`}\n\n- ${a}: ${w(A)}\n- ${b}: ${w(B)}\n\nPetua: kira titiknya dahulu, kemudian lihat badan huruf.`; };

export function plan(m: Mode): Reply {
  const s = getState(), w = weakSpots(s).slice(0, 4), n = nextStep(s); void m;
  const L = w.map((x, i) => `${i + 1}. ${x.kind === 'pasangan' ? `Bezakan ${x.label}` : x.kind === 'aturan' ? `Ulang peraturan "${RULES.find((r) => r.id === x.label)?.tajuk ?? x.label}"` : `Ulang ${x.kind} ${LEX[x.label] ? `${LEX[x.label].j} (${x.label})` : x.label}`}`);
  return { text: w.length ? `**Rancangan ulang kaji anda**\nBerdasarkan jawapan yang tersalah:\n${L.join('\n')}\n\nBuat latihan sasaran dahulu (kira-kira 5 minit), kemudian sambung: ${n.label}.` : `Belum ada corak kesilapan yang jelas. Teruskan dengan **${n.label}**. ${n.why}`, links: [...(w.length ? [['Mula latihan sasaran', '#latihan-lemah'] as [string, string]] : []), [n.label, n.href]] };
}

/** Rule-based tutor: always available, answers only from the checked data. */
export function offline(q: string, m: Mode): Reply {
  const low = q.toLowerCase().trim(); const ls = [...new Set([...q].filter((c) => letterOf(c)))];
  const words = (low.match(/[a-zé]+(?:-[a-zé]+)*/g) ?? []); const known = words.filter((w) => LEX[w] && !stop.has(w));
  const quoted = q.match(/["'“‘]([^"'”’]+)["'”’]/)?.[1]?.toLowerCase(); const target = quoted && LEX[quoted] ? quoted : known.at(-1);
  const ar = q.match(/[\u0621-\u06d3\u0750-\u077f]{2,}/)?.[0];
  if (/rancang|ulang ?kaji|lemah|apa (yang )?(patut|perlu)|seterusnya/.test(low)) return plan(m);
  const wantsQ = /soalan|latih|kuiz|uji saya/.test(low);
  if (ar && target) { const d = diagnose(ar, LEX[target].j); return normalizeJawi(ar) === normalizeJawi(LEX[target].j) ? { text: `Betul. ${LEX[target].j} ialah ejaan bagi **${target}**.\n\n${explainWord(target)!.why}` } : { text: `Belum tepat. **${target}** dieja ${LEX[target].j}.\n${d.notes.map((n) => '- ' + n).join('\n')}\n\n${wordReply(target, m).split('\n\n').slice(1).join('\n\n')}` }; }
  if (ar && ar.length > 1) { const r = readings(ar); if (r.length) { const w = r.find((x) => LEX[x]); return { text: `${ar} dibaca **${r.slice(0, 4).join(' / ')}**.${w ? '\n\n' + wordReply(w, m) : ''}` }; } }
  const named = LETTERS.filter((l) => new RegExp(`(^|\\s)${l.nama.split(' ')[0]}(\\s|$|[?.,])`).test(low)).map((l) => l.c);
  const pair = ls.length >= 2 ? ls : /beza|banding|keliru|tertukar/.test(low) ? [...ls, ...named] : [];
  if (pair.length >= 2) return { text: pairReply(pair[0], pair[1]), quiz: targeted(pair[0], pair[1], 5) };
  const k = KEY.find(([re]) => re.test(q)); const rule = k && RULES.find((r) => r.id === k[1]);
  if (wantsQ) { if (rule) return { text: `Lima soalan tentang **${rule.tajuk}**.`, quiz: build({ types: ['peraturan', 'ejaan-betul', 'taip-jawi'], rules: [rule.id], words: rule.contoh.filter((x) => LEX[x]), n: 5 }) }; if (target) return { text: `Latihan untuk **${target}** dan perkataan lain dengan peraturan yang sama.`, quiz: build({ types: ['ejaan-betul', 'taip-jawi', 'isi-kosong'], words: [target, ...explainWord(target)!.rule.contoh.filter((x) => LEX[x])], n: 5 }) }; const w = weakQuiz(getState(), 5); return { text: 'Lima soalan mengikut tahap dan kelemahan anda.', quiz: w.length >= 3 ? w : build({ types: ['ejaan-betul', 'jawi-rumi', 'rumi-jawi'], words: Object.keys(LEX).filter((x) => LEX[x].r && x.length < 4 + currentLevel(getState())), n: 5 }) }; }
  if (rule && !quoted && !(target && /kenapa|mengapa|eja/.test(low) && known.length === 1 && !new RegExp(target).test('hamzah alif'))) return { text: ruleReply(rule, m), links: [['Lihat semua peraturan', '#rujukan-aturan']] };
  if (target) return { text: wordReply(target, m) };
  if (ls.length === 1) { const l = letterOf(ls[0])!; return { text: `**${l.c} (${l.nama})**, bunyi ${l.rumi}.\n${l.nota}\n\nContoh: ${l.contoh.filter((x) => LEX[x]).map((x) => `${LEX[x].j} (${x})`).join(', ')}.`, links: [['Lihat cara menulisnya', '#latihan-abjad']] }; }
  const last = quoted ?? words.filter((w) => !stop.has(w) && w.length > 2).at(-1);
  if (last && /eja|jawi|tulis/.test(low)) { const t = wordToJawi(last); return { text: `**${last}** tiada dalam daftar kata yang disemak. Mengikut peraturan, ejaannya mungkin ${t.jawi}, tetapi ini hanya jangkaan. Sahkan dengan kamus DBP.`, unverified: [t.jawi], miss: true }; }
  return { miss: true, text: 'Saya boleh menerangkan ejaan satu perkataan, membandingkan dua huruf, menerangkan peraturan, atau menyediakan soalan. Cuba:\n- kenapa "kepala" ada alif di hujung?\n- beza ڤ dan ف\n- terangkan hamzah\n- beri saya soalan ta marbutah' };
}

let api: boolean | null = null;
/** Which AI, if any, is reachable: Claude inside the artifact, or the bundled server. */
export async function aiKind(): Promise<'claude' | 'server' | null> {
  if (inClaude()) return (await use('sample')) ? 'claude' : null;
  if (api === null) api = await fetch('api/tutor', { method: 'GET' }).then(async (r) => r.ok && (await r.json()).ready === true).catch(() => false);
  return api ? 'server' : null;
}
export interface Turn { role: 'user' | 'assistant'; content: string }
function brief(q: string, m: Mode): string {
  const s = getState(), off = offline(q, m); const w = [...new Set((q.toLowerCase().match(/[a-zé-]+/g) ?? []).filter((x) => LEX[x]))].slice(0, 12);
  return `Anda guru Jawi untuk orang Malaysia yang baru belajar. Jawab dalam bahasa Melayu mudah, terus kepada isi, paling banyak 220 patah perkataan.
Gaya: ${m === 'mudah' ? 'seperti menerangkan kepada budak lima tahun: ayat pendek, bandingan harian, tiada istilah linguistik.' : 'penerangan linguistik lanjutan: guna istilah fonologi dan ortografi, sebut nombor bahagian Pedoman jika diberi di bawah.'}
Terangkan langkah demi langkah, sebab kesilapan, dan satu contoh lagi. Akhiri dengan satu soalan latihan pendek.
Fakta yang sudah disemak daripada Pedoman Umum Ejaan Jawi (ikut ini jika berbeza dengan ingatan anda; jangan cipta peraturan baharu; jika tidak pasti, kata tidak pasti):
${off.miss ? RULES.slice(0, 26).map((r) => `- ${r.tajuk} (${r.ref}): ${r.ringkas}`).join('\n') : off.text}
${w.length ? 'Ejaan disemak: ' + w.map((x) => `${x} = ${LEX[x].j}`).join('; ') : ''}
Gunakan huruf ݢ untuk g, ڤ untuk p, چ untuk c, ڠ untuk ng, ڽ untuk ny, ک untuk k.
Pelajar berada di Tahap ${currentLevel(s)} daripada 8. Kelemahan: ${weakSpots(s).slice(0, 4).map((x) => x.label).join(', ') || 'belum diketahui'}.`;
}
/** Every Jawi word in an AI answer that the word lists do not contain. */
export function unverifiedIn(t: string): string[] { return [...new Set(t.match(/[\u0621-\u06d3\u0750-\u077f\u0662]{3,}/g) ?? [])].filter((w) => !readings(w).length); }

export async function ask(hist: Turn[], q: string, m: Mode, k: 'claude' | 'server' | null, onText: (t: string) => void, signal: AbortSignal): Promise<Reply> {
  if (!k) return offline(q, m);
  const sys = brief(q, m), past = hist.slice(-6); let text = '';
  if (k === 'claude') {
    const sample = await use('sample'); const first = past.findIndex((t) => t.role === 'user'); const h = first < 0 ? [] : past.slice(first);
    const r = await sample([...h, { role: 'user', content: `${sys}\n\nSoalan pelajar: ${q}` }], { signal, cache: false, onText: (t: { text: string }) => onText(t.text) }); text = r.text;
  } else {
    const r = await fetch('api/tutor', { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ system: sys, messages: [...past, { role: 'user', content: q }] }) });
    if (!r.ok || !r.body) throw Object.assign(new Error('server'), { code: r.status === 429 ? 'rate_limited' : 'server' });
    const rd = r.body.pipeThrough(new TextDecoderStream()).getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; text += value; onText(text); }
  }
  if (!text.trim()) throw new Error('kosong');
  return { text, ai: true, unverified: unverifiedIn(text) };
}
