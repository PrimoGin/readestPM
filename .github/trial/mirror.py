"""Collects the voices' files under the names they get in this repository's
`voices-v1` release, with their sizes and checksums."""
import hashlib, json, shutil, sys
from pathlib import Path

from huggingface_hub import hf_hub_download

sys.path.insert(0, '/tmp/ZeroTTS/src')
from zerotts.tokenizer import BPEProcessor  # noqa: E402

out, notes = Path('/tmp/release'), Path('/tmp/out')
out.mkdir(), notes.mkdir()
TURBO = ('pnnbao-ump/VieNeu-TTS-v3-Turbo', 'b5daee790bf7f94da74232259b4d8388dd2b80a7')
ZERO = ('zeroweight-ai/ZeroTTS', None)
GGUF = ('thuongvv/ZeroTTS-GGUF', None)


def take(source, file, name):
    path = hf_hub_download(source[0], file, revision=source[1])
    shutil.copy(path, out / name)
    return out / name


voices = sys.argv[1].split()
for voice in voices:
    for file in ['ref_codes.txt', 'speaker.emb.txt']:
        take(TURBO, f'gguf/voices/{voice}/{file}', f'turbo-{voice}-{file}')
take(TURBO, 'gguf/vieneu-v3-turbo-q8_0.gguf', 'vieneu-v3-turbo-q8_0.gguf')
shutil.copy('/tmp/sea_g2p.bin', out / 'sea_g2p.bin')

take(GGUF, 'gguf/zerotts-q8_0.gguf', 'zerotts-q8_0.gguf')
for file in ['moss_audio_tokenizer_decode_full.onnx', 'moss_audio_tokenizer_decode_shared.data']:
    take(ZERO, f'onnx/codec/{file}', file)
tokenizer = take(ZERO, 'tokenizer.json', 'zerotts-tokenizer.json')
names = ['maichi', 'baotrang', 'kimoanh', 'hamy', 'giahuy', 'huuduc', 'quangminh', 'tiendat']
with open(out / 'zerotts-voices.bin', 'wb') as f:
    for name in names:
        data = Path(hf_hub_download(ZERO[0], f'voices/{name}/voice.bin')).read_bytes()
        assert len(data) == 10 * 768 * 4, (name, len(data))
        f.write(data)
        shutil.copy(hf_hub_download(ZERO[0], f'voices/{name}/meta.json'), notes / f'{name}.json')

licences = [('ZeroTTS, MIT, https://github.com/zeroweight-ai/ZeroTTS', '/tmp/ZeroTTS/LICENSE'),
            ('MOSS-Audio-Tokenizer-Nano, Apache-2.0, https://github.com/OpenMOSS/MOSS-Audio-Tokenizer',
             '/tmp/ZeroTTS/LICENSES/MOSS-Audio-Tokenizer-Apache-2.0.txt')]
(out / 'LICENSES.txt').write_text(
    'VieNeu-TTS v3 Turbo and its voices, and sea-g2p: Apache-2.0, by Pham Nguyen Ngoc Bao,\n'
    'https://github.com/pnnbao97/VieNeu-TTS and https://github.com/pnnbao97/sea-g2p.\n'
    'Files are unchanged, only renamed. The licence text is the Apache-2.0 one below.\n\n'
    + '\n\n'.join(f'{title}\n{"-" * 60}\n{Path(file).read_text()}' for title, file in licences))

table = {f.name: [f.stat().st_size, hashlib.sha256(f.read_bytes()).hexdigest()] for f in sorted(out.iterdir())}
(notes / 'files.json').write_text(json.dumps(table, indent=1))
shutil.copy(tokenizer, notes / 'tokenizer.json')
bpe = BPEProcessor(tokenizer)
story = Path('.github/trial/story.txt').read_text(encoding='utf-8').splitlines()
extra = ['Xin chào!', 'iPhone 15 Pro giá 31.990.000đ, giảm 20%.', 'Ngày 31/12/2026, lúc 22h30.', '  hai   khoảng trắng ',
         'Người ta nói: "Đi đi!" – rồi im lặng…', 'Tiếng Việt có dấu gõ tổ hợp: tiếng Việt',
         'Wi-Fi, YouTube và Đặng Thị Ngọc Huyền', '漢字 và emoji 😀', 'a', 'ẲẴẶ ỹ Ỵ']
(notes / 'tokens.json').write_text(json.dumps(
    [[t, [int(i) for i in bpe(t)]] for t in story + extra], ensure_ascii=False, indent=0))
for name, (size, sha) in table.items():
    print(size, sha, name)
