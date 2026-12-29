import { useEffect, useMemo, useState } from 'react';
import { build } from '../engine/quiz';
import { ARCHAIC, LESSONS, LETTERS, LEVELS, PASSAGES, RULES, WORDS, letterOf, lessonsOf, ruleOf, sentOf, wordOf, type Lesson, type Passage, type Rule } from '../lib/data';
import { explainWord } from '../engine/explain';
import { addShortPrefix, addSuffix, type Suffix } from '../engine/speller';
import { jawiText, toJawi, wordToJawi } from '../engine/text';
import { segments } from '../engine/shaping';
import { PASS, currentLevel, examPassed, finishLesson, lessonOpen, levelOpen, levelPct, passed } from '../lib/game';
import { useStore } from '../lib/store';
import { sourceOf } from '../lib/audio';
import { Audio, Bar, Chips, Head, Icon, J, Mix, go, jw, say } from '../ui/kit';
import { Forms, JoinAnim, LetterAnim, Pad } from '../ui/letters';
import { Done, JawiInput, Quiz } from '../ui/quiz';

export const VOW = { a: 'ا', i: 'ي', u: 'و' } as Record<string, string>;
export const CON: Record<string, string> = { b: 'ب', c: 'چ', d: 'د', g: 'ݢ', h: 'ه', j: 'ج', k: 'ک', l: 'ل', m: 'م', n: 'ن', p: 'ڤ', r: 'ر', s: 'س', t: 'ت', w: 'و', y: 'ي', ng: 'ڠ', ny: 'ڽ' };
const syl = (s: string) => CON[s.slice(0, -1)] + VOW[s.at(-1)!];

export function Path() {
  const s = useStore((x) => x), cur = currentLevel(s);
  return <div className="wrap pb-10"><Head t="Belajar" sub="Lapan tahap. Dapatkan 80% dalam kuiz untuk membuka pelajaran seterusnya. Sudah tahu sesuatu tahap? Terus ambil ujiannya." />
    <div className="grid gap-4">{LEVELS.map((l) => { const open = levelOpen(s, l.n), ls = lessonsOf(l.n), pct = levelPct(s, l.n);
      return <details key={l.n} id={`tahap-${l.n}`} open={l.n === cur} className="card !p-0">
        <summary className="flex cursor-pointer list-none items-center gap-4 p-4 [&::-webkit-details-marker]:hidden">
          <span className={`jawi grid size-16 shrink-0 place-items-center overflow-visible rounded-2xl !text-[32px] !leading-none ${pct === 1 ? 'bg-goldfill text-[#2b2005]' : open ? 'bg-brandfill text-white' : 'bg-sunk text-mute'}`}>{l.ikon}</span>
          <span className="flex-1"><span className="block font-head text-xl font-bold leading-tight">Tahap {l.n}: {l.tajuk}</span><span className="mt-0.5 block text-mute">{l.ringkas}</span><span className="mt-2 block"><Bar v={pct} label={`Tahap ${l.n}`} tone="gold" /></span></span>{!open && <Icon n="kunci" className="text-mute" />}</summary>
        <div className="border-t border-line px-4 pb-4 pt-2">{!open && <p className="py-2 text-mute">Lulus Ujian Tahap {l.n - 1} untuk membuka tahap ini.</p>}
          <ol className="grid gap-x-6 sm:grid-cols-2">{ls.map((x) => { const o = lessonOpen(s, x), p = passed(s, x.id); const inner = <><span className={`grid size-9 shrink-0 place-items-center rounded-full ${p ? 'bg-goldfill text-[#2b2005]' : o ? 'bg-tint text-brand' : 'bg-sunk text-mute'}`}><Icon n={p ? 'ya' : o ? 'main' : 'kunci'} size={18} /></span><span className="flex-1 leading-snug">{x.tajuk}</span><span className="text-[15px] text-mute">{p ? `${Math.round(s.lessons[x.id].best * 100)}%` : `${x.min} min`}</span></>; const c = 'flex min-h-12 items-center gap-3 border-b border-line py-1.5';
            return <li key={x.id}>{o ? <a className={`${c} no-underline hover:text-brand`} href={`#p-${x.id}`}>{inner}</a> : <span className={`${c} text-mute`} aria-disabled>{inner}</span>}</li>; })}</ol>
          {open && <a className={`btn mt-4 ${pct >= ls.length / (ls.length + 1) && pct < 1 ? 'btn-gold' : 'btn-line'}`} href={`#ujian-tahap-${l.n}`}>{examPassed(s, `tahap-${l.n}`) ? 'Ulang ujian tahap' : `Ambil Ujian Tahap ${l.n}`}</a>}</div></details>; })}</div></div>;
}

