import { Component, StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { stop, unlock } from './lib/audio';
import { LETTERS } from './lib/data';
import { liveStreak, onBadge } from './lib/game';
import { inClaude } from './lib/claude';
import { boot, useStore } from './lib/store';
import { Icon, J, Toasts, toast } from './ui/kit';
import { Home } from './pages/home';
import { LessonPage, Lost, Path } from './pages/learn';
import { Module, Practice } from './pages/practice';
import { Cert, Exam, Exams } from './pages/exams';
import { Tutor } from './pages/tutor';
import { Ref, Settings } from './pages/ref';

const TABS: [string, string][] = [['utama', 'Utama'], ['belajar', 'Belajar'], ['latihan', 'Latihan'], ['ujian', 'Ujian'], ['tutor', 'Tutor']];
const read = () => decodeURIComponent(location.hash.slice(1)) || 'utama';
function View({ h }: { h: string }) {
  const [a, ...r] = h.split('-'); const rest = r.join('-');
  switch (a) {
    case 'utama': return <Home />; case 'belajar': return <Path />;
    case 'p': return <LessonPage key={r.slice(0, 2).join('-')} id={r.slice(0, 2).join('-')} step={+(r[2] ?? 1) || 1} />;
    case 'latihan': return r[0] ? <Module key={h} id={r[0]} arg={r[1] && LETTERS[+r[1] - 1]?.c} /> : <Practice />;
    case 'ujian': return rest ? <Exam key={rest} id={rest} /> : <Exams />;
    case 'sijil': return <Cert key={rest} id={rest} />; case 'tutor': return <Tutor />; case 'rujukan': return <Ref tab={r[0]} />; case 'tetapan': return <Settings />;
    default: return <Lost />;
  }
}
function App() {
  const [h, set] = useState(read); const st = useStore(liveStreak); const xp = useStore((s) => s.xp);
  useEffect(() => { const f = () => { stop(); set(read()); if (!/^p-/.test(read())) scrollTo(0, 0); else scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => onBadge((b) => toast(`Lencana baharu: ${b}`)), []);
  const top = h.split('-')[0], tab = top === 'p' ? 'belajar' : top === 'sijil' ? 'ujian' : top;
  return <><a href="#kandungan" onClick={(e) => { e.preventDefault(); document.querySelector('main')?.focus(); }} className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-paper focus:p-3">Langkau ke kandungan</a>
    <header className="sticky top-0 z-30 bg-fielddeep text-onfield"><div className="wrap flex h-14 items-center gap-1"><a href="#utama" className="me-auto flex items-center gap-2 no-underline"><J className="!text-[27px] !leading-none text-goldfill">جاوي</J><span className="font-head text-xl font-bold">Jawi Master</span></a>
      <nav aria-label="Utama" className="hidden md:flex">{TABS.map(([k, t]) => <a key={k} href={`#${k}`} aria-current={tab === k ? 'page' : undefined} className={`flex h-14 items-center px-3.5 no-underline ${tab === k ? 'font-bold text-goldfill shadow-[inset_0_-3px_var(--gold-fill)]' : 'hover:text-goldfill'}`}>{t}</a>)}</nav>
      <span className="ms-2 flex items-center gap-1 tabular-nums" title={`${st} hari berturut-turut, ${xp} XP`}><Icon n="api" size={20} className="text-goldfill" />{st}</span><a href="#rujukan" className="icon-btn" aria-label="Rujukan"><Icon n="rujukan" /></a><a href="#tetapan" className="icon-btn -me-2" aria-label="Tetapan"><Icon n="tetapan" /></a></div></header>
    <main tabIndex={-1} className="min-h-[70vh] pb-20 outline-none md:pb-4"><Guard key={h}><View h={h} /></Guard></main>
    <nav aria-label="Navigasi bawah" className="fixed inset-x-0 bottom-0 z-30 grid h-[68px] grid-cols-5 border-t border-line bg-paper md:hidden">{TABS.map(([k, t]) => <a key={k} href={`#${k}`} aria-current={tab === k ? 'page' : undefined} className={`flex flex-col items-center justify-center gap-0.5 text-[14px] no-underline ${tab === k ? 'font-bold text-brand' : 'text-mute'}`}><span className={`grid h-8 w-14 place-items-center rounded-full ${tab === k ? 'bg-goldtint' : ''}`}><Icon n={k} /></span>{t}</a>)}</nav><Toasts /></>;
}
class Guard extends Component<{ children: ReactNode }, { e: boolean }> { state = { e: false }; static getDerivedStateFromError() { return { e: true }; } render() { return this.state.e ? <div className="wrap pt-8"><div className="card"><h2>Halaman ini gagal dibuka</h2><p className="my-3">Kemajuan anda masih tersimpan. Buka semula halaman utama dan cuba lagi.</p><a className="btn btn-main" href="#utama" onClick={() => setTimeout(() => location.reload(), 50)}>Halaman utama</a></div></div> : this.props.children; } }

addEventListener('pointerdown', unlock, { once: true });
boot().finally(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>));
if ('serviceWorker' in navigator && !inClaude() && import.meta.env.PROD && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
