"""Makes the Nano files the app downloads: the four graphs with half-precision
weights, and the 29 voices (11 presets, 18 enrolled from Turbo speech)."""
import glob, hashlib, json, os, re, shutil, sys, time, unicodedata
import numpy as np, onnx, onnxruntime as ort, soundfile as sf
from onnx import TensorProto, helper, numpy_helper
from pathlib import Path
from vieneu import Vieneu
R = Path('/tmp/b'); OUT = R / 'out'; OUT.mkdir(parents=True, exist_ok=True); LISTEN = R / 'listen'; LISTEN.mkdir(exist_ok=True)
PRESETS = {'Adam': 'adam', 'Ái Hân': 'ai_han', 'Mỹ Duyên': 'my_duyen', 'Đức Trí': 'duc_tri', 'Hữu Quân': 'huu_quan', 'Xuân Tiên': 'xuan_tien', 'Mai Anh': 'mai_anh', 'Trúc Ly': 'truc_ly', 'Anh Khôi': 'anh_khoi', 'Minh Quân': 'minh_quan', 'Mạnh Dũng': 'manh_dung'}
CLONES = 'adam_bua doan_trang kim_thanh minh_duc minh_quan_pro minh_triet ngoc_huyen ngoc_linh ngoc_tran pham_tuyen quang_son quynh_anh thai_son thanh_binh thien_tam_duc thuc_doan thuy_dung xuan_vinh'.split()
TEXT = 'Đêm ấy trời không trăng, chỉ có gió thổi qua những hàng cây ven sông. Anh dừng lại, lắng nghe một hồi lâu, rồi khẽ hỏi: ai đang ở đó vậy?'
t = Vieneu(mode='v3nano', threads=4); e = t.engine; src = Path(e._fetch(e.repo, None))

def halve(a, b):
    m = onnx.load(str(a)); g = m.graph; big = []; casts = []
    for i in g.initializer:
        if i.data_type == TensorProto.FLOAT and int(np.prod(i.dims)) >= 256:
            w = numpy_helper.to_array(i); h = w.astype(np.float16)
            assert np.isfinite(h).all(), i.name
            big.append((i, numpy_helper.from_array(h, i.name + '__half'))); casts.append(helper.make_node('Cast', [i.name + '__half'], [i.name], to=TensorProto.FLOAT, name=i.name + '__full'))
    for i, h in big: g.initializer.remove(i); g.initializer.append(h)
    # constants held in nodes
    for n in g.node:
        if n.op_type == 'Constant':
            for a_ in n.attribute:
                if a_.name == 'value' and a_.t.data_type == TensorProto.FLOAT and int(np.prod(a_.t.dims)) >= 256: print('big constant', n.name, list(a_.t.dims))
    nodes = list(g.node); del g.node[:]; g.node.extend(casts + nodes); onnx.save(m, str(b))
half = R / 'half'; half.mkdir(exist_ok=True)
for f in ('text_encoder', 'duration_predictor', 'vector_estimator', 'codec_decoder'):
    halve(src / f'{f}.onnx', half / f'{f}.onnx')
    m = onnx.load(str(src / f'{f}.onnx')); ops = {}
    for n in m.graph.node: ops[n.op_type] = ops.get(n.op_type, 0) + 1
    print(f, (src / f'{f}.onnx').stat().st_size, '->', (half / f'{f}.onnx').stat().st_size, 'opset', m.opset_import[0].version, dict(sorted(ops.items(), key=lambda x: -x[1])[:12]))
    print('   in', [(i.name, i.type, i.shape) for i in ort.InferenceSession(str(half / f'{f}.onnx')).get_inputs()], 'out', [(i.name, i.shape) for i in ort.InferenceSession(str(half / f'{f}.onnx')).get_outputs()])
