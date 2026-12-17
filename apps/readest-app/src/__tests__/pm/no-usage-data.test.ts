import { afterEach, describe, expect, it, vi } from 'vitest';

const init = vi.fn();
vi.mock('posthog-js', () => ({ default: { init, register_for_session: vi.fn() } }));

describe('usage data', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('never starts PostHog, even in a release build', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { initPostHog, PM_SENDS_NO_USAGE } = await import('@/context/PHContext');
    initPostHog();
    expect(PM_SENDS_NO_USAGE).toBe(true);
    expect(init).not.toHaveBeenCalled();
  });
});
