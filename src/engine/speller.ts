/**
 * Rule-based Rumi → Jawi speller for Malay root words, following
 * "Pedoman Umum Ejaan Jawi Bahasa Melayu" (DBP). Section numbers are kept on
 * every step so the UI can say WHY a letter is written.
 *
 * Input convention: é = e taling, e = e pepet.
 * The curated lexicon always wins over this engine; the engine explains it, and
 * supplies an *estimate* for words outside the lexicon.
 */
export interface Step { rumi: string; jawi: string; rule: string; why: string }
export interface Opts { /** loanword from English/European: final k → ک (12.4) */ loan?: boolean; /** 8.17 homograph alif */ homograf?: boolean }

const V = 'aeéiou';
const CONS: Record<string, string> = {
  ng: 'ڠ', ny: 'ڽ', sy: 'ش', kh: 'خ', gh: 'غ', b: 'ب', c: 'چ', d: 'د', f: 'ف', g: 'ݢ', h: 'ه', j: 'ج', k: 'ک', l: 'ل',
  m: 'م', n: 'ن', p: 'ڤ', q: 'ق', r: 'ر', s: 'س', t: 'ت', v: 'ۏ', w: 'و', x: 'کس', y: 'ي', z: 'ز',
};
/** Common words the pedoman lists as exceptions (section 10, 7.2, 7.3). */
export const EXCEPTIONS: Record<string, string> = {
  ada: 'اد', apa: 'اڤ', béta: 'بيت', bin: 'بن', binti: 'بنت', dari: 'دري', daripada: 'درڤد', ia: 'اي', ini: 'اين', itu: 'ايت',
  jika: 'جک', kepada: 'کڤد', kita: 'کيت', lima: 'ليم', maka: 'مک', pada: 'ڤد', demikian: 'دمکين', dan: 'دان', dia: 'دي',
};

const isV = (p?: string) => !!p && (V.includes(p) || p === 'ai' || p === 'au' || p === 'oi');

export function phonemes(w: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < w.length; ) {
    const two = w.slice(i, i + 2);
    if (['ng', 'ny', 'sy', 'kh', 'gh'].includes(two)) { out.push(two); i += 2; }
    else { out.push(w[i]); i++; }
  }
  // ai/au/oi are diphthongs at the end of a word, or before a consonant+vowel
  // ("meterai", "baiduri"); before a word-final consonant they are two
  // syllables ("na-ik", "la-ut").
  const res: string[] = [];
  for (let i = 0; i < out.length; i++) {
    const pair = out[i] + (out[i + 1] ?? '');
    if (['ai', 'au', 'oi'].includes(pair) && (i + 2 === out.length || (!isV(out[i + 2]) && isV(out[i + 3]))) && !(i === 0 && out.length === 2) && res.some(isV))
      { res.push(pair); i++; }
    else if (['ai', 'au', 'oi'].includes(pair) && !isV(out[i + 2]) && isV(out[i + 3])) { res.push(pair); i++; }
    else if (['ai', 'oi'].includes(pair) && i + 2 === out.length) { res.push(pair); i++; }
    else res.push(out[i]);
  }
  return res;
}

export interface Syl { on: string[]; v: string; coda: string[] }
export function syllables(w: string): Syl[] {
  const p = phonemes(w);
  const nuc = p.map((x, i) => (isV(x) ? i : -1)).filter((i) => i >= 0);
  if (!nuc.length) return [{ on: p, v: '', coda: [] }];
  const out: Syl[] = [];
  let start = 0;
  nuc.forEach((n, k) => {
    const next = nuc[k + 1];
    let end: number;
    if (next === undefined) end = p.length;
    else {
      const gap = next - n - 1;
      end = gap <= 1 ? n + 1 : gap === 2 ? n + 2 : n + 2;
    }
    out.push({ on: p.slice(start, n), v: p[n], coda: p.slice(n + 1, end) });
    start = end;
  });
  return out;
}
export const syllabify = (w: string) => syllables(w).map((s) => s.on.join('') + s.v + s.coda.join(''));