for f in ('config.json', 'constants.npz'): shutil.copy(src / f, half / f)
h = Vieneu(mode='v3nano', threads=4, onnx_dir=str(half))
a, b = (x.infer(TEXT, voice='Adam', seed=1, apply_watermark=False) for x in (t, h)); n = min(len(a), len(b))
print('HALF vs FULL', len(a), len(b), 'diff', float(np.abs(a[:n] - b[:n]).max()), 'snr dB', float(10 * np.log10((a[:n] ** 2).mean() / ((a[:n] - b[:n]) ** 2).mean())))
# a quantized estimator, to know whether it is worth it
from onnxruntime.quantization import quantize_dynamic, QuantType
q = R / 'int8'; shutil.copytree(half, q, dirs_exist_ok=True)
try:
    quantize_dynamic(str(src / 'vector_estimator.onnx'), str(q / 'vector_estimator.onnx'), op_types_to_quantize=['MatMul', 'Gemm'], weight_type=QuantType.QInt8, per_channel=True)
    quantize_dynamic(str(src / 'text_encoder.onnx'), str(q / 'text_encoder.onnx'), op_types_to_quantize=['MatMul', 'Gemm'], weight_type=QuantType.QInt8, per_channel=True)
    print('int8 text', (q / 'text_encoder.onnx').stat().st_size)
    d8 = R / 'int8dec'; shutil.copytree(q, d8, dirs_exist_ok=True); quantize_dynamic(str(src / 'codec_decoder.onnx'), str(d8 / 'codec_decoder.onnx'), op_types_to_quantize=['MatMul', 'Gemm'], weight_type=QuantType.QInt8, per_channel=True); halve(d8 / 'codec_decoder.onnx', d8 / 'codec_decoder.onnx'); print('int8 decoder', (d8 / 'codec_decoder.onnx').stat().st_size)
    halve(q / 'vector_estimator.onnx', q / 'vector_estimator.onnx'); halve(q / 'text_encoder.onnx', q / 'text_encoder.onnx')
    i8 = Vieneu(mode='v3nano', threads=4, onnx_dir=str(q)); print('int8 size', (q / 'vector_estimator.onnx').stat().st_size)
except Exception as x: print('no int8', x); i8 = None
for label, x in (('full', t), ('half', h), ('int8', i8)):
    if x is None: continue
    for steps, sway in ((16, 0.0), (8, -1.0)):
        x.infer('Xin chào.', voice='Adam'); s = time.time(); w = x.infer(TEXT, voice='Adam', steps=steps, sway=sway, seed=1); d = time.time() - s
        print(f'SPEED {label} {steps} steps: {len(w) / 24000 / d:.2f}x'); sf.write(LISTEN / f'speed-{label}-{steps}.wav', w, 24000)

from faster_whisper import WhisperModel
ear = WhisperModel('large-v3-turbo', compute_type='int8', cpu_threads=4)
norm = lambda s: re.sub(r'[^\w ]', '', re.sub(r'\s+', ' ', unicodedata.normalize('NFC', s).lower())).split()
def wer(w):
    a_, sr_ = sf.read(w, dtype='float32'); from scipy.signal import resample_poly; a_ = resample_poly(a_, 2, 3).astype(np.float32) if sr_ == 24000 else a_
    s, _ = ear.transcribe(a_, language='vi', beam_size=3, condition_on_previous_text=False); hyp = norm(' '.join(x.text for x in s)); ref = norm(TEXT); d = list(range(len(hyp) + 1))
    for i, a in enumerate(ref, 1):
        p, d[0] = d[0], i
        for j, b in enumerate(hyp, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (a != b))
    return round(100 * d[-1] / len(ref), 1)
cos = lambda a, b: float(a @ b / np.linalg.norm(a) / np.linalg.norm(b))
voices, report = {}, []
def say(v, seed=1): return h.infer(TEXT, voice={'speaker_emb': v[0], 'style': v[1]}, seed=seed, apply_watermark=False)
def heard(w, name):
    p = str(LISTEN / f'{name}.wav'); sf.write(p, w, 24000); return wer(p)
for name, vid in PRESETS.items():
    p = t.get_preset_voice(name); voices[vid] = (p['speaker_emb'], p['style'])
