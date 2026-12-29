import { Fragment, useEffect, useRef, useState } from 'react';
import type { Question } from '../engine/quiz';
import { aiKind, ask, offline, plan, type Mode, type Reply, type Turn } from '../lib/tutor';
import { update, useStore } from '../lib/store';
import { Chips, Icon, J, Mix, Head } from '../ui/kit';
import { Quiz } from '../ui/quiz';

const Inline = ({ t }: { t: string }) => <>{t.split(/(\*\*[^*]+\*\*)/).map((x, i) => (x.startsWith('**') && x.endsWith('**') && x.length > 4 ? <b key={i}><Mix t={x.slice(2, -2)} /></b> : <Mix key={i} t={x.replace(/`/g, '')} />))}</>;
function Rich({ t }: { t: string }) {
  return <>{t.trim().split(/\n{2,}/).map((p, i) => <div key={i} className="mt-2.5 first:mt-0">{p.split('\n').map((l, k) => { const h = l.match(/^#{1,4}\s+(.*)/), b = l.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)/); return h ? <p key={k} className="font-bold"><Inline t={h[1]} /></p> : b ? <p key={k} className="flex gap-2 ps-1"><span className="shrink-0 text-brand">{b[1] ? `${b[1]}.` : '•'}</span><span className="flex-1"><Inline t={b[2]} /></span></p> : <Fragment key={k}><p><Inline t={l} /></p></Fragment>; })}</div>)}</>;
}
type Msg = { who: 'saya' | 'tutor'; r: Reply };
let keep: Msg[] = [];
const EX = ['Kenapa "kepala" ada alif di hujung?', 'Beza ڤ dan ف', 'Terangkan hamzah', 'Semak: sekolah = سيکوله', 'Beri saya soalan'];
export function Tutor() {
  const mode = useStore((s) => s.set.mod); const [m, set] = useState<Msg[]>(keep), [q, setQ] = useState(''), [busy, setBusy] = useState<string | null>(null), [ai, setAi] = useState<'claude' | 'server' | null>(null), [useAi, setUse] = useState(true), [quiz, setQuiz] = useState<Question[] | null>(null), [err, setErr] = useState(''); const ac = useRef<AbortController | null>(null), end = useRef<HTMLDivElement>(null);
  useEffect(() => { let on = true; aiKind().then((k) => on && setAi(k)); return () => { on = false; ac.current?.abort(); }; }, []);
  useEffect(() => { keep = m; if (m.length) end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [m, busy !== null]);
  const setMode = (x: Mode) => update((s) => ({ ...s, set: { ...s.set, mod: x } }));
  async function send(text: string) {
    const t = text.trim(); if (!t || busy !== null) return; setQ(''); setErr(''); const hist: Turn[] = m.filter((x) => x.r.text).map((x) => ({ role: x.who === 'saya' ? 'user' : 'assistant', content: x.r.text })); const base: Msg[] = [...m, { who: 'saya', r: { text: t } }]; set(base);
    const off = offline(t, mode);
    if (!ai || !useAi || off.quiz && /soalan|latih|kuiz/i.test(t)) return set([...base, { who: 'tutor', r: off }]);
    setBusy(''); const c = (ac.current = new AbortController());
    try { const r = await ask(hist, t, mode, ai, setBusy, c.signal); set([...base, { who: 'tutor', r: { ...r, quiz: off.quiz } }]); }
    catch (e: any) { if (e?.code === 'not_granted') setAi(null); setErr(c.signal.aborted ? '' : e?.code === 'rate_limited' ? 'AI terlalu sibuk sekarang. Ini jawapan tutor asas.' : 'AI tidak dapat dihubungi. Ini jawapan tutor asas.'); set([...base, { who: 'tutor', r: off }]); }
    setBusy(null);
  }
  if (quiz) return <Quiz qs={quiz} title="Latihan tutor" back="#tutor" after={(r) => <div className="card text-center"><p className="font-head text-5xl font-extrabold text-brand">{r.right}/{r.total}</p><p className="mt-2">{r.ratio >= 0.8 ? 'Bagus. Anda sudah faham perkara ini.' : 'Baca semula penerangan tutor, kemudian cuba soalan lain.'}</p><button className="btn btn-main mt-4" onClick={() => setQuiz(null)}>Kembali kepada tutor</button></div>} />;
  return <div className="wrap !max-w-3xl pb-44"><Head t="Tutor" sub="Tanya tentang ejaan, huruf atau peraturan. Atau tampal ejaan anda untuk disemak." />
    <Chips label="Cara penerangan" v={mode} on={setMode} all={[['mudah', 'Terangkan macam saya 5 tahun'], ['lanjut', 'Penerangan linguistik']]} />
    <p className="mt-3 text-mute">{ai ? <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" className="size-5 shrink-0 accent-[#0B5D46]" checked={useAi} onChange={(e) => setUse(e.target.checked)} />Guna AI Claude untuk jawapan lebih luas. Ejaan yang tidak ditemui dalam daftar kata akan ditandakan.</label> : 'Tutor asas menjawab daripada peraturan dan daftar kata yang disemak, termasuk tanpa Internet.'}</p>
    <div className="mt-4 grid gap-3" aria-live="polite">{!m.length && <div className="flex flex-wrap gap-2">{EX.map((e) => <button key={e} className="chip !justify-start text-start" onClick={() => send(e)}><span><Mix t={e} /></span></button>)}<button className="chip" onClick={() => set([{ who: 'tutor', r: plan(mode) }])}>Rancang ulang kaji saya</button></div>}
      {m.map((x, i) => x.who === 'saya' ? <p key={i} className="ms-auto max-w-[85%] rounded-2xl rounded-ee-md bg-brandfill px-4 py-2.5 text-white"><Mix t={x.r.text} /></p> : <article key={i} className="card masuk max-w-[95%]" data-reply><Rich t={x.r.text} />
        {!!x.r.unverified?.length && <p className="mt-3 rounded-xl bg-badtint p-3 text-[16px]">Belum disahkan: {x.r.unverified.map((w) => <J key={w} className="mx-1.5">{w}</J>)}. Ejaan ini tiada dalam daftar kata kami. Semak dengan kamus DBP.</p>}
        {(x.r.quiz?.length || x.r.links) && <div className="mt-3 flex flex-wrap gap-2">{!!x.r.quiz?.length && <button className="btn btn-main" onClick={() => setQuiz(x.r.quiz!)}>Jawab {x.r.quiz.length} soalan</button>}{x.r.links?.map(([t, h]) => <a key={h} className="btn btn-line" href={h}>{t}</a>)}</div>}<p className="mt-2 text-[15px] text-mute">{x.r.ai ? 'Dijana oleh AI. Boleh tersilap.' : 'Daripada data yang disemak.'}</p></article>)}
      {busy !== null && <article className="card max-w-[95%]">{busy ? <Rich t={busy} /> : <p className="animate-pulse">Sedang berfikir…</p>}<button className="btn btn-line mt-3" onClick={() => ac.current?.abort()}>Berhenti</button></article>}{err && <p role="alert" className="text-bad">{err}</p>}<div ref={end} className="h-px scroll-mb-48" /></div>
    <form className="fixed inset-x-0 bottom-[68px] z-20 border-t border-line bg-bg md:bottom-0" onSubmit={(e) => { e.preventDefault(); send(q); }}><div className="wrap flex !max-w-3xl items-end gap-2 py-2.5"><input id="tq" className="field-in flex-1" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tanya tutor" aria-label="Soalan anda" autoComplete="off" />{m.length > 0 && <button type="button" className="icon-btn text-mute" aria-label="Kosongkan perbualan" onClick={() => { set([]); setErr(''); }}><Icon n="padam" /></button>}<button className="icon-btn btn-main" aria-label="Hantar" disabled={!q.trim() || busy !== null}><Icon n="hantar" /></button></div></form></div>;
}
