"""Synthesise Malay clips with Chatterbox Multilingual (MIT) and keep only takes
that a Malay speech recogniser hears as the intended text.
usage: make_audio.py LIST.json OUTDIR WORKER NWORKERS"""
import hashlib, json, sys, os, re, numpy as np, torch, soundfile as sf, librosa
torch.set_num_threads(2)
_l = torch.load; torch.load = lambda *a, **k: _l(*a, **{**k, 'map_location': 'cpu'})
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
from transformers import AutoProcessor, Wav2Vec2ForCTC
L, out, wi, wn = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
os.makedirs(out, exist_ok=True)
N = 'mesolitica/wav2vec2-xls-r-300m-mixed'
proc = AutoProcessor.from_pretrained(N); asr = Wav2Vec2ForCTC.from_pretrained(N).eval()
tts = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
inf = tts.t3.inference; CAP = [1000]
tts.t3.inference = lambda *a, **k: inf(*a, **{**k, 'max_new_tokens': CAP[0]})
norm = lambda s: re.sub(r'[^a-z ]', ' ', s.lower().replace('-', ' ')).split()
def dist(a, b):
    p = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = [i]
        for j, y in enumerate(b, 1): q.append(min(p[j] + 1, q[-1] + 1, p[j-1] + (x != y)))
        p = q
    return p[-1]
def hear(w16):
    with torch.no_grad(): ids = asr(**proc(w16, sampling_rate=16000, return_tensors='pt')).logits[0].argmax(-1).tolist()
    blank = proc.tokenizer.pad_token_id; ch = []; prev = None
    for f, i in enumerate(ids):
        if i != blank:
            c = proc.tokenizer.convert_ids_to_tokens(i); c = ' ' if c == '|' else c
            if i == prev and ch: ch[-1][2] = f
            else: ch.append([c, f, f])
        prev = i
    return ch
items = json.load(open(L))
order = {'huruf': 0, 'suku': 1, 'kata': 2, 'ayat': 3, 'petikan': 4}
items = sorted(enumerate(items), key=lambda t: order[t[1][0]])[wi::wn]
for idx, (g, key, text) in items:
    hid = hashlib.md5(key.encode()).hexdigest()[:12]; meta = f'{out}/{hid}.json'
    if os.path.exists(meta): continue
    tgt = ' '.join(norm(text)); short = g != 'ayat' and g != 'petikan'
    say = text[0].upper() + text[1:] + ('.' if text[-1].isalpha() else '')
    best = None
    for seed in range(6 if short else 3):
        torch.manual_seed(100 + seed); CAP[0] = 60 if short else 60 + len(text) * 3
        try: w = tts.generate(say, language_id='ms', exaggeration=0.4, cfg_weight=0.5, temperature=0.7)[0].numpy()
        except Exception as e: print('ERR', text, e, flush=True); continue
        ch = hear(librosa.resample(w, orig_sr=tts.sr, target_sr=16000))
        full = ''.join(c[0] for c in ch).strip(); cut = None
        if short:
            # drop rambling after the word: keep up to the end of the first token
            words = full.split(' '); n = len(tgt.split())
            first = ' '.join(words[:n])
            if len(words) > n:
                cnt, end = 0, None
                for c in ch:
                    if c[0] == ' ' and cnt: 
                        n -= 1
                        if n == 0: break
                    if c[0] != ' ': cnt += 1; end = c[2]
                cut = end
            full = first
        cer = dist(full.replace(' ', ''), tgt.replace(' ', '')) / max(1, len(tgt.replace(' ', '')))
        if ch:
            a = max(0, int((ch[0][1] * .02 - .16) * tts.sr)); e = cut if cut is not None else ch[-1][2]
            b = min(len(w), int((e * .02 + (.14 if cut is not None else .32)) * tts.sr)); clip = w[a:b].copy()
            f = int(.02 * tts.sr); clip[:f] *= np.linspace(0, 1, f); clip[-3*f:] *= np.linspace(1, 0, 3*f)
            if best is None or cer < best[0]: best = (cer, full, clip, seed)
        if best and best[0] == 0: break
        if best and not short and best[0] <= .06: break
    if best is None: continue
    sf.write(f'{out}/{hid}.wav', best[2], tts.sr)
    json.dump(dict(key=key, group=g, text=text, heard=best[1], cer=round(best[0], 3), seed=best[3], dur=round(len(best[2]) / tts.sr, 3)), open(meta, 'w'))
    print(g, text, '|', best[1], round(best[0], 2), flush=True)