e._ensure_clone_sessions()
for vid in CLONES:
    best = None
    for p in sorted(glob.glob(f'/tmp/b/ref/{vid}-*.wav')):
        v = t.encode_reference(p, denoise=False); w = say(v); err = heard(w, 'try'); like = cos(e.speaker_encoder.embed(w, 24000), v[0]); score = like - err / 100
        print('  ', os.path.basename(p), 'like', round(like, 3), 'wer', err, 'secs', round(len(w) / 24000, 1), flush=True)
        if best is None or score > best[0]: best = (score, v, p)
    voices[vid] = best[1]; shutil.copy(best[2], LISTEN / f'{vid}-turbo.wav')
for vid in sorted(voices):
    w = say(voices[vid], 7); r = dict(voice=vid, wer=heard(w, vid), like=round(cos(e.speaker_encoder.embed(w, 24000), np.asarray(voices[vid][0])), 3), secs=round(len(w) / 24000, 1)); report.append(r); print('VOICE', json.dumps(r), flush=True)
d8v = Vieneu(mode='v3nano', threads=4, onnx_dir=str(R / 'int8dec'))
TEXT = 'Ông cụ chống gậy bước ra hiên, nhìn lên bầu trời xám xịt. Chắc là sắp có mưa lớn, cháu vào nhà đi kẻo ướt, rồi pha giúp ông ấm trà nóng.'
for label, x, steps, sway in (('half', h, 16, 0.), ('half', h, 8, -1.), ('int8', i8, 16, 0.), ('int8', i8, 8, -1.), ('int8', i8, 12, -1.), ('int8dec', d8v, 8, -1.)):
    errs, likes, spent, secs = [], [], 0, 0
    for vid in sorted(voices)[::2]:
        s = time.time(); w = x.infer(TEXT, voice={'speaker_emb': voices[vid][0], 'style': voices[vid][1]}, steps=steps, sway=sway, seed=3, apply_watermark=False); spent += time.time() - s; secs += len(w) / 24000
        errs.append(heard(w, f'{vid}-{label}-{steps}')); likes.append(cos(e.speaker_encoder.embed(w, 24000), np.asarray(voices[vid][0])))
    print('CONFIG', label, steps, 'wer', round(float(np.mean(errs)), 2), 'worst', max(errs), 'like', round(float(np.mean(likes)), 3), 'min', round(min(likes), 3), 'speed', round(secs / spent, 2), flush=True)
c = np.load(half / 'constants.npz'); cfg = json.loads((half / 'config.json').read_text())
print('config', {k: v for k, v in cfg.items() if k != 'vocab'}, 'vocab', len(cfg['vocab']), {k: c[k].shape for k in c.files})
ids = sorted(voices); assert len(ids) == 29
blob = np.concatenate([np.concatenate([np.asarray(voices[i][0], '<f4').reshape(-1), np.asarray(voices[i][1], '<f4').reshape(-1)]) for i in ids]); assert blob.size == 29 * (192 + 12800)
null = np.concatenate([c['null_spk'].astype('<f4').reshape(-1), c['null_style'].astype('<f4').reshape(-1)]); assert null.size == 192 + 12800
for f in ('text_encoder', 'duration_predictor', 'vector_estimator', 'codec_decoder'): shutil.copy(half / f'{f}.onnx', OUT)
for f in ('text_encoder', 'vector_estimator'): shutil.copy(q / f'{f}.onnx', OUT / f'{f}_int8.onnx')
shutil.copy(R / 'int8dec' / 'codec_decoder.onnx', OUT / 'codec_decoder_int8.onnx')
(OUT / 'voices.bin').write_bytes(np.concatenate([null, blob]).astype('<f4').tobytes())
(OUT / 'config.json').write_text(json.dumps({**cfg, 'voices': ids}, ensure_ascii=False))
for f in sorted(OUT.iterdir()): print('ASSET', f.name, f.stat().st_size, hashlib.sha256(f.read_bytes()).hexdigest())
json.dump(report, open(R / 'report.json', 'w'), indent=1)