const VN: Record<string, string> = { i: 'i', é: 'é taling', o: 'o', u: 'u', a: 'a', e: 'e pepet' };

export function spell(input: string, o: Opts = {}): { jawi: string; steps: Step[]; syl: string[]; exception?: boolean } {
  const w = input.toLowerCase();
  if (EXCEPTIONS[w]) return {
    jawi: EXCEPTIONS[w], syl: syllabify(w), exception: true,
    steps: [{ rumi: w, jawi: EXCEPTIONS[w], rule: '10', why: 'Ejaan lazim: perkataan ini dikecualikan daripada aturan biasa, jadi ejaannya perlu diingat.' }],
  };
  const S = syllables(w);
  const N = S.length;
  const steps: Step[] = [];
  const add = (rumi: string, jawi: string, rule: string, why: string) => steps.push({ rumi, jawi, rule, why });

  S.forEach((s, i) => {
    const last = i === N - 1, penult = i === N - 2;
    const prev = S[i - 1];
    const bare = s.on.length === 0;
    const open = s.coda.length === 0;
    s.on.forEach((c) => add(c, CONS[c] ?? c, c === 'v' ? '6.2' : '2.2', `Bunyi [${c}] ditulis dengan huruf ${CONS[c] ?? c}.`));

    const prevV = prev && prev.coda.length === 0 ? prev.v : '';
    const hz = bare && i > 0;
    switch (s.v) {
      case 'a': {
        if (bare && i === 0) { add('a', 'ا', '4.2(i)', 'Vokal [a] yang membuka suku kata ditulis dengan alif.'); break; }
        if (hz && prevV === 'a') { add('a', 'ء', '3.12', 'Dua bunyi [a] bertemu, jadi hamzah menggantikan alif kedua.'); break; }
        if (hz) { add('a', 'ا', '4.2(i)', 'Vokal [a] yang membuka suku kata ditulis dengan alif.'); break; }
        if (N === 1) {
          if (open) add('a', 'ا', '7.1', 'Kata satu suku kata yang terbuka ditulis dengan huruf vokal.');
          else if (s.on[0] === 'w') add('a', 'ا', '7.2', 'Kata satu suku kata yang bermula dengan wau (seperti wang) ditulis dengan alif.');
          else add('a', '', '7.2', 'Dalam kata satu suku kata yang tertutup, [a] tidak ditulis.');
          break;
        }
        if (!last) {
          if (!open) {
            if (o.homograf && penult) add('a', 'ا', '8.17', 'Alif ditulis supaya tidak keliru dengan kata lain yang berbunyi [e] pepet.');
            else add('a', '', '4.2(ii)', 'Suku kata ini tertutup (berakhir dengan konsonan), jadi [a] tidak ditulis.');
          } else if (penult) add('a', 'ا', '4.2(i)', 'Suku kata kedua dari belakang ini terbuka, jadi [a] ditulis dengan alif.');
          else if (o.loan) add('a', 'ا', '9.3(iii)', 'Kata serapan Inggeris/Eropah mengekalkan alif pada suku kata pertama.');
          else add('a', '', '9.3', 'Dalam kata tiga suku kata atau lebih, [a] pada suku kata awal biasanya tidak ditulis.');
          break;
        }
        // final syllable
        if (!open) {
          if (s.on.at(-1) === 'w' && prev && prev.v === 'é' && prev.coda.length === 0) add('a', 'ا', '8.12', 'Kekecualian: suku kata akhir -wa- selepas [é] terbuka ditulis dengan alif.');
          else add('a', '', '4.2(ii)', 'Suku kata akhir ini tertutup, jadi [a] tidak ditulis.');
          break;
        }
        const on = s.on.at(-1)!;
        if (on === 'k' || on === 'g') {
          if (prev.v === 'e' && prev.coda.length === 0) add('a', 'ا', '8.4', 'Suku kata sebelumnya [e] pepet, jadi [a] di akhir ditulis dengan alif.');
          else add('a', '', prev.coda.length ? '8.6' : '8.3', `Hukum Ka-Ga: selepas ${CONS[on]}, bunyi [a] di akhir kata tidak ditulis.`);
          break;
        }
        if (prev.v === 'a' && prev.coda.length === 0) {
          if (['d', 'r', 'l', 'w', 'ng'].includes(on)) add('a', 'ا', '8.2(i)', `Kaedah Dal-Ra-Lam-Wau-Nga: suku akhir bermula dengan ${CONS[on]}, jadi alif ditulis.`);
          else if (on === 'm' && prev.on.at(-1) === 'r') add('a', 'ا', '8.2 Catatan 1', 'Kata yang berakhir dengan -rama ditulis dengan alif.');
          else add('a', '', '8.2(ii)', 'Pola a–a: alif cukup pada suku kata sebelumnya sahaja kerana suku akhir bukan Dal-Ra-Lam-Wau-Nga.');
          break;
        }
        add('a', 'ا', prev.v === 'e' ? '8.4' : prev.coda.length ? '8.6' : '8.5', prev.v === 'e' && !prev.coda.length
          ? 'Suku kata sebelumnya [e] pepet, jadi [a] di akhir ditulis dengan alif.'
          : 'Suku kata akhir terbuka: [a] ditulis dengan alif.');
        break;
      }
      case 'e':
        if (bare && i === 0) add('e', 'ا', '4.5(i)', 'Vokal [e] pepet di awal kata ditulis dengan alif.');
        else if (last && open && N > 1) add('e', 'ى', '4.5(iii)', 'Vokal [e] pepet di hujung kata ditulis dengan ى (ye, ya tanpa titik).');
        else add('e', '', '4.5(ii)', 'Vokal [e] pepet di tengah kata tidak ditulis.');
        break;
      case 'i': case 'é':
        if (bare && i === 0) add(s.v, 'اي', s.v === 'i' ? '4.3(i)' : '4.4(i)', `Vokal [${VN[s.v]}] di awal kata ditulis dengan alif + ya.`);
        else if (hz && ['a', 'u', 'o'].includes(prevV) && !(prevV !== 'a' && open)) add(s.v, 'ءي', '3.9', `Hamzah memisahkan dua vokal (${prevV}-${s.v}) di tengah kata.`);
        else if (hz && prevV === 'a') add(s.v, 'ءي', '3.12', `Hamzah memisahkan dua vokal (${prevV}-${s.v}).`);
        else add(s.v, 'ي', s.v === 'i' ? '4.3(ii)' : '4.4(ii)', `Vokal [${VN[s.v]}] ditulis dengan huruf ya.`);
        break;
      case 'o': case 'u':
        if (bare && i === 0) add(s.v, 'او', s.v === 'o' ? '4.6(i)' : '4.7(i)', `Vokal [${s.v}] di awal kata ditulis dengan alif + wau.`);
        else if (hz && prevV === 'a') add(s.v, 'ءو', '3.9', `Hamzah memisahkan dua vokal (a-${s.v}).`);
        else add(s.v, 'و', s.v === 'o' ? '4.6(ii)' : '4.7(ii)', `Vokal [${s.v}] ditulis dengan huruf wau.`);
        break;
      case 'ai': add('ai', bare && i === 0 ? 'اءي' : 'اي', bare && i === 0 ? '5.1(i)' : '5.1(ii)', 'Diftong [ai] ditulis dengan alif + ya.'); break;
      case 'au': add('au', bare && i === 0 ? 'اءو' : 'او', bare && i === 0 ? '5.2(i)' : '5.2(ii)', 'Diftong [au] ditulis dengan alif + wau.'); break;
      case 'oi': add('oi', bare && i === 0 ? 'اووي' : 'وي', bare && i === 0 ? '5.3(i)' : '5.3(ii)', 'Diftong [oi] ditulis dengan wau + ya.'); break;
    }
    s.coda.forEach((c, k) => {
      if (c === 'k' && last && k === s.coda.length - 1) {
        if (o.loan) add('k', 'ک', '12.4', 'Kata serapan Inggeris/Eropah: k di akhir ditulis dengan kaf.');
        else add('k', 'ق', '6.3', 'Bunyi k di akhir kata Melayu jati (hentian glotis) ditulis dengan qaf.');
      } else add(c, CONS[c] ?? c, '2.2', `Bunyi [${c}] ditulis dengan huruf ${CONS[c] ?? c}.`);
    });
  });
  return { jawi: steps.map((s) => s.jawi).join(''), steps, syl: syllabify(w) };
}

