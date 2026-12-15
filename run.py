import sys, time, json, os, wave, traceback
import numpy as np
name = sys.argv[1]
text = open('/tmp/b/text.txt', encoding='utf-8').read().strip()
out = '/tmp/b/out'; os.makedirs(out, exist_ok=True)
def save(label, audio, sr, spent, **more):
    a = np.asarray(audio); a = a.astype(np.float32).reshape(-1) if a.dtype != np.int16 else a.astype(np.float32).reshape(-1) / 32768
    with wave.open(f'{out}/{label}.wav', 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((np.clip(a, -1, 1) * 32767).astype('<i2').tobytes())
    r = dict(label=label, seconds=round(len(a) / sr, 1), spent=round(spent, 1), speed=round(len(a) / sr / spent, 2), sr=sr, **more)
    print('RESULT', json.dumps(r, ensure_ascii=False), flush=True)
    open(f'{out}/{label}.json', 'w').write(json.dumps(r, ensure_ascii=False))
def each(jobs):
    for j in jobs:
        try: j()
        except Exception: traceback.print_exc()
if name == 'nano':
    from vieneu import Vieneu
    t = Vieneu(mode='v3nano', threads=4); t.infer('Xin chào.')
    print([v[1] for v in t.list_preset_voices()])
    def go(v, label, **k):
        def f():
            s = time.time(); a = t.infer(text, voice=v, **k); save(label, a, 24000, time.time() - s)
        return f
    def clone():
        t.add_voice('XV', '/tmp/b/ref.wav', denoise=False); go('XV', 'nano-16b-xuan_vinh-nhan-ban')()
    each([go('Mạnh Dũng', 'nano-16b-manh_dung'), go('Mạnh Dũng', 'nano-8b-manh_dung', steps=8, sway=-1), go('Mai Anh', 'nano-16b-mai_anh'), clone])
elif name == 'vifast':
    sys.path.insert(0, '/tmp/vf/src')
    from vifasttts.runtime.onnx_engine import synthesize_onnx
    from huggingface_hub import hf_hub_download as g
    for r, l in [('dvchd/vifasttts-ngochuyen-small', 'vifast-small-ngoc_huyen')]:
        a = g(r, 'onnx/acoustic.onnx'); v = g(r, 'onnx/vocoder.onnx')
        synthesize_onnx('Xin chào.', a, '/tmp/x.wav', vocoder_path=v, provider='cpu')
        s = time.time(); au, sr = synthesize_onnx(text, a, '/tmp/x.wav', vocoder_path=v, provider='cpu', target_lufs=-16.0); save(l, au, sr, time.time() - s)
elif name == 'piper':
    from piper import PiperVoice, SynthesisConfig
    from huggingface_hub import HfApi, hf_hub_download as g, snapshot_download
    api = HfApi()
    def go(repo, onnx, label, speaker=None):
        def f():
            p = g(repo, onnx); g(repo, onnx + '.json')
            v = PiperVoice.load(p); cfg = SynthesisConfig(speaker_id=speaker)
            list(v.synthesize('Xin chào.', cfg)); s = time.time()
            ch = list(v.synthesize(text, cfg)); au = np.concatenate([c.audio_int16_array for c in ch])
            save(label, au, ch[0].sample_rate, time.time() - s)
        return f
    for r in ['CakeByVPBank/piper-v3-vietnamese-5speakers', 'quangdung/Piper_checkpoint', 'vnhellboy/vietnamese-piper-voices']:
        try:
            i = api.model_info(r, files_metadata=True); print(r, i.sha, i.card_data and i.card_data.get('license'))
            for x in i.siblings:
                if x.rfilename.endswith(('.onnx', '.json')) : print('  ', x.rfilename, x.size)
        except Exception as e: print(r, e)
    each([go('rhasspy/piper-voices', 'vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx', 'piper-vais1000'),
          go('CakeByVPBank/piper-v3-vietnamese-5speakers', 'vi_VN-csa-voice-piper-v3-medium.onnx', 'piper-cake-0', 0),
          go('CakeByVPBank/piper-v3-vietnamese-5speakers', 'vi_VN-csa-voice-piper-v3-medium.onnx', 'piper-cake-2', 2)])
elif name == 'korva':
    from huggingface_hub import HfApi
    i = HfApi().model_info('nghiakvnvsd/korva-tts-v1', files_metadata=True)
    print(i.sha, i.card_data)
    for x in i.siblings: print('  ', x.rfilename, x.size)
    from korva_tts import KorvaTTS
    t = KorvaTTS(); print(getattr(t, 'voices', None) or [m for m in dir(t) if 'voice' in m])
    t.synthesize('Xin chào.', voice='female1', language='vi')
    for v in ['female1', 'male1']:
        s = time.time(); au, sr = t.synthesize(text, voice=v, language='vi'); save('korva-' + v, au, sr, time.time() - s)
elif name == 'listen':
    import glob, re, unicodedata
    from faster_whisper import WhisperModel
    m = WhisperModel('large-v3-turbo', compute_type='int8', cpu_threads=4)
    norm = lambda s: re.sub(r'[^\w ]', '', re.sub(r'\s+', ' ', unicodedata.normalize('NFC', s).lower())).split()
    ref = norm(text)
    def wer(h):
        d = list(range(len(h) + 1))
        for i, a in enumerate(ref, 1):
            p, d[0] = d[0], i
            for j, b in enumerate(h, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (a != b))
        return d[-1] / len(ref)
    rows = []
    for w in sorted(glob.glob(out + '/*.wav')):
        s, _ = m.transcribe(w, language='vi', beam_size=5, condition_on_previous_text=False)
        hyp = ' '.join(x.text.strip() for x in s); j = json.load(open(w[:-3] + 'json')); j['word_error_pct'] = round(100 * wer(norm(hyp)), 1); j['heard'] = hyp; rows.append(j)
        print('SCORE', json.dumps({k: j[k] for k in j if k != 'heard'}, ensure_ascii=False), flush=True)
    json.dump(rows, open(out + '/scores.json', 'w'), ensure_ascii=False, indent=1)
