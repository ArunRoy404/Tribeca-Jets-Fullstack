import { describe, expect, it, vi } from 'vitest';
import { UnrecoverableError } from 'bullmq';
import { MailOutcomes } from './mail.outcomes.js';
import { MailProcessor } from './mail.processor.js';

/**
 * Feedback B6: the worker reports a final failure through a hook, so core
 * mail never imports a business module, and a failing handler can never stop
 * the email's own FAILED status being written.
 */

function processor(outcomes = new MailOutcomes()) {
  const update = vi.fn().mockResolvedValue({ id: 'email', subject: 's', toEmail: 't', toName: 'n', createdById: null, template: null });
  const audit = { record: vi.fn() };
  const worker = new MailProcessor({ name: 'smtp', send: vi.fn() } as never, { emailMessage: { update } } as never, audit as never, outcomes);
  return { worker, update, outcomes };
}

const job = (attemptsMade: number) =>
  ({ attemptsMade, opts: { attempts: 5 }, data: { emailMessageId: 'email', message: { to: 'a@example.com', subject: 's' } } }) as never;

describe('mail outcomes', () => {
  it('calls the handlers only on the final attempt, after the row is FAILED', async () => {
    const outcomes = new MailOutcomes();
    const onFailed = vi.fn();
    outcomes.register({ onFailed });
    const { worker, update } = processor(outcomes);

    await worker.onFailed(job(2), new Error('timeout'));
    expect(update).not.toHaveBeenCalled();
    expect(onFailed).not.toHaveBeenCalled();

    await worker.onFailed(job(5), new Error('timeout'));
    expect(update.mock.calls[0][0].data).toEqual({ status: 'FAILED', error: 'timeout' });
    expect(onFailed).toHaveBeenCalledWith('email');
    expect(update.mock.invocationCallOrder[0]).toBeLessThan(onFailed.mock.invocationCallOrder[0]);
  });

  it('a permanent refusal is final on the first attempt', async () => {
    const outcomes = new MailOutcomes();
    const onFailed = vi.fn();
    outcomes.register({ onFailed });
    const { worker } = processor(outcomes);
    await worker.onFailed(job(1), new UnrecoverableError('550 mailbox unavailable'));
    expect(onFailed).toHaveBeenCalledWith('email');
  });

  it('a throwing handler is logged, never rethrown, and the others still run', async () => {
    const outcomes = new MailOutcomes();
    const second = vi.fn();
    outcomes.register({ onFailed: vi.fn().mockRejectedValue(new Error('boom')) });
    outcomes.register({ onFailed: second });
    await expect(outcomes.failed('email')).resolves.toBeUndefined();
    expect(second).toHaveBeenCalledWith('email');
  });

  it('unregistering removes the handler', async () => {
    const outcomes = new MailOutcomes();
    const onFailed = vi.fn();
    const unregister = outcomes.register({ onFailed });
    unregister();
    await outcomes.failed('email');
    expect(onFailed).not.toHaveBeenCalled();
  });
});
