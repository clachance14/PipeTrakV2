import { describe, it, expect, vi } from 'vitest';
import { createSpoolScheduler } from './spool-scheduler.ts';

const SPOOL_RESULT = { data: ['SPOOL1'], inputTokens: 10, outputTokens: 5 };

function bomItem(description: string | null) {
  return { description };
}

describe('createSpoolScheduler', () => {
  it('starts extraction immediately when the title block reports spools', () => {
    const extract = vi.fn().mockResolvedValue(SPOOL_RESULT);
    const scheduler = createSpoolScheduler(extract);

    scheduler.startEarly({ has_spools: true });

    expect(extract).toHaveBeenCalledTimes(1);
  });

  it('does not start early when has_spools is false or the title block is missing', () => {
    const extract = vi.fn().mockResolvedValue(SPOOL_RESULT);
    const scheduler = createSpoolScheduler(extract);

    scheduler.startEarly({ has_spools: false });
    scheduler.startEarly(null);

    expect(extract).not.toHaveBeenCalled();
  });

  it('resolves an early-started extraction at finish without re-running it', async () => {
    const extract = vi.fn().mockResolvedValue(SPOOL_RESULT);
    const scheduler = createSpoolScheduler(extract);

    scheduler.startEarly({ has_spools: true });
    const outcome = await scheduler.finish([bomItem('SPOOL 3 ASSEMBLY')]);

    expect(extract).toHaveBeenCalledTimes(1);
    expect(outcome).toEqual({ status: 'fulfilled', value: SPOOL_RESULT });
  });

  it('starts extraction at finish when only BOM descriptions mention a spool', async () => {
    const extract = vi.fn().mockResolvedValue(SPOOL_RESULT);
    const scheduler = createSpoolScheduler(extract);

    scheduler.startEarly({ has_spools: false });
    const outcome = await scheduler.finish([bomItem('PIPE'), bomItem('FIELD SPOOL-3')]);

    expect(extract).toHaveBeenCalledTimes(1);
    expect(outcome).toEqual({ status: 'fulfilled', value: SPOOL_RESULT });
  });

  it('returns null at finish when neither trigger fires', async () => {
    const extract = vi.fn().mockResolvedValue(SPOOL_RESULT);
    const scheduler = createSpoolScheduler(extract);

    scheduler.startEarly({ has_spools: false });
    const outcome = await scheduler.finish([bomItem('PIPE'), bomItem(null)]);

    expect(extract).not.toHaveBeenCalled();
    expect(outcome).toBeNull();
  });

  it('requires a whole-word spool mention in BOM descriptions', async () => {
    const extract = vi.fn().mockResolvedValue(SPOOL_RESULT);
    const scheduler = createSpoolScheduler(extract);

    const outcome = await scheduler.finish([bomItem('SPOOLING EQUIPMENT')]);

    expect(extract).not.toHaveBeenCalled();
    expect(outcome).toBeNull();
  });

  it('captures an early extraction failure instead of rejecting unhandled', async () => {
    const failure = new Error('Gemini API error: HTTP 429');
    const extract = vi.fn().mockRejectedValue(failure);
    const scheduler = createSpoolScheduler(extract);

    scheduler.startEarly({ has_spools: true });
    // Let the rejection settle before anyone awaits it — must not throw.
    await new Promise((r) => setTimeout(r, 0));

    const outcome = await scheduler.finish([]);
    expect(outcome).toEqual({ status: 'rejected', reason: failure });
  });
});
