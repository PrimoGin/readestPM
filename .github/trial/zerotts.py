"""Speaks one story with ZeroTTS and with the app's two voices, and reports
how fast each is and how much of the text a listener model gets back."""
import json, os, re, subprocess, sys, time
from pathlib import Path

import numpy as np
import soundfile as sf

ZT = Path('/tmp/ZeroTTS')
sys.path.insert(0, str(ZT / 'src'))
from zerotts import ZeroTTS  # noqa: E402
from zerotts.chunking import chunk_text, clean_segment_punctuation, normalize_punctuation  # noqa: E402

OUT = Path('/tmp/out')
OUT.mkdir(exist_ok=True)
STORY = Path(__file__).with_name('story.txt').read_text(encoding='utf-8')
BENCH = ZT / 'cpp/build/zerotts-bench'
GGUF = Path('/tmp/gguf/gguf')
CRATE = Path('/tmp/crate')
rows = []


def save(name, audio, rate, seconds, threads):
    sf.write(f'/tmp/{name}.wav', audio, rate)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'/tmp/{name}.wav',
                    '-ac', '1', '-b:a', '128k', str(OUT / f'{name}.mp3')], check=True)
    length = len(audio) / rate
    rows.append({'name': name, 'threads': threads, 'audio_s': round(length, 1),
                 'spent_s': round(seconds, 1), 'speed': round(length / seconds, 2)})
    print(rows[-1], flush=True)


tts = ZeroTTS.from_pretrained('/tmp/official', intra_op_num_threads=4)
segments = [clean_segment_punctuation(s) for s in chunk_text(normalize_punctuation(STORY))]
print(len(segments), 'segments', [len(s) for s in segments])
ids = []
for i, segment in enumerate(segments):
    path = Path(f'/tmp/ids{i}.txt')
    path.write_text(' '.join(map(str, tts.tokenizer(segment))))
    ids.append(path)
voice_file = lambda v: f'/tmp/official/voices/{v}/voice.bin'

# The GGUF files are someone's conversion: they must behave as the official graphs.
h = tts._prefix_step_init(tts.tokenizer(segments[0])[None].astype(np.int64),
                          np.array([len(tts.tokenizer(segments[0]))], np.int64),
                          tts.load_voice('giahuy').emb)[0][0]
for quant in ['f32', 'q8_0', 'q4_0']:
    out = subprocess.run([BENCH, GGUF / f'zerotts-{quant}.gguf', voice_file('giahuy'), ids[0]],
                         env={**os.environ, 'ZT_DUMP': 'h'}, capture_output=True, text=True, check=True)
    got = np.array(out.stdout.split(), np.float32)
    print(f'hidden, official against {quant}: largest difference {np.abs(got - h).max():.5f},',
          f'correlation {np.corrcoef(got, h)[0, 1]:.6f}', flush=True)


def ggml(quant, voice, threads, keep):
    spent, codec_s, parts, stages = 0.0, 0.0, [], []
    for path in ids:
        out = subprocess.run([BENCH, GGUF / f'zerotts-{quant}.gguf', voice_file(voice), path, '42',
                              str(threads)], capture_output=True, text=True, check=True)
        spent += float(re.search(r'audio in ([\d.]+) s wall', out.stderr)[1])
        stages.append(re.findall(r'([\d.]+) ms/frame', out.stderr))
        codes = np.array(json.loads(out.stdout), np.int32).T[None]
        start = time.perf_counter()
        audio = tts.codec.decode(codes).reshape(-1)
        codec_s += time.perf_counter() - start
        parts += [audio, np.zeros(tts.sample_rate // 4, np.float32)]
    audio = np.concatenate(parts)
    print(f'{quant} {voice}: codec {codec_s:.1f}s of it, ms per frame {stages[0]}')
    name = f'zerotts-{quant}-{voice}' + ('' if keep else f'-{threads}t')
    save(name, audio, tts.sample_rate, spent + codec_s, threads)
    if not keep:
        (OUT / f'{name}.mp3').unlink()


for quant in ['f32', 'q8_0', 'q4_0']:
    ggml(quant, 'giahuy', 2, False)
    ggml(quant, 'giahuy', 4, True)
for voice in ['maichi', 'kimoanh', 'huuduc', 'quangminh']:
    ggml('q8_0', voice, 4, True)

# The official runtime, as a reference for the sound.
start = time.perf_counter()
parts = []
for segment in segments:
    parts += [np.asarray(tts.synthesize(segment, voice='giahuy')).reshape(-1),
              np.zeros(tts.sample_rate // 4, np.float32)]
save('zerotts-official-giahuy', np.concatenate(parts), tts.sample_rate, time.perf_counter() - start, 4)

# The app's voices, by its own engine.
for label, library, folder in [('nano', os.environ['ORT_LIB'], '/tmp/nano'),
                               ('turbo', '/tmp/dotprod/libaudiocpp.so', '/tmp/turbo')]:
    for voice, threads in [('minh_quan_pro', 2), ('minh_quan_pro', 4), ('doan_trang', 4)]:
        wav = f'/tmp/{label}-{voice}-{threads}.wav'
        out = subprocess.run([CRATE / 'target/release/bench', library, folder, voice,
                              Path(__file__).with_name('story.txt'), wav, str(threads)],
                             capture_output=True, text=True)
        print(out.stdout[-400:], out.stderr[-400:] if out.returncode else '')
        if out.returncode:
            continue
        audio, rate = sf.read(wav, dtype='float32')
        spent = float(re.search(r'of speech in ([\d.]+)s, \d+ threads', out.stdout)[1])
        name = f'{label}-{voice}' + (f'-{threads}t' if threads == 2 else '')
        save(name, audio, rate, spent, threads)
        if threads == 2:
            (OUT / f'{name}.mp3').unlink()

# What is heard, compared without numbers, which are written in either way.
from faster_whisper import WhisperModel  # noqa: E402

model = WhisperModel('large-v3-turbo', compute_type='int8', cpu_threads=4)
words = lambda t: re.findall(r'\w+', t.lower())


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


wanted = words(STORY)
for row in rows:
    file = OUT / f"{row['name']}.mp3"
    if not file.exists():
        continue
    # Read here: the listener's own file reader depends on the version of PyAV.
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(file), '-f', 'f32le', '-ac', '1',
                          '-ar', '16000', '-'], capture_output=True, check=True).stdout
    audio = np.frombuffer(raw, np.float32)
    heard = ' '.join(s.text.strip() for s in model.transcribe(audio, language='vi')[0])
    row['wrong_words'] = f'{distance(wanted, words(heard))}/{len(wanted)}'
    print(row['name'], row['wrong_words'], '=>', heard, flush=True)
(OUT / 'results.json').write_text(json.dumps(rows, ensure_ascii=False, indent=1))
print(json.dumps(rows, ensure_ascii=False, indent=1))