export type Suffix = 'an' | 'kan' | 'i' | 'nya' | 'ku' | 'mu' | 'lah' | 'kah' | 'pun' | 'wan' | 'man' | 'tah';
/** 13.10, 13.11, 15, 16 — attach a suffix to an already-spelled Jawi base. */
export function addSuffix(rumiBase: string, jawiBase: string, suf: Suffix): { jawi: string; rule: string; why: string } {
  const simple: Record<string, [string, string]> = { kan: ['کن', '13.9'], nya: ['ڽ', '15.1'], ku: ['کو', '15.1'], mu: ['مو', '15.1'], lah: ['له', '16.1'], kah: ['که', '16.1'], tah: ['ته', '16.1'], pun: ['ڤون', '16.2'], wan: ['وان', '13.9'], man: ['من', '13.9'] };
  if (simple[suf]) return { jawi: jawiBase + simple[suf][0], rule: simple[suf][1], why: `Akhiran -${suf} dirangkaikan terus pada kata dasar.` };
  const endsA = /a$/.test(rumiBase);
  const endsU = /[uo]$/.test(rumiBase);
  const base = endsA && !/ا$/.test(jawiBase) ? jawiBase.replace(/ى$/, '') + 'ا' : jawiBase;
  if (suf === 'an') {
    if (endsA) return { jawi: base + 'ءن', rule: '13.10(ii)', why: 'Kata dasar berakhir dengan [a]: pastikan ada alif, kemudian tambah hamzah + nun.' };
    if (endsU) return { jawi: base + 'ان', rule: '13.10(i)', why: 'Kata dasar berakhir dengan wau: tambah alif + nun.' };
    return { jawi: base + 'ن', rule: '13.10(iii)', why: 'Kata dasar tidak berakhir dengan alif atau wau: tambah nun sahaja.' };
  }
  if (endsA) return { jawi: base + 'ءي', rule: '13.11(i)', why: 'Kata dasar berakhir dengan [a]: tambah hamzah + ya.' };
  if (endsU) return { jawi: base + 'ءي', rule: '13.11(ii)', why: 'Kata dasar berakhir dengan wau: tambah hamzah + ya.' };
  return { jawi: base + 'ي', rule: '13.11(iii)', why: 'Tambah ya sahaja.' };
}

/** 13.5–13.7, 14.1 — di/ke/se in front of a word. */
export function addShortPrefix(p: 'di' | 'ke' | 'se', jawiBase: string): { jawi: string; rule: string; why: string } {
  const h = { di: 'د', ke: 'ک', se: 'س' }[p];
  if (jawiBase.startsWith('ا')) return { jawi: h + 'أ' + jawiBase.slice(1), rule: p === 'di' ? '13.5(i)' : p === 'se' ? '13.6(i)' : '13.7(i)', why: 'Kata dasar bermula dengan alif, jadi hamzah diletakkan di atas alif.' };
  return { jawi: h + jawiBase, rule: p === 'di' ? '13.5(ii)' : p === 'se' ? '13.6(ii)' : '13.7(ii)', why: `Huruf ${h} dirangkaikan terus dengan kata dasar.` };
}