export function RuleCard({ r }: { r: Rule }) {
  const m = useStore((s) => s.set.mod); const [d, set] = useState<'mudah' | 'lanjut'>(m); useEffect(() => set(m), [m]);
  return <article className="card"><h3><Mix t={r.tajuk} /></h3><p className="mt-1.5 text-lg"><Mix t={r.ringkas} /></p>
    <div className="my-3"><Chips label="Cara penerangan" all={[['mudah', 'Mudah'], ['lanjut', 'Linguistik']]} v={d} on={set} /></div><p><Mix t={r[d]} /></p>
    <div className="mt-3 flex flex-wrap gap-2">{r.contoh.map((w) => <WordChip key={w} w={w} />)}</div><p className="mt-3 text-[15px] text-mute">Pedoman Umum Ejaan Jawi, bahagian {r.ref}</p></article>;
}
export const WordChip = ({ w }: { w: string }) => { const j = jw(w) || wordToJawi(w).jawi; return <button type="button" className="tap flex items-center gap-2 px-3" onClick={() => say('w:' + w)}><J className="!text-[25px]">{j}</J><span className="text-[16px]">{w}</span>{sourceOf('w:' + w) !== 'tiada' && <Icon n="bunyi" size={17} className="text-brand" />}</button>; };
export function Why({ w }: { w: string }) {
  const e = explainWord(w); if (!e) return null;
  return <div className="card"><div className="flex items-center gap-3"><J className="!text-[42px]">{e.jawi}</J><span className="flex-1 text-xl font-bold">{w}</span><Audio k={'w:' + w} /></div>
    {e.steps.length > 0 ? <ol className="mt-1 divide-y divide-line">{e.steps.map((s, i) => <li key={i} className="grid grid-cols-[3rem_3rem_1fr] items-center gap-2 py-1"><span className="font-bold">{s.rumi}</span><J className="text-center !text-[24px] text-brand">{s.jawi || '–'}</J><span className="text-[16.5px] leading-snug"><Mix t={s.why} /></span></li>)}</ol> : <p className="mt-2"><Mix t={e.why} /></p>}</div>;
}
export function Line({ t, who, note }: { t: string; who?: string; note?: string }) {
  const def = useStore((s) => s.set.rumi); const [open, set] = useState(def); useEffect(() => set(def), [def]);
  return <li className="grid gap-x-6 border-b border-line py-2 md:grid-cols-2 md:items-center"><div dir="rtl" className="flex items-center gap-2 md:order-2"><J klasik className="flex-1">{who ? <b>{jawiText(who)}: </b> : null}{jawiText(t)}</J><span dir="ltr"><Audio k={'s:' + t} /></span></div><div>{open ? <span>{who && <b>{who}: </b>}{t}{note && <span className="block text-mute">{note}</span>}</span> : <button className="btn btn-soft" onClick={() => set(true)}>Tunjuk Rumi</button>}</div></li>;
}
export function Reader({ p, rumi: r0 = true }: { p: Passage; rumi?: boolean }) {
  const [rumi, set] = useState(r0), [w, setW] = useState<{ r: string; j: string } | null>(null); const verse = p.kind === 'pantun' || p.kind === 'klasik';
  return <article className="card !p-0"><header className="flex flex-wrap items-center gap-2 border-b border-line p-4"><h3 className="flex-1 basis-40">{p.title}</h3><button className="btn btn-soft" aria-pressed={!rumi} onClick={() => set(!rumi)}><Icon n="mata" />{rumi ? 'Sembunyikan Rumi' : 'Tunjuk Rumi'}</button></header>
    <div>{p.lines.map((l, i) => <div key={i} className={`border-b border-line last:border-0 ${rumi ? 'md:grid md:grid-cols-2' : ''}`}>
      <div dir="rtl" lang="ms-Arab" className="flex items-start gap-1 bg-sunk/60 px-4 py-1 md:order-2"><p className={`flex-1 ${verse && !rumi ? 'text-center' : ''}`}>{p.speakers?.[i] && <J className="font-bold text-brand">{jawiText(p.speakers[i])}: </J>}{toJawi(l).map((t, k) => t.src === 'lain' ? <J key={k} klasik>{t.jawi}</J> : <button key={k} type="button" onClick={() => setW({ r: t.rumi, j: t.jawi })} className="rounded hover:bg-goldtint"><J klasik>{t.jawi}</J></button>)}</p>{l.includes(' ') && <span dir="ltr" className="mt-1.5"><Audio k={'s:' + l} /></span>}</div>
      {rumi && <p className="px-4 py-2 md:self-center">{p.speakers?.[i] ? <b className="me-1.5">{p.speakers[i]}:</b> : null}{l}</p>}</div>)}</div>
    <footer className="border-t border-line p-4" aria-live="polite">{w ? <span className="flex flex-wrap items-center gap-3"><J className="!text-[28px]">{w.j}</J><b>{w.r}</b>{wordOf(w.r) && <span className="text-mute">{wordOf(w.r)!.arti}</span>}</span> : <span className="text-mute">Sentuh mana-mana perkataan Jawi untuk melihat bacaannya.</span>}{p.source && <p className="mt-2 text-[15px] text-mute">Sumber: {p.source}</p>}{p.notes?.map((n) => <p key={n} className="mt-1 text-mute"><Mix t={n} /></p>)}</footer></article>;
}
export function WordCard({ w }: { w: string }) {
  const d = wordOf(w), [pad, set] = useState(false), j = jw(w);
  return <article className="card"><div className="flex items-start gap-3"><div className="flex-1"><h3 className="text-xl">{d?.rumi ?? w}</h3><p className="text-mute">{d?.arti}{d?.en && <span lang="en"> ({d.en})</span>}</p></div><J className="!text-[42px] !leading-[1.6]">{j}</J></div>
    {d?.ayat && <div className="mt-1 flex items-center gap-2 border-t border-line pt-2"><div className="flex-1"><J className="block !text-[23px]">{jawiText(d.ayat)}</J><p className="text-[16.5px]">{d.ayat}</p></div><Audio k={'s:' + d.ayat} /></div>}
    <div className="mt-3 flex flex-wrap gap-2"><Audio k={'w:' + w.toLowerCase()} label="Sebutan" slow /><button className="btn btn-line" aria-expanded={pad} onClick={() => set(!pad)}><Icon n="latihan" />Tulis</button></div>{pad && <div className="mt-3"><Pad c={j} mode="jejak" /></div>}</article>;
}
function Trace({ x }: { x: string[] }) { const [c, set] = useState(x[0]); return <div className="card"><h3 className="mb-3">Jejak huruf</h3><div dir="rtl" className="mb-3 flex flex-wrap gap-2">{x.map((l) => <button key={l} className="chip !px-4" aria-pressed={l === c} onClick={() => set(l)}><J className="!text-[26px] !leading-none">{l}</J></button>)}</div><Pad c={c} mode="jejak" /></div>; }
function Letters({ x }: { x: string[] }) {
  const [c, set] = useState(x[0]), l = letterOf(c)!;
  return <div className="card"><div dir="rtl" className="grid grid-cols-5 gap-2 sm:grid-cols-8">{x.map((k) => <button key={k} aria-pressed={k === c} onClick={() => { set(k); say(letterOf(k)!.audio); }} className={`tap pb-1 ${k === c ? '!bg-goldtint' : ''}`}><J className="block !text-[34px] !leading-[1.7]">{k}</J><span dir="ltr" className="block text-[15px] leading-tight">{letterOf(k)!.nama}</span></button>)}</div>
    <div className="mt-4 grid gap-4 sm:grid-cols-[200px_1fr]"><div className="mx-auto w-[200px]"><LetterAnim c={c} size={200} /></div><div><div className="flex items-center gap-3"><h3 className="flex-1 text-2xl"><Mix t={l.nama} /></h3><Audio k={l.audio} slow /></div><p className="mt-1"><Mix t={l.nota} /></p><div className="mt-3"><Forms c={c} small /></div><div className="mt-3 flex flex-wrap gap-2">{l.contoh.slice(0, 3).map((w) => <WordChip key={w} w={w} />)}</div></div></div></div>;
}
const Table = ({ rows }: { rows: { a: string; b: string; note?: string; k?: string }[] }) => <div className="card !py-1">{rows.map((r, i) => <div key={i} className="flex flex-wrap items-center gap-x-4 border-b border-line py-1.5 last:border-0"><span className="min-w-24 font-bold">{r.a}</span><J className="!text-[30px]">{r.b}</J>{r.note && <span className="flex-1 basis-52"><Mix t={r.note} /></span>}{r.k && <Audio k={r.k} />}</div>)}</div>;
function Compose({ x }: { x: string[] }) {
  const [p, setP] = useState(x[0]), [r, setR] = useState(''), [j, setJ] = useState(''), [show, set] = useState(false); const T = toJawi(r);
  return <div className="card"><h3>Karangan</h3><div className="my-3 grid gap-2">{x.map((k) => <button key={k} className="tap min-h-12 px-4 py-2 text-start aria-pressed:!bg-goldtint" aria-pressed={k === p} onClick={() => setP(k)}>{k}</button>)}</div>
    <label className="font-bold" htmlFor="kr">Tulis dalam Rumi dahulu</label><textarea id="kr" rows={3} className="field-in mb-3 mt-1" value={r} onChange={(e) => { setR(e.target.value); set(false); }} />
    <label className="font-bold" htmlFor="kj">Kemudian tulis sendiri dalam Jawi</label><div className="mt-1"><JawiInput id="kj" space v={j} set={setJ} /></div>
    <button className="btn btn-main mt-3" disabled={!r.trim() || !j.trim()} onClick={() => set(true)}>Bandingkan dengan cadangan</button>
    {show && <div className="mt-4 rounded-xl bg-sunk p-4"><J klasik className="block">{T.map((t) => t.jawi).join('')}</J><p className="mt-2 text-mute">{T.some((t) => t.src === 'jangkaan') ? `Ejaan jangkaan, belum disahkan: ${T.filter((t) => t.src === 'jangkaan').map((t) => t.rumi).join(', ')}.` : 'Semua perkataan ditemui dalam daftar kata aplikasi.'} Bandingkan satu demi satu dan betulkan tulisan anda.</p></div>}</div>;
}

