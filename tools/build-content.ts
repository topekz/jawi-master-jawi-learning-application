/** content/*.txt|json (Rumi) → src/data/*.json (Rumi + validated Jawi). Run: npm run content */
import fs from 'node:fs';
import { spell } from '../src/engine/speller';
import { normalizeJawi } from '../src/engine/shaping';

const read = (p: string) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const write = (p: string, d: unknown) => fs.writeFileSync(new URL('../' + p, import.meta.url), JSON.stringify(d, null, 0).replace(/\},"/g, '},\n"').replace(/\},\{/g, '},\n{') + '\n');
const plain = (s: string) => s.replace(/é/g, 'e');

const ref = new Map<string, string>();
for (const l of read('tools/rumi-jawi.tsv').split('\n').slice(1)) {
  const [a, b] = l.trim().split('\t');
  if (b && !ref.has(a.toLowerCase())) ref.set(a.toLowerCase(), normalizeJawi(b));
}
const ped = new Map<string, string>(JSON.parse(read('tests/pedoman_cases.json')).map((x: any) => [x.rumi.toLowerCase(), normalizeJawi(x.pedoman)]));
const over = JSON.parse(read('content/overrides.json'));
const pron = JSON.parse(read('content/pron.json'));
const taling = new Map<string, string>(pron.taling.filter((x: string) => !x.endsWith('_')).map((x: string) => [plain(x), x]));
const loan = new Set(pron.loan), homo = new Set(pron.homograf);
const T = JSON.parse(read('content/texts.json'));

const words: any[] = [], cats: any[] = [];
for (const l of read('content/words.txt').split('\n')) {
  if (!l.trim() || l.startsWith('#')) continue;
  if (l.startsWith('[')) { const [id, nama] = l.slice(1, -1).split('|'); cats.push({ id, nama }); continue; }
  const [r, arti, en, ayat, t] = l.split('|').map((x) => x.trim());
  const key = r.replace('*', '');
  if (key.includes('é')) taling.set(plain(key).toLowerCase(), key);
  words.push({ rumi: plain(key), cat: cats.at(-1).id, arti, en, ayat, tahap: +t });
}
const tokens = new Set<string>();
const add = (s: string) => (s.toLowerCase().match(/[a-z]+(?:-[a-z]+)*/g) ?? []).forEach((t) => tokens.add(t));
words.forEach((w) => { add(w.rumi); add(w.ayat); });
T.sentences.forEach((s: any) => add(s.rumi));
T.passages.forEach((p: any) => p.lines.forEach(add));
T.archaic.forEach((a: any) => add(a.rumi));
T.extra.forEach(add);

const lex: Record<string, any> = {};
const missing: string[] = [];
for (const k of [...tokens].sort()) {
  if (k === 'di' || k === 'ke') continue;
  const [jawi, src] = over[k] ? [over[k][0], 'S'] : ped.has(k) ? [ped.get(k)!, 'P'] : ref.has(k) ? [ref.get(k)!, 'K'] : [null, ''];
  if (!jawi) { missing.push(k); continue; }
  const p = taling.get(k) ?? k;
  const opt = { loan: loan.has(k), homograf: homo.has(k) };
  const rule = normalizeJawi(spell(p, opt).jawi) === normalizeJawi(jawi);
  lex[k] = { j: jawi, s: src, ...(p !== k && { p }), ...(opt.loan && { loan: 1 }), ...(opt.homograf && { homo: 1 }), ...(rule && { r: 1 }), ...(over[k] && { n: over[k][1] }) };
}
if (missing.length) { console.error('TIADA EJAAN DISAHKAN:', missing.join(', ')); process.exit(1); }
write('src/data/lexicon.json', lex);
write('src/data/words.json', { cats, words });
write('src/data/texts.json', { sentences: T.sentences, passages: T.passages, archaic: T.archaic });
// Full community list for the converter, loaded on demand.
fs.writeFileSync(new URL('../public/kamus.csv', import.meta.url), [...ref].filter(([a]) => !lex[a]).map(([a, b]) => a + ',' + b).join('\n'));
const v = Object.values(lex);
console.log(`${v.length} kata; Pedoman ${v.filter((x) => x.s === 'P').length}, senarai kata ${v.filter((x) => x.s === 'K').length}, semakan ${v.filter((x) => x.s === 'S').length}; enjin sepadan ${v.filter((x) => x.r).length}`);
