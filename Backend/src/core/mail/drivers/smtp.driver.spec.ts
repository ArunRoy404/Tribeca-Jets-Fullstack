import { describe, it, expect, vi } from 'vitest';
import nodemailer from 'nodemailer';
import { SmtpMailDriver } from './smtp.driver.js';
vi.mock('nodemailer', () => ({ default: { createTransport: vi.fn() } }));
describe('SMTP primary recipient acceptance', () => {
  it.each([true, false])(
    'only marks accepted when primary accepted: %s',
    async (accepted) => {
      const sendMail = vi.fn(async () => ({
        accepted: accepted ? ['accountant@example.com'] : ['copy@example.com'],
        rejected: accepted ? [] : ['accountant@example.com'],
      }));
      vi.mocked(nodemailer.createTransport).mockReturnValue({
        sendMail,
      } as never);
      const driver = new SmtpMailDriver({
        mail: {
          from: 'desk@example.com',
          smtp: {
            host: 'smtp.example.com',
            port: 587,
            user: 'desk',
            password: 'test',
          },
        },
      } as never);
      const result = driver.send({
        to: 'accountant@example.com',
        cc: ['copy@example.com'],
        subject: 'Report',
        text: 'Attached',
      });
      if (accepted) await expect(result).resolves.toBeUndefined();
      else await expect(result).rejects.toMatchObject({ responseCode: 550 });
      expect(sendMail.mock.calls[0]).toEqual([
        expect.objectContaining({ cc: ['copy@example.com'] }),
      ]);
    },
  );
});