function Block({ b }: { b: { t: string; x: any } }) {
  const x = b.x;
  switch (b.t) {
    case 'p': return <p className="max-w-prose text-lg"><Mix t={x} /></p>;
    case 'tip': return <p className="rounded-2xl bg-goldtint p-4 text-lg"><Mix t={x} /></p>;
    case 'letters': return <Letters x={x} />;
    case 'trace': return <Trace x={x} />;
    case 'rule': return ruleOf(x) ? <RuleCard r={ruleOf(x)!} /> : null;
    case 'compare': return <div className="grid gap-3">{(x as string[][]).map(([a, c, na, nc]) => <div key={a + c} dir="rtl" className="card grid grid-cols-2 gap-3 text-center">{[[a, na], [c, nc]].map(([g, n]) => <button key={g} className="tap p-2" onClick={() => say(letterOf(g)?.audio ?? 'w:' + g)}><J className="block !text-[52px] !leading-[1.6]">{g}</J><span dir="ltr" className="block"><Mix t={n} /></span></button>)}</div>)}</div>;
    case 'compare2': return <Table rows={x.map(([r, j, n]: string[]) => ({ a: r, b: j, note: n, k: 'w:' + r }))} />;
    case 'words': return <div className="flex flex-wrap gap-2">{x.map((w: string) => <WordChip key={w} w={w} />)}</div>;
    case 'forms': return <div className="grid gap-3 sm:grid-cols-2">{x.map((c: string) => <div key={c} className="card"><p className="mb-2 font-bold"><Mix t={letterOf(c)!.nama} /></p><Forms c={c} /></div>)}</div>;
    case 'join': return <div className="grid gap-4 sm:grid-cols-2">{x.map((w: string) => <div key={w} className="card"><p className="mb-2 flex items-center justify-between text-xl font-bold">{w}<Audio k={'w:' + w} /></p><JoinAnim w={jw(w)} /><p className="mt-2 text-mute">{segments(jw(w)).length} rangkaian</p></div>)}</div>;
    case 'mistakes': return <div className="grid gap-3">{x.map(([t, w, r, y]: string[]) => <div key={t} className="card"><h3><Mix t={t} /></h3><div dir="rtl" className="my-2 flex flex-wrap gap-6"><span className="text-bad"><Icon n="tutup" className="inline" /> <J className="!text-[30px]">{w}</J></span><span className="text-brand"><Icon n="ya" className="inline" /> <J className="!text-[30px]">{r}</J></span></div><p><Mix t={y} /></p></div>)}</div>;
    case 'baris': return <div className="grid gap-3 sm:grid-cols-3">{x.map(([g, n, d, k]: string[]) => <div key={n} className="card text-center"><J className="block !text-[64px] !leading-[1.8]">{g}</J><h3>{n}</h3><p className="mb-2"><Mix t={d} /></p>{k && <Audio k={k} slow />}</div>)}</div>;
    case 'syl': return <div className="card overflow-x-auto"><p className="mb-3">Dengar, kemudian sebut semula.</p><div className="grid gap-2" dir="rtl">{x.map((c: string) => <div key={c} className="grid grid-cols-[3.5rem_repeat(3,1fr)] gap-2"><J className="self-center text-center !text-[26px] text-mute">{CON[c]}</J>{['a', 'i', 'u'].map((v) => <button key={v} className="tap pb-1" onClick={() => say('k:' + c + v)}><J className="block !text-[30px] !leading-[1.7]">{syl(c + v)}</J><span dir="ltr">{c + v}</span></button>)}</div>)}</div></div>;
    case 'why': return <div className="grid gap-3">{x.map((w: string) => <Why key={w} w={w} />)}</div>;
    case 'build': return <div className="flex flex-wrap gap-2">{x.map((s: string) => <button key={s} className="tap flex items-center gap-3 px-4" onClick={() => say('k:' + s)}><span className="text-mute"><Mix t={`${CON[s.slice(0, -1)]} + ${VOW[s.at(-1)!]}`} /></span><J className="!text-[32px]">{syl(s)}</J><b>{s}</b></button>)}</div>;
    case 'cat': return <div className="grid gap-3 md:grid-cols-2">{WORDS.filter((w) => w.cat === x).map((w) => <WordCard key={w.rumi} w={w.rumi} />)}</div>;
    case 'sents': return <ul className="card !py-1">{x.map((id: string) => <Line key={id} t={sentOf(id)?.rumi ?? id} />)}</ul>;
    case 'passage': return <Reader p={PASSAGES.find((p) => p.id === x)!} />;
    case 'affix': return <Table rows={x.map(([a, c]: string[]) => { if (['di', 'ke', 'se'].includes(a)) { const base = jw(c), r = addShortPrefix(a as 'di', base); return { a: `${a}- + ${c}`, b: jw(a + c) || r.jawi, note: r.why }; } const r = addSuffix(a, jw(a) || wordToJawi(a).jawi, c as Suffix); return { a: `${a} + -${c}`, b: jw(a + c) || r.jawi, note: r.why }; })} />;
    case 'old': return <div className="grid gap-3">{x.map(([r, o, m, ref, n]: string[]) => <div key={r} className="card"><h3>{r}</h3><div className="my-2 flex flex-wrap gap-8"><span><span className="block text-mute">Ejaan lama</span><J klasik className="text-gold">{o}</J></span><span><span className="block text-mute">Ejaan moden</span><J klasik>{m}</J></span></div><p><Mix t={n} /></p><p className="mt-1 text-[15px] text-mute">Pedoman, bahagian {ref}</p></div>)}</div>;
    case 'archaic': return <Archaic />;
    case 'compose': return <Compose x={x} />;
    default: return null;
  }
}
export const Archaic = () => <div className="card !py-1">{ARCHAIC.map((a) => <div key={a.rumi} className="flex flex-wrap items-center gap-x-4 border-b border-line py-1.5 last:border-0"><J klasik className="min-w-24">{jw(a.rumi) || wordToJawi(a.rumi).jawi}</J><b className="min-w-20">{a.rumi}</b><span className="flex-1 basis-40">{a.maksud}</span></div>)}</div>;

