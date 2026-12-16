// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';

// Enter the BufferedTTSClient <-> constants import cycle where the app does.
import '@/services/environment';
import { BufferedTTSClient } from '@/services/tts/BufferedTTSClient';
import { TTSUtils } from '@/services/tts/TTSUtils';
import type { SpeechProvider } from '@/services/tts/providers/types';

const provider: SpeechProvider = {
  id: 'chosen-test',
  label: 'Chosen',
  init: async () => true,
  getAllVoices: async () => [
    { id: 'zero:maichi', name: 'Mai Chi', lang: 'vi-VN' },
    { id: 'zero:giahuy', name: 'Gia Huy', lang: 'vi-VN' },
    { id: 'zero:emma', name: 'Emma', lang: 'en-US' },
  ],
  pickDefaultVoice: () => 'zero:maichi',
  synthesize: async () => ({ audio: new ArrayBuffer(0), boundaries: [] }),
};

describe('BufferedTTSClient with a voice set on purpose', () => {
  it('reads with it, not with the default voice (a book’s own ZeroTTS voice)', async () => {
    const client = new BufferedTTSClient(provider);
    await client.init();
    expect(await client.getVoiceIdFromLang('vi')).toBe('zero:maichi');
    await client.setVoice('zero:giahuy');
    expect(await client.getVoiceIdFromLang('vi')).toBe('zero:giahuy');
  });

  it('wins over the voice remembered for its language, and leaves other languages alone', async () => {
    TTSUtils.setPreferredVoice('chosen-test', 'vi', 'zero:maichi');
    TTSUtils.setPreferredVoice('chosen-test', 'en', 'zero:emma');
    const client = new BufferedTTSClient(provider);
    await client.init();
    await client.setVoice('zero:giahuy');
    expect(await client.getVoiceIdFromLang('vi-VN')).toBe('zero:giahuy');
    expect(await client.getVoiceIdFromLang('en')).toBe('zero:emma');
  });
});
