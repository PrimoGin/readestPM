// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from 'vitest';

const native = vi.hoisted(() => ({
  status: { supported: true, installed: true },
  spoken: [] as string[],
  // Held sentences finish one by one, as the phone makes them.
  finish: [] as (() => void)[],
  hold: false,
}));
vi.mock('@/services/tts/vieneu', () => ({
  vieneuEngineId: (model: string) => `vieneu-${model}`,
  getVieneuStatus: async () => native.status,
  unloadVieneu: async () => {},
  synthesizeVieneu: async (model: string, text: string, voice: string, format: string) => {
    native.spoken.push(`${model === 'nano' ? 'nano ' : ''}${voice}/${format}: ${text}`);
    if (native.hold) await new Promise<void>((resolve) => native.finish.push(resolve));
    if (text === 'lỗi') throw new Error('engine');
    return new Uint8Array(text === '…' ? [] : [1, 2, 3]);
  },
}));

import { SpeechSynthesisPermanentError } from '@/services/tts/providers/types';
import { VIENEU_VOICES, VieneuSpeechProvider } from '@/services/tts/providers/vieneu';

const request = (text: string, voice = 'xuan_vinh') => ({ lang: 'vi', text, voice, pitch: 1 });
const live = () => new AbortController().signal;

describe('VieneuSpeechProvider', () => {
  let provider: VieneuSpeechProvider;
  beforeEach(() => {
    provider = new VieneuSpeechProvider('turbo');
    native.status = { supported: true, installed: true };
    native.spoken = [];
    native.finish = [];
    native.hold = false;
  });

  test('has voices only once the model is on the phone', async () => {
    expect(await provider.getAllVoices()).toHaveLength(25);
    expect(await new VieneuSpeechProvider('nano').getAllVoices()).toHaveLength(29);
    const ids = [...VIENEU_VOICES.turbo, ...VIENEU_VOICES.nano].map((v) => v.id);
    expect(new Set(ids).size).toBe(25 + 29);
    native.status = { supported: true, installed: false };
    expect(await provider.init()).toBe(false);
    expect(await provider.getAllVoices()).toEqual([]);
  });

  test('the light model gets its voices by their own names', async () => {
    const nano = new VieneuSpeechProvider('nano');
    await nano.synthesize(request('Chào', 'nano:xuan_vinh'), live());
    expect(native.spoken).toEqual(['nano xuan_vinh/wav: Chào']);
  });

  test('gives every caller its own copy of a sentence made once', async () => {
    const [a, b] = await Promise.all([
      provider.synthesize(request('Xin chào'), live()),
      provider.synthesize(request('Xin chào'), live()),
    ]);
    const c = await provider.synthesize(request('Xin chào'), live());
    expect(native.spoken).toEqual(['xuan_vinh/wav: Xin chào']);
    expect(a.audio).not.toBe(b.audio);
    expect(new Uint8Array(c.audio)).toEqual(new Uint8Array([1, 2, 3]));
    expect(c.boundaries).toEqual([]);
  });

  test('skips waiting sentences that nobody wants any more', async () => {
    native.hold = true;
    const stale = new AbortController();
    const first = provider.synthesize(request('một'), live());
    const dropped = provider.synthesize(request('hai'), stale.signal);
    const shared = provider.synthesize(request('ba'), stale.signal);
    const wanted = provider.synthesize(request('ba'), live());
    dropped.catch(() => {});
    stale.abort();
    await vi.waitFor(() => expect(native.finish).toHaveLength(1));
    native.finish[0]!();
    await first;
    await expect(dropped).rejects.toThrow('Aborted');
    await vi.waitFor(() => expect(native.finish).toHaveLength(2));
    native.finish[1]!();
    await Promise.all([shared, wanted]);
    expect(native.spoken).toEqual(['xuan_vinh/wav: một', 'xuan_vinh/wav: ba']);
    // The dropped sentence can still be asked for later.
    native.hold = false;
    await provider.synthesize(request('hai'), live());
    expect(native.spoken).toHaveLength(3);
  });

  test('a silent text is skipped for good, a failure is tried again', async () => {
    await expect(provider.synthesize(request('…'), live())).rejects.toBeInstanceOf(
      SpeechSynthesisPermanentError,
    );
    await expect(provider.synthesize(request('lỗi'), live())).rejects.toThrow('engine');
    await expect(provider.synthesize(request('lỗi'), live())).rejects.toThrow('engine');
    expect(native.spoken).toHaveLength(3);
  });

  test('makes the coming sentences ahead and hands them over when they are read', async () => {
    const delivered: string[] = [];
    provider.prefetch([request('một'), request('hai')], 'listen', live(), {
      onDelivered: (req) => delivered.push(req.text),
    });
    await vi.waitFor(() => expect(delivered).toEqual(['một', 'hai']));
    await provider.synthesize(request('hai'), live());
    expect(native.spoken).toEqual(['xuan_vinh/wav: một', 'xuan_vinh/wav: hai']);
  });

  test('the paragraph being read goes before paragraphs further on', async () => {
    native.hold = true;
    const first = provider.synthesize(request('một'), live());
    provider.prefetch([request('đoạn sau')], 'listen', live(), { background: true });
    const now = provider.synthesize(request('hai'), live());
    await vi.waitFor(() => expect(native.finish).toHaveLength(1));
    native.finish[0]!();
    await first;
    await vi.waitFor(() => expect(native.finish).toHaveLength(2));
    native.finish[1]!();
    await now;
    await vi.waitFor(() => expect(native.finish).toHaveLength(3));
    native.finish[2]!();
    expect(native.spoken).toEqual([
      'xuan_vinh/wav: một',
      'xuan_vinh/wav: hai',
      'xuan_vinh/wav: đoạn sau',
    ]);
  });
});
