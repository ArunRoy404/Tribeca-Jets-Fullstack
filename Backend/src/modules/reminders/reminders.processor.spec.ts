import { describe, expect, it, vi } from 'vitest';
import {
  RemindersProcessor,
  REMINDERS_SCHEDULER,
} from './reminders.processor.js';

describe('one reminder scheduler', () => {
  it('upserts one fixed schedule and limits the whole queue to one run', async () => {
    const queue = {
      setGlobalConcurrency: vi.fn(),
      upsertJobScheduler: vi.fn(),
    };
    const reminders = { run: vi.fn() };
    const first = new RemindersProcessor(queue as never, reminders as never);
    const second = new RemindersProcessor(queue as never, reminders as never);
    await first.onModuleInit();
    await second.onModuleInit();
    expect(queue.setGlobalConcurrency).toHaveBeenCalledWith(1);
    expect(queue.upsertJobScheduler).toHaveBeenCalledTimes(2);
    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      REMINDERS_SCHEDULER,
      { every: 300_000 },
      expect.objectContaining({ name: 'run' }),
    );
    await first.process();
    expect(reminders.run).toHaveBeenCalledWith(expect.any(Date));
    reminders.run.mockRejectedValue(new Error('private'));
    await expect(first.process()).resolves.toBeUndefined();
  });
});
