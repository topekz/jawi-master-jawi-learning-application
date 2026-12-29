# Jawi Master: Dari Asas Hingga Mahir

Aplikasi web untuk belajar membaca dan menulis Jawi dari kosong. 8 tahap, 76 pelajaran, 14 modul latihan, ujian, sijil dan tutor. Antara muka dalam bahasa Melayu.

## Jalankan

```sh
npm install
npm run build
npm start            # http://localhost:8787, termasuk tutor AI
```

Tutor AI memerlukan kelayakan Claude pada pelayan. Tanpanya, tutor asas (berasaskan peraturan) tetap berfungsi.

```sh
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Pelayan menggunakan model Claude yang ditetapkan dalam `server/index.mjs`, dengan sandaran model automatik (`fallbacks`). Model itu memerlukan pengekalan data 30 hari. `dist/` juga boleh dihoskan sebagai fail statik biasa, tanpa tutor AI.

## Susunan

| Folder | Isi |
|---|---|
| `src/data/*.json` | Semua kandungan: huruf, kata, petikan, peraturan, kurikulum, garisan huruf. Diasingkan daripada kod |
| `content/` | Sumber yang disunting manusia; `npm run content` membina `lexicon.json`, `words.json`, `texts.json` |
| `src/engine/` | Sambungan huruf, ejaan, kuiz, ulangan berjarak, jejak tulisan. Tiada DOM |
| `src/lib/` | Simpanan (IndexedDB), audio, permainan, tutor |
| `src/ui/`, `src/pages/` | Antara muka React |
| `server/` | Pelayan fail dan API tutor |
| `tools/` | Pembina kandungan, audio dan service worker |

## Ujian

```sh
npm test                                  # ejaan, sambungan, kuiz, ulangan, jejak
npm run build && PORT=8790 npm start &    # kemudian:
node tests/e2e.cjs                        # pelayar sebenar; perlukan Playwright
```

`npm run content` gagal jika mana-mana perkataan dalam pelajaran tiada ejaan yang disemak.

## Sumber ejaan

- Peraturan: *Pedoman Umum Ejaan Jawi Bahasa Melayu*, Dewan Bahasa dan Pustaka. Setiap peraturan menyebut nombor bahagian.
- Senarai kata: [goodmami/rumi-jawi](https://github.com/goodmami/rumi-jawi) (Mohd Zamri Murah, Michael Wayne Goodman, Faizah Binte Zakaria). READMEnya membenarkan penggunaan bebas, tetapi lesen muktamadnya belum ditetapkan; semak sebelum penerbitan komersial.
- Contoh ujian: [JawiConverter](https://github.com/mahalisyarifuddin/JawiConverter) (MIT).

## Had yang diketahui

- Suara dijana komputer (Chatterbox Multilingual, MIT) dan disaring dengan pengecaman suara. Belum didengar oleh penutur Melayu.
- Ejaan belum disemak oleh guru Jawi bertauliah.
- Jejak berpandu menyemak urutan dan arah garisan. Aplikasi tidak mengecam tulisan tangan.
