import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { check, shuffle, type Question, type Verdict } from '../engine/quiz';
import { hasClip, stop } from '../lib/audio';
import { answer } from '../lib/game';
import { Audio, Bar, Icon, J, Mix, say } from './kit';

const ROWS = ['ض ص ث ق ف غ ع ه خ ح ج', 'ش س ي ب ل ا ت ن م ک', 'ط ظ ز ر د ذ و ة ى ء أ', 'چ ڠ ڤ ݢ ۏ ڽ ئ إ ٢'].map((r) => r.split(' '));
/** On-screen Jawi keyboard, so no phone setting is needed. */
export function Keys({ onKey, onBack, onSpace }: { onKey: (c: string) => void; onBack: () => void; onSpace?: () => void }) {
  return <div className="mx-auto w-full max-w-xl select-none" dir="rtl" role="group" aria-label="Papan kekunci Jawi">
    {ROWS.map((r, i) => <div key={i} className="mb-1.5 flex justify-center gap-1">{r.map((c) => <button type="button" key={c} onPointerDown={(e) => e.preventDefault()} onClick={() => onKey(c)} className={`tap jawi h-12 flex-1 overflow-visible !rounded-lg !p-0 !text-[23px] !leading-none ${i === 3 ? '!bg-goldtint' : ''}`} style={{ maxWidth: 54 }}>{c}</button>)}</div>)}
    <div className="flex gap-1.5" dir="ltr"><button type="button" className="btn btn-line flex-1" onPointerDown={(e) => e.preventDefault()} onClick={onBack}><Icon n="undur" />Padam huruf</button>{onSpace && <button type="button" className="btn btn-line flex-[2]" onPointerDown={(e) => e.preventDefault()} onClick={onSpace}>Ruang</button>}</div></div>;
}
export function JawiInput({ v, set, onEnter, space, disabled, placeholder = 'Taip di sini', id }: { v: string; set: (s: string) => void; onEnter?: () => void; space?: boolean; disabled?: boolean; placeholder?: string; id?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const ins = (c: string) => { const e = ref.current; const a = document.activeElement === e && e ? e.selectionStart : v.length, b = document.activeElement === e && e ? e.selectionEnd : v.length; set(v.slice(0, a) + c + v.slice(b)); requestAnimationFrame(() => { if (document.activeElement === e) e?.setSelectionRange(a + c.length, a + c.length); }); };
  return <div><textarea id={id} ref={ref} rows={space ? 2 : 1} dir="rtl" lang="ms-Arab" aria-label="Jawapan dalam Jawi" inputMode="none" autoComplete="off" autoCorrect="off" spellCheck={false} disabled={disabled} placeholder={placeholder} value={v} onChange={(e) => set(e.target.value.replace(/\n/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter?.(); } }} className="field-in jawi mb-3 resize-none !text-[28px]" />
    {!disabled && <Keys onKey={ins} onBack={() => set([...v].slice(0, -1).join(''))} onSpace={space ? () => ins(' ') : undefined} />}</div>;
}

function MatchQ({ q, done }: { q: Extract<Question, { kind: 'match' }>; done: (ok: boolean) => void }) {
  const right = useMemo(() => shuffle(q.pairs.map((p) => p[1]), Math.random), [q]);
  const [sel, setSel] = useState<string | null>(null), [ok, setOk] = useState<string[]>([]), [bad, setBad] = useState<string | null>(null), miss = useRef(0);
  const hit = (r: string) => { if (!sel) return; if (q.pairs.find((p) => p[0] === sel)![1] === r) { const n = [...ok, sel]; setOk(n); setSel(null); if (n.length === q.pairs.length) setTimeout(() => done(miss.current === 0), 350); } else { miss.current++; setBad(r); setTimeout(() => setBad(null), 400); } };
  const cls = (on: boolean, d: boolean) => `tap min-h-16 w-full px-3 ${d ? '!bg-tint opacity-60' : on ? '!bg-goldtint outline outline-2 outline-goldfill' : ''}`;
  return <div><p className="mb-3 text-mute">Sentuh satu di kanan, kemudian pasangannya di kiri.</p><div dir="rtl" className="grid grid-cols-2 gap-3">
    <div className="grid gap-2">{q.pairs.map(([a]) => <button key={a} type="button" disabled={ok.includes(a)} aria-pressed={sel === a} className={cls(sel === a, ok.includes(a))} onClick={() => setSel(a)}><J className="!text-[30px]">{a}</J></button>)}</div>
    <div className="grid gap-2">{right.map((b) => { const d = ok.some((a) => q.pairs.find((p) => p[0] === a)![1] === b); return <button key={b} type="button" disabled={d || !sel} className={`${cls(false, d)} ${bad === b ? 'salah !bg-badtint' : ''} disabled:cursor-default`} onClick={() => hit(b)}>{q.rightJawi ? <J className="!text-[30px]">{b}</J> : <span dir="ltr" className="text-lg font-medium"><Mix t={b} /></span>}</button>; })}</div></div></div>;
}

export interface Result { right: number; total: number; ratio: number; wrong: Question[] }
interface Props { qs: Question[]; title: string; back: string; exam?: boolean; lives?: number; reviewing?: boolean; onDone?: (r: Result) => void; after?: (r: Result, again: () => void) => ReactNode; again?: () => void; none?: string }

export function Quiz({ qs, title, back, exam, lives, reviewing, onDone, after, again, none }: Props) {
  const [queue, setQueue] = useState(qs), [i, setI] = useState(0), [a, setA] = useState<any>(null), [v, setV] = useState<Verdict | null>(null), [tries, setTries] = useState(0), [right, setRight] = useState(0), [wrong, setWrong] = useState<Question[]>([]), [end, setEnd] = useState<Result | null>(null), [hearts, setHearts] = useState(lives ?? 0);
  const box = useRef<HTMLDivElement>(null); const total = qs.length;
  useEffect(() => { setQueue(qs); setI(0); setA(null); setV(null); setTries(0); setRight(0); setWrong([]); setEnd(null); setHearts(lives ?? 0); }, [qs]);
  const q = queue[i];
  useEffect(() => { if (q?.audio && ['dengar-huruf', 'dengar-suku', 'dengar-kata', 'dengar-ayat', 'imlak-kata', 'imlak-ayat'].includes(q.type)) { const t = setTimeout(() => say(q.audio!), 350); return () => { clearTimeout(t); stop(); }; } }, [q?.id]);
  useEffect(() => { box.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }, [i, end]);
  if (!qs.length) return <Shell back={back} title={title}><div className="card"><p>{none ?? 'Belum ada bahan untuk latihan ini. Lulus satu atau dua pelajaran dahulu, kemudian kembali ke sini.'}</p><a href={none ? back : '#belajar'} className="btn btn-main mt-4">{none ? 'Kembali' : 'Ke pelajaran'}</a></div></Shell>;
  if (end) return <Shell back={back} title={title}><div ref={box} tabIndex={-1} className="outline-none">{after ? after(end, again ?? (() => {})) : <Done r={end} back={back} again={again} />}</div></Shell>;
  const extra = i >= total, first = tries === 0 && !extra;
  function submit(x: any) {
    if (v) return; const r = check(q, x); setA(x); setV(r); answer(q, r, first, reviewing);
    if (first) { if (r.ok) setRight((n) => n + 1); else { setWrong((w) => [...w, q]); if (lives) setHearts((h) => h - 1); if (!exam && !lives) setQueue((k) => [...k, q]); } }
    else if (extra && !r.ok && tries === 0 && queue.length < total * 3) setQueue((k) => [...k, q]);
  }
  function next() { stop(); if ((lives && hearts <= 0) || i + 1 >= queue.length) { const n = lives ? Math.max(1, i + 1) : total; const r = { right, total: n, ratio: right / n, wrong }; setEnd(r); onDone?.(r); } else { setI(i + 1); setA(null); setV(null); setTries(0); } }
  const retry = () => { setA(null); setV(null); setTries((t) => t + 1); };
  const empty = a === null || a === '' || (Array.isArray(a) && !a.length);
  return <Shell back={back} title={title} right={lives ? <span className="font-bold text-bad" aria-label={`${hearts} nyawa lagi`}>{'●'.repeat(Math.max(0, hearts))}{'○'.repeat(lives - Math.max(0, hearts))}</span> : <span className="tabular-nums text-mute">{extra ? 'Ulang' : `${i + 1} / ${total}`}</span>}>
    <Bar v={(i + (v ? 1 : 0)) / queue.length} label="Kemajuan kuiz" />
    <div ref={box} tabIndex={-1} key={q.id + i + '-' + tries} className="masuk mt-5 outline-none">
      {extra && tries === 0 && <p className="mb-2 text-gold">Soalan ini tersalah tadi. Cuba sekali lagi.</p>}
      <h2 className="mb-4"><Mix t={q.prompt} /></h2>
      {q.audio && !['order'].includes(q.kind) && <div className="mb-5 flex justify-center"><Audio k={q.audio} big slow /></div>}
      {q.big && (q.bigJawi ? <div className={`mb-5 rounded-2xl bg-sunk px-5 py-3 ${q.big.length > 26 ? 'text-start' : 'text-center'}`} dir="rtl"><J klasik={q.big.length > 26} className="block whitespace-pre-line" style={{ fontSize: q.big.length > 60 ? 27 : q.big.length > 26 ? 32 : q.big.length > 12 ? 40 : 58 }}>{q.big}</J></div> : <p className="mb-5 rounded-2xl bg-sunk px-5 py-5 text-center text-2xl font-bold">{q.big}</p>)}
      {q.kind === 'choice' && <div className={`grid gap-2.5 ${q.optJawi && q.ans.length < 14 ? 'grid-cols-2' : ''}`} dir={q.optJawi ? 'rtl' : 'ltr'}>{q.opts.map((o) => { const st = !v ? '' : o === q.ans && (v.ok || !v) ? '!bg-tint outline outline-2 outline-brandfill' : o === a ? (v.ok ? '' : 'salah !bg-badtint outline outline-2 outline-bad') : 'opacity-55'; return <button key={o} type="button" data-opt disabled={!!v} onClick={() => submit(o)} className={`tap min-h-16 px-4 py-2 ${q.optJawi ? 'text-center' : 'text-start'} ${st}`}>{q.optJawi ? <J style={{ fontSize: o.length > 14 ? 24 : 32 }}>{o}</J> : <span className="text-lg"><Mix t={o} /></span>}</button>; })}</div>}
      {q.kind === 'match' && (v ? null : <MatchQ q={q} done={submit} />)}
      {q.kind === 'order' && <OrderQ q={q} v={v} a={a} set={setA} />}
      {q.kind === 'type' && (q.kb === 'jawi' ? <JawiInput v={a ?? ''} set={setA} disabled={!!v} space={q.ans.includes(' ')} onEnter={() => !empty && submit(a)} /> : <input autoFocus className="field-in !text-xl" aria-label="Jawapan dalam Rumi" autoCapitalize="none" autoComplete="off" spellCheck={false} disabled={!!v} value={a ?? ''} onChange={(e) => setA(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !empty && submit(a)} placeholder="Taip di sini" />)}
      {!v && (q.kind === 'type' || q.kind === 'order') && <button type="button" className="btn btn-main mt-4 w-full" disabled={empty} onClick={() => submit(a)}>Semak jawapan</button>}
      {v && <Feedback q={q} v={v} next={next} retry={retry} last={(!!lives && hearts <= 0) || i + 1 >= queue.length} />}
    </div></Shell>;
}
const Shell = ({ title, back, right, children }: { title: string; back: string; right?: ReactNode; children: ReactNode }) => <div className="wrap !max-w-2xl pb-10 pt-4"><div className="mb-3 flex items-center gap-2"><a href={back} className="icon-btn -ms-2 text-brand" aria-label="Keluar"><Icon n="tutup" /></a><p className="flex-1 font-bold">{title}</p>{right}</div>{children}</div>;

function OrderQ({ q, v, a, set }: { q: Extract<Question, { kind: 'order' }>; v: Verdict | null; a: string[] | null; set: (x: string[] | null) => void }) {
  const [ix, setIx] = useState<number[]>([]); useEffect(() => { if (a === null) setIx([]); }, [a]);
  const upd = (n: number[]) => { setIx(n); set(n.map((k) => q.tiles[k])); }; const sent = q.joiner === ' ';
  return <div dir="rtl"><div className={`mb-4 min-h-24 rounded-2xl bg-sunk px-4 py-2 ${sent ? '' : 'text-center'}`} aria-live="polite">{ix.length ? sent ? <div className="flex flex-wrap gap-2 py-2">{ix.map((k, p) => <button type="button" key={k} disabled={!!v} onClick={() => upd(ix.filter((_, z) => z !== p))} className="tap px-3"><J className="!text-[27px]">{q.tiles[k]}</J></button>)}</div> : <J style={{ fontSize: 48 }}>{ix.map((k) => q.tiles[k]).join('')}</J> : <span dir="ltr" className="block py-7 text-center text-mute">Sentuh jubin, bermula dari kanan.</span>}</div>
    {!v && <><div className="flex flex-wrap justify-center gap-2">{q.tiles.map((t, k) => <button type="button" key={k} data-tile={k} disabled={ix.includes(k)} onClick={() => upd([...ix, k])} className="tap min-w-14 px-3 disabled:opacity-25"><J className="!text-[30px]">{t}</J></button>)}</div>
      <div className="mt-3 text-center"><button type="button" dir="ltr" className="btn btn-line" disabled={!ix.length} onClick={() => upd(ix.slice(0, -1))}><Icon n="undur" />Undur satu</button></div></>}</div>;
}
function Feedback({ q, v, next, retry, last }: { q: Question; v: Verdict; next: () => void; retry: () => void; last: boolean }) {
  const e = q.ex, btn = useRef<HTMLButtonElement>(null); useEffect(() => { btn.current?.focus({ preventScroll: true }); btn.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, []);
  const ans = q.kind === 'match' ? null : q.audio;
  return <section aria-live="assertive" className={`masuk mt-5 rounded-2xl p-5 ${v.ok ? 'bg-tint' : 'bg-badtint'}`}>
    <h3 className={`flex items-center gap-2 ${v.ok ? 'text-brand' : 'text-bad'}`}><Icon n={v.ok ? 'ya' : 'tutup'} />{v.ok ? 'Betul' : 'Belum tepat'}</h3>
    {!v.ok && <div className="mt-3 flex flex-wrap items-center gap-x-4"><span>Jawapan betul:</span>{q.kind === 'match' ? <span className="flex flex-wrap gap-x-5">{q.pairs.map(([a, b]) => <span key={a}><J>{a}</J> = {q.rightJawi ? <J>{b}</J> : <Mix t={b} />}</span>)}</span> : e.correctJawi ? <J className="!text-[32px]">{e.correct}</J> : <strong className="text-lg"><Mix t={e.correct} /></strong>}{ans && hasClip(ans) && <Audio k={ans} />}</div>}
    {!v.ok && v.notes.length > 0 && <ul className="mt-2 list-disc ps-5">{v.notes.map((n) => <li key={n}><Mix t={n} /></li>)}</ul>}
    <p className="mt-2"><Mix t={e.why} /></p>
    {!v.ok && e.rule && <details className="mt-2"><summary className="cursor-pointer py-1.5 font-bold">Peraturan: <Mix t={e.rule.tajuk} /></summary><p className="mt-1"><Mix t={e.rule.mudah} /></p><p className="mt-1 text-mute">Pedoman, bahagian {e.rule.ref}</p></details>}
    {!v.ok && e.example && <p className="mt-2">Contoh lain: <J className="!text-[24px]">{e.example.jawi}</J> <span>({e.example.rumi})</span></p>}
    <div className="mt-4 flex flex-wrap gap-2">{!v.ok && <button type="button" className="btn btn-line" onClick={retry}>Cuba semula</button>}<button ref={btn} type="button" className="btn btn-main flex-1" onClick={next}>{last ? 'Lihat keputusan' : 'Seterusnya'}</button></div></section>;
}
export const Done = ({ r, back, again, note, children }: { r: Result; back: string; again?: () => void; note?: string; children?: ReactNode }) => <div className="card masuk text-center"><p className="font-head text-6xl font-extrabold text-brand tabular-nums">{Math.round(r.ratio * 100)}%</p><p className="mt-1 text-lg">{r.right} daripada {r.total} betul pada cubaan pertama.</p>{note && <p className="mx-auto mt-3 max-w-prose"><Mix t={note} /></p>}
  {r.wrong.length > 0 && <div className="mt-4 rounded-xl bg-sunk p-4 text-start"><p className="font-bold">Perlu diulang</p><ul className="mt-1 grid gap-x-6 sm:grid-cols-2">{[...new Map(r.wrong.map((q) => [q.ex.correct, q])).values()].slice(0, 8).map((q) => <li key={q.id} className="flex items-baseline gap-2">{q.ex.correctJawi ? <J className="!text-[24px]">{q.ex.correct}</J> : <span className="line-clamp-2"><Mix t={q.ex.correct} /></span>}</li>)}</ul></div>}
  <div className="mt-5 flex flex-wrap justify-center gap-2">{children}{again && <button className="btn btn-line" onClick={again}>Cuba set baharu</button>}<a className="btn btn-line" href={back}>Kembali</a></div></div>;
