import { useEffect, useMemo, useRef, useState } from 'react';
import { LEVELS, LESSONS } from '../lib/data';
import { PASS, canWeekly, examPassed, finalExam, finishExam, levelExam, levelOpen, passed, weekKey, weeklyExam } from '../lib/game';
import { saveFile, use } from '../lib/claude';
import { update, useStore } from '../lib/store';
import { Head, Icon, toast } from '../ui/kit';
import { Done, Quiz } from '../ui/quiz';
import { Lost } from './learn';

export function Exams() {
  const s = useStore((x) => x), wk = `minggu-${weekKey()}`, all = examPassed(s, 'tahap-8');
  const Row = ({ h, t, d, open, id }: { h: string; t: string; d: string; open: boolean; id: string }) => { const e = s.exams[id], p = examPassed(s, id); const c = 'flex min-h-16 items-center gap-4 border-b border-line py-3 no-underline last:border-0'; const inner = <><span className={`grid size-11 shrink-0 place-items-center rounded-full ${p ? 'bg-goldfill text-[#2b2005]' : open ? 'bg-tint text-brand' : 'bg-sunk text-mute'}`}><Icon n={p ? 'ya' : open ? 'ujian' : 'kunci'} /></span><span className="flex-1"><b className="block text-lg leading-tight">{t}</b><span className="text-mute">{d}</span></span>{e && <span className="tabular-nums">{Math.round(e.best * 100)}%</span>}</>; return open ? <a className={c} href={h}>{inner}</a> : <div className={`${c} text-mute`}>{inner}</div>; };
  return <div className="wrap !max-w-3xl pb-10"><Head t="Ujian" sub="Markah lulus 80%, dikira daripada jawapan pertama. Boleh diulang seberapa kerap yang anda mahu, dengan soalan yang berlainan." />
    <section className="card !py-1"><Row id={wk} h="#ujian-mingguan" t="Ujian mingguan" d={canWeekly(s) ? '20 soalan bercampur daripada semua yang telah dipelajari' : 'Dibuka selepas lulus tiga pelajaran'} open={canWeekly(s)} /></section>
    <h2 className="mb-2 mt-7">Ujian tahap</h2><section className="card !py-1">{LEVELS.map((l) => <Row key={l.n} id={`tahap-${l.n}`} h={`#ujian-tahap-${l.n}`} t={`Tahap ${l.n}: ${l.tajuk}`} d="15 soalan" open={levelOpen(s, l.n)} />)}</section>
    <h2 className="mb-2 mt-7">Peperiksaan akhir</h2><section className="card !py-1"><Row id="akhir" h="#ujian-akhir" t="Peperiksaan akhir" d={all ? '40 soalan daripada semua tahap' : 'Dibuka selepas lulus Ujian Tahap 8'} open={all} /></section>
    <p className="mt-5 text-mute">Kuiz pelajaran ada di hujung setiap pelajaran: {LESSONS.filter((l) => passed(s, l.id)).length} daripada {LESSONS.length} lulus.</p>
    {LEVELS.some((l) => examPassed(s, `tahap-${l.n}`)) && <><h2 className="mb-2 mt-7">Sijil</h2><div className="flex flex-wrap gap-2">{LEVELS.filter((l) => examPassed(s, `tahap-${l.n}`)).map((l) => <a key={l.n} className="btn btn-line" href={`#sijil-${l.n}`}>Tahap {l.n}</a>)}{examPassed(s, 'akhir') && <a className="btn btn-gold" href="#sijil-akhir">Sijil khatam</a>}</div></>}</div>;
}
export function Exam({ id }: { id: string }) {
  const [n, set] = useState(0), s0 = useStore((s) => s); const lv = +(id.match(/^tahap-(\d)$/)?.[1] ?? 0), key = id === 'mingguan' ? `minggu-${weekKey()}` : id;
  const ok = lv ? levelOpen(s0, lv) : id === 'mingguan' ? canWeekly(s0) : id === 'akhir' ? examPassed(s0, 'tahap-8') : null; const [allowed] = useState(ok);
  const qs = useMemo(() => (!allowed ? [] : lv ? levelExam(lv) : id === 'mingguan' ? weeklyExam() : finalExam()), [id, n]);
  if (ok === null || (lv && !LEVELS[lv - 1])) return <Lost />;
  if (!allowed) return <div className="wrap"><Head t="Ujian masih terkunci" back="#ujian" /><p className="card">{lv ? `Lulus Ujian Tahap ${lv - 1} dahulu.` : id === 'akhir' ? 'Lulus Ujian Tahap 8 dahulu.' : 'Lulus tiga pelajaran dahulu.'}</p></div>;
  const t = lv ? `Ujian Tahap ${lv}` : id === 'akhir' ? 'Peperiksaan akhir' : 'Ujian mingguan';
  return <Quiz key={id + n} exam qs={qs} title={t} back="#ujian" again={() => set(n + 1)} onDone={(r) => finishExam(key, r.ratio)} after={(r) => <Done r={r} back="#ujian" again={() => set(n + 1)} note={r.ratio >= PASS ? (lv && lv < 8 ? `Tahniah. Tahap ${lv + 1} kini terbuka.` : id === 'akhir' ? 'Tahniah, anda telah khatam Jawi Master.' : lv === 8 ? 'Tahniah. Peperiksaan akhir kini terbuka.' : 'Lulus. Kekalkan rentak minggu ini.') : 'Belum mencapai 80%. Ulang kaji perkara di bawah, kemudian cuba lagi.'}>{r.ratio >= PASS && lv > 0 && <><a className="btn btn-main" href={lv < 8 ? '#belajar' : '#ujian-akhir'}>{lv < 8 ? `Ke Tahap ${lv + 1}` : 'Peperiksaan akhir'}</a><a className="btn btn-gold" href={`#sijil-${lv}`}>Ambil sijil</a></>}{r.ratio >= PASS && id === 'akhir' && <a className="btn btn-gold" href="#sijil-akhir">Ambil sijil khatam</a>}</Done>} />;
}
export function Cert({ id }: { id: string }) {
  const s = useStore((x) => x), cv = useRef<HTMLCanvasElement>(null), key = id === 'akhir' ? 'akhir' : `tahap-${id}`, e = s.exams[key], ok = examPassed(s, key), l = LEVELS.find((x) => x.n === +id); const [can, setCan] = useState(true);
  useEffect(() => { if (window.claude?.use) use('downloads').then((d) => setCan(!!d)); }, []);
  useEffect(() => { if (!ok) return; let on = true; (async () => {
    await Promise.all(['700 60px "Scheherazade New"', '800 60px Alegreya', '400 30px "Alegreya Sans"'].map((f) => document.fonts.load(f, 'سA'))).catch(() => {}); const c = cv.current; if (!on || !c) return; const x = c.getContext('2d')!, W = 1600, H = 1130;
    x.fillStyle = '#FFFDF6'; x.fillRect(0, 0, W, H); x.fillStyle = '#0B5D46'; x.fillRect(0, 0, W, 210); for (let i = 0; i <= W / 40; i++) { x.beginPath(); x.arc(i * 40, 210, 17, 0, 7); x.fill(); }
    x.strokeStyle = '#D9AE4E'; x.lineWidth = 3; x.strokeRect(46, 262, W - 92, H - 308); x.textAlign = 'center';
    const T = (t: string, y: number, f: string, col: string, dir: CanvasDirection = 'ltr') => { x.font = f; x.fillStyle = col; x.direction = dir; x.fillText(t, W / 2, y, W - 180); };
    T('سيجيل ڤنچاڤاين', 140, '700 100px "Scheherazade New"', '#F3D68E', 'rtl'); T(id === 'akhir' ? 'Sijil Khatam Jawi Master' : `Sijil Pencapaian Tahap ${id}`, 360, '800 58px Alegreya', '#063D2F'); T('Diberikan kepada', 450, '400 34px "Alegreya Sans"', '#56645B'); T(s.nama || 'Nama anda', 545, '800 84px Alegreya', '#1D2B25');
    x.fillStyle = '#D9AE4E'; x.fillRect(W / 2 - 330, 580, 660, 3); T(id === 'akhir' ? 'kerana menamatkan lapan tahap dan lulus peperiksaan akhir' : `kerana lulus ujian "${l?.tajuk}"`, 655, '400 38px "Alegreya Sans"', '#1D2B25'); T(`Markah terbaik ${Math.round(e.best * 100)}%`, 715, '400 34px "Alegreya Sans"', '#1D2B25');
    x.save(); x.translate(W / 2, 860); for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(0, -34); x.lineTo(26, -62); x.lineTo(0, -94); x.lineTo(-26, -62); x.closePath(); x.fillStyle = id === 'akhir' || i < +id ? '#D9AE4E' : '#EFE4C6'; x.fill(); x.rotate(-Math.PI / 4); } x.restore();
    T(new Date(e.t).toLocaleDateString('ms-MY', { day: 'numeric', month: 'long', year: 'numeric' }), 1010, '400 32px "Alegreya Sans"', '#1D2B25'); T('Pengiktirafan pembelajaran kendiri daripada aplikasi Jawi Master. Bukan kelayakan rasmi.', 1054, '400 25px "Alegreya Sans"', '#56645B');
  })(); return () => { on = false; }; }, [s.nama, ok, id]);
  if (!ok) return <div className="wrap"><Head t="Sijil belum tersedia" back="#ujian" /><p className="card">Lulus ujian berkaitan dahulu untuk mendapatkan sijil ini.</p></div>;
  return <div className="wrap !max-w-3xl pb-10"><Head t="Sijil anda" back="#ujian" /><label htmlFor="nm" className="font-bold">Nama pada sijil</label><input id="nm" className="field-in mb-4 mt-1" maxLength={48} value={s.nama} onChange={(ev) => update((x) => ({ ...x, nama: ev.target.value }))} placeholder="Taip nama anda" /><canvas ref={cv} width={1600} height={1130} className="w-full rounded-xl" role="img" aria-label={`Sijil untuk ${s.nama || 'pelajar'}`} />
    {can ? <button className="btn btn-main mt-4" disabled={!s.nama.trim()} onClick={() => cv.current!.toBlob(async (b) => { if (!b || !(await saveFile(`sijil-jawi-${id}.png`, b))) toast('Muat turun tidak berjaya. Ambil tangkapan skrin sijil ini.'); })}><Icon n="simpan" />Muat turun PNG</button> : <p className="mt-4 text-mute">Paparan ini tidak membenarkan muat turun. Ambil tangkapan skrin untuk menyimpannya.</p>}</div>;
}