export function LessonPage({ id, step }: { id: string; step: number }) {
  const l = LESSONS.find((x) => x.id === id); const s = useStore((x) => x); const [n, again] = useState(0); const quiz = l && step > l.blocks.length;
  const qs = useMemo(() => (l && quiz ? build(l.quiz) : []), [id, quiz, n]);
  if (!l) return <Lost />;
  if (!lessonOpen(s, l)) return <div className="wrap"><Head t={l.tajuk} back="#belajar" /><p className="card">Pelajaran ini masih terkunci. Lulus pelajaran sebelumnya, atau ambil ujian tahap jika anda sudah mahir.</p></div>;
  const sib = lessonsOf(l.level), nx = sib[sib.indexOf(l) + 1];
  if (quiz) return <Quiz key={id + n} qs={qs} title={`Kuiz: ${l.tajuk}`} back={`#p-${id}`} again={() => again(n + 1)} onDone={(r) => finishLesson(id, r.ratio)} after={(r) => <Done r={r} back="#belajar" again={() => again(n + 1)} note={r.ratio >= PASS ? 'Lulus. Pelajaran seterusnya sudah dibuka.' : 'Perlu 80% untuk lulus. Lihat semula bahagian yang tersalah, kemudian cuba set soalan baharu.'}>{r.ratio >= PASS ? <a className="btn btn-main" href={nx ? `#p-${nx.id}` : `#ujian-tahap-${l.level}`}>{nx ? 'Pelajaran seterusnya' : `Ujian Tahap ${l.level}`}</a> : <a className="btn btn-main" href={`#p-${id}`}>Baca semula</a>}</Done>} />;
  const i = Math.max(1, Math.min(step, l.blocks.length)), b = l.blocks[i - 1], total = l.blocks.length;
  return <div className="wrap !max-w-3xl pb-28"><Head t={l.tajuk} back="#belajar" sub={i === 1 ? l.matlamat : undefined} right={<span className="self-center tabular-nums text-mute">{i} / {total}</span>} /><Bar v={i / (total + 1)} label="Kemajuan pelajaran" /><div key={i} className="masuk mt-5"><Block b={b} /></div>
    <div className="fixed inset-x-0 bottom-[68px] z-20 border-t border-line bg-bg md:bottom-0"><div className="wrap flex !max-w-3xl gap-2 py-2.5"><button className="btn btn-line" disabled={i === 1} onClick={() => go(`p-${id}-${i - 1}`)}>Sebelumnya</button><button className="btn btn-main flex-1" onClick={() => go(`p-${id}-${i + 1}`)}>{i === total ? 'Mula kuiz' : 'Seterusnya'}</button></div></div></div>;
}
export const Lost = () => <div className="wrap"><Head t="Halaman tidak ditemui" /><a className="btn btn-main" href="#utama">Ke halaman utama</a></div>;
export { LETTERS, RULES };
