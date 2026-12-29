"""Joins finished clips into a few MP3 files and writes src/data/audio.json: key -> [file, start, seconds, passed].
usage: pack-audio.py CLIPDIR   (safe to re-run as more clips finish)"""
import hashlib, json, glob, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = sys.argv[1]; OUT = R + '/public/audio'
os.makedirs(OUT, exist_ok=True)
for f in glob.glob(OUT + '/*.mp3'): os.remove(f)
G = {}; skipped = []
for f in sorted(glob.glob(D + '/*.json')):
    m = json.load(open(f)); short = m['group'] in ('huruf', 'suku', 'kata')
    if m['cer'] > (.34 if short else .25): skipped.append((m['text'], m['heard'])); continue
    G.setdefault(m['group'], []).append((m, f[:-5] + '.wav', 1 if m['cer'] <= (0 if short else .12) else 0))
man = {}
for g, items in G.items():
    for k in range(0, len(items), 60):
        # A new set of clips gets a new name, so a cached file can never be read with the wrong offsets.
        tag = hashlib.md5(''.join(m['key'] + str(m['dur']) for m, _, _ in items[k:k + 60]).encode()).hexdigest()[:6]
        name = f'audio/{g}-{k // 60 + 1}-{tag}.mp3'; buf = [np.zeros(4800, np.float32)]; at = 4800; sr = 24000
        for m, w, ok in items[k:k + 60]:
            a, sr = sf.read(w, dtype='float32'); assert sr == 24000
            loud = np.sqrt((a[np.abs(a) > .01] ** 2).mean()) if (np.abs(a) > .01).any() else 1; a = a * min(.12 / loud, .97 / max(1e-6, np.abs(a).max()))
            # 50 ms of margin on both sides covers decoders that keep the MP3 start delay.
            man[m['key']] = [name, round(at / sr - .05, 3), round(len(a) / sr + .13, 3), ok]; buf += [a, np.zeros(6000, np.float32)]; at += len(a) + 6000
        with tempfile.NamedTemporaryFile(suffix='.wav') as t:
            sf.write(t.name, np.concatenate(buf), sr); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', t.name, '-ac', '1', '-b:a', '56k', f'{R}/public/{name}'], check=True)
json.dump(man, open(R + '/src/data/audio.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(man), 'clips', sum(v[3] for v in man.values()), 'verified; dropped', skipped)
