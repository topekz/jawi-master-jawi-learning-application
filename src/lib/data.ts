import lexRaw from '../data/lexicon.json';
import wordsRaw from '../data/words.json';
import textsRaw from '../data/texts.json';
import lettersRaw from '../data/letters.json';
import rulesRaw from '../data/rules.json';
import curRaw from '../data/curriculum.json';

export interface Lex { j: string; s: 'P' | 'K' | 'S'; p?: string; loan?: 1; homo?: 1; r?: 1; n?: string }
export interface Word { rumi: string; cat: string; arti: string; en: string; ayat: string; tahap: number }
export interface Letter { c: string; nama: string; audio: string; rumi: string; asal: 'arab' | 'melayu'; nota: string; kelompok: 'A' | 'B' | 'C'; contoh: string[] }
export interface Rule { id: string; ref: string; tajuk: string; ringkas: string; mudah: string; lanjut: string; contoh: string[] }
export interface Passage { id: string; kind: string; level: number; title: string; lines: string[]; speakers?: string[]; notes?: string[]; source?: string; qs: { q: string; a: string; d: string[] }[] }
export interface QuizSpec { types: string[]; letters?: string[]; words?: string[]; sents?: string[]; rules?: string[]; cons?: string[]; passage?: string; frasa?: string[]; n: number }
export interface Lesson { id: string; level: number; tajuk: string; matlamat: string; min: number; blocks: { t: string; x: any }[]; quiz: QuizSpec }

export const LEX = lexRaw as unknown as Record<string, Lex>;
export const WORDS = wordsRaw.words as Word[];
export const CATS = wordsRaw.cats;
export const SENTS = textsRaw.sentences as { id: string; kind: string; rumi: string }[];
export const PASSAGES = textsRaw.passages as unknown as Passage[];
export const ARCHAIC = textsRaw.archaic;
export const LETTERS = lettersRaw as Letter[];
export const RULES = rulesRaw as Rule[];
export const LEVELS = curRaw.levels;
export const LESSONS = curRaw.lessons as unknown as Lesson[];

export const letterOf = (c: string) => LETTERS.find((l) => l.c === c);
export const ruleOf = (id: string) => RULES.find((r) => r.id === id);
export const wordOf = (r: string) => WORDS.find((w) => w.rumi.toLowerCase() === r.toLowerCase());
export const lessonsOf = (n: number) => LESSONS.filter((l) => l.level === n);
export const sentOf = (id: string) => SENTS.find((s) => s.id === id)!;

/** Letters that beginners mix up. Used for distractors and targeted drills. */
export const CONFUSE: string[][] = [
  ['ب', 'ت', 'ث', 'ن', 'ي'], ['ج', 'چ', 'ح', 'خ'], ['د', 'ذ', 'ر'], ['ر', 'ز', 'و'], ['س', 'ش', 'ص'], ['ص', 'ض'], ['ط', 'ظ'],
  ['ع', 'غ', 'ڠ'], ['ف', 'ڤ', 'ق'], ['ک', 'ݢ', 'ل'], ['ن', 'ڽ', 'ت'], ['و', 'ۏ', 'ق'], ['ه', 'ة', 'م'], ['ي', 'ى', 'ڽ'], ['ا', 'ل'], ['ء', 'ع'],
];
