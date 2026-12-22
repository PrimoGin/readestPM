import { beforeEach, expect, it, vi } from 'vitest';

// readestPM: a chapter chosen in the online audiobooks dialog while that book
// is already open in the player.
const h = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('@/services/tts/TTSSessionManager', () => ({
  ttsSessionManager: { getSessionByHash: () => h.session, claim: () => {} },
}));

import { playChapterIfOpen } from '@/services/opds/openOpdsAudiobook';

const controller = {
  kind: 'audiobook',
  terminated: false,
  state: 'paused',
  seekToTime: vi.fn(async () => {}),
  seekToChapter: vi.fn(async () => {}),
  start: vi.fn(async () => {}),
};

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(controller, { terminated: false, state: 'paused' });
  h.session = { controller };
});

it('moves the open book to the chapter and plays it', async () => {
  expect(await playChapterIfOpen('h', 9)).toBe(true);
  expect(controller.seekToChapter).toHaveBeenCalledWith(9);
  expect(controller.start).toHaveBeenCalledTimes(1);
});

it('starts from the beginning without a chapter list, and does not start twice', async () => {
  controller.state = 'playing';
  expect(await playChapterIfOpen('h', 0)).toBe(true);
  expect(controller.seekToTime).toHaveBeenCalledWith(0);
  expect(controller.start).not.toHaveBeenCalled();
});

it('leaves a book that is not open to the player', async () => {
  controller.terminated = true;
  expect(await playChapterIfOpen('h', 9)).toBe(false);
  h.session = null;
  expect(await playChapterIfOpen('h', 9)).toBe(false);
  expect(controller.seekToChapter).not.toHaveBeenCalled();
});
