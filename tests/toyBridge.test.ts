import { describe, expect, it, vi } from 'vitest';
import { ToyBridge, callWithBackoff, isRateLimitError, type ToyApi } from '@/platform/toyBridge';

describe('platform/toyBridge', () => {
  it('saves and loads cloud state in batch and falls back cleanly on local mock', async () => {
    const store: Record<string, string> = {};
    const mockApi: ToyApi = {
      getUserProfile: vi.fn(async () => ({ nickname: 'TestDefender' })),
      getCloudStorage: vi.fn(async (keys) => {
        const out: Record<string, string> = {};
        for (const k of keys) if (store[k] !== undefined) out[k] = store[k];
        return out;
      }),
      setCloudStorage: vi.fn(async (data) => {
        Object.assign(store, data);
      }),
    };

    const bridge = new ToyBridge(mockApi);
    await bridge.initProfiles();
    expect(bridge.user?.nickname).toBe('TestDefender');

    const ok = await bridge.saveCloudState(
      { bestWave: 12, totalSlain: 88, muted: true, pixelMode: false, updatedAt: 123456 },
      true
    );
    expect(ok).toBe(true);
    expect(mockApi.setCloudStorage).toHaveBeenCalledTimes(1);

    const loaded = await bridge.loadCloudState();
    expect(loaded).toEqual({
      bestWave: 12,
      totalSlain: 88,
      muted: true,
      pixelMode: false,
      updatedAt: 123456,
    });
  });

  it('submits best wave idempotently without duplicate requests for same or lower score', async () => {
    const submitScore = vi.fn(async () => ({ ok: true }));
    const bridge = new ToyBridge({ submitScore });

    expect(await bridge.submitBestWave(0)).toBe('skipped');
    expect(await bridge.submitBestWave(5)).toBe('ok');
    expect(await bridge.submitBestWave(5)).toBe('skipped');
    expect(await bridge.submitBestWave(3)).toBe('skipped');
    expect(await bridge.submitBestWave(8)).toBe('ok');
    expect(submitScore).toHaveBeenCalledTimes(2);
  });

  it('retries 307044 rate-limit errors with backoff', async () => {
    let calls = 0;
    const rateErr = { type: 'http_error', code: 307044 };
    expect(isRateLimitError(rateErr)).toBe(true);

    const res = await callWithBackoff(
      async () => {
        calls++;
        if (calls < 2) throw rateErr;
        return 'recovered';
      },
      2,
      5
    );
    expect(res).toBe('recovered');
    expect(calls).toBe(2);
  });
});
