import { describe, expect, it, vi } from 'vitest';
import { MailService } from './mail.service.js';
import type { MailJob } from './mail.queue.js';

export const sampleSettings = {
  companyName: 'Sample Charter Co.',
  logoUrl: '/api/uploads/3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b',
  logoOnDarkUrl: '/api/uploads/7a1c9e3b-2d4f-4a6b-9c8e-0f1a2b3c4d5e',
  showContactBlock: true,
  companyEmail: 'desk@example.com',
  website: 'https://example.com',
  phone: '+1 212 555 0100',
  address: '1 Sample Street',
};

describe('all outbound mail uses the shared design', () => {
  it('queues seven account designs and a composed message with text and PNG branding', async () => {
    const add = vi.fn();
    const mail = new MailService(
      { name: 'log' } as never,
      { add } as never,
      { webAppUrl: 'https://app.example.com' } as never,
      { read: async () => sampleSettings, logoSize: async () => ({ width: 400, height: 400 }) } as never,
    );
    await mail.sendTwoFactorCode(
      'jordan@example.com',
      '<Jordan>',
      '123456',
      10,
    );
    await mail.sendInvitation(
      'jordan@example.com',
      'Jordan',
      'Sam',
      'Change-This-Example1!',
    );
    await mail.sendPasswordResetCode(
      'jordan@example.com',
      'Jordan',
      '123456',
      10,
    );
    await mail.sendPasswordChangedNotice('jordan@example.com', 'Jordan');
    await mail.sendTripAssignment(
      'jordan@example.com',
      'Jordan',
      42,
      '<Alex>',
      'Nov 29, 2026',
      'trip',
    );
    await mail.sendTripApprovalNotification(
      'jordan@example.com',
      'Jordan',
      '<Sam>',
      42,
      'Alex',
      'trip',
    );
    await mail.sendTripApprovalDecisionNotice(
      'jordan@example.com',
      'Jordan',
      42,
      false,
      '<Reason>',
      'trip',
    );
    await mail.enqueue(
      {
        to: 'jordan@example.com',
        subject: 'Your itinerary',
        text: 'Dear <Alex>,\n\nYour flight departs at 14:30.',
        html: '<p>Unwrapped</p>',
      },
      'message',
    );
    expect(add).toHaveBeenCalledTimes(8);
    for (const [, job] of add.mock.calls as [string, MailJob][]) {
      expect(job.message.html).toContain('<!doctype html>');
      expect(job.message.html).toContain('<!--[if mso]>');
      expect(job.message.html).toContain(
        'logo-on-dark?v=7a1c9e3b-2d4f-4a6b-9c8e-0f1a2b3c4d5e&amp;format=png',
      );
      expect(job.message.text.trim().length).toBeGreaterThan(30);
      expect(job.message.text).toContain('desk@example.com');
      expect(job.message.html).not.toContain('Tribeca');
      expect(job.message.html).not.toContain('<strong>');
    }
    expect(add.mock.calls[4][1].message.text).toContain(
      'Trip: TJ-42\nClient: <Alex>\nDeparture Date: Nov 29, 2026',
    );
    expect(add.mock.calls[4][1].message.html).toContain('&lt;Alex&gt;');
    expect(add.mock.calls[5][1].message.text).toContain('Broker: <Sam>');
    expect(add.mock.calls[6][1].message.text).toContain('Reason: <Reason>');
    expect(add.mock.calls[7][1].message.html).toContain('Dear &lt;Alex&gt;');
  });
});

describe('the notification email (Feedback B7)', () => {
  it('uses the shared design, makes the link absolute and repeats the facts in the text part', async () => {
    const add = vi.fn();
    const mail = new MailService(
      { name: 'log' } as never,
      { add } as never,
      { webAppUrl: 'https://app.example.com' } as never,
      { read: async () => sampleSettings, logoSize: async () => null } as never,
    );
    await mail.sendNotification('ana@example.com', 'Ana', {
      eyebrow: 'Trip booked',
      title: 'TJ-42 booked for <Alex>',
      body: 'Booked by Sam Avery.',
      link: '/dashboard/trips/t',
      details: [{ label: 'Trip', value: 'TJ-42' }],
    });
    const job = add.mock.calls[0][1] as MailJob;
    expect(job.message.subject).toBe('TJ-42 booked for <Alex>');
    expect(job.message.html).toContain('<!doctype html>');
    expect(job.message.html).toContain('TJ-42 booked for &lt;Alex&gt;');
    expect(job.message.html).toContain('https://app.example.com/dashboard/trips/t');
    expect(job.message.text).toContain('Booked by Sam Avery.');
    expect(job.message.text).toContain('Trip: TJ-42');
    expect(job.message.text).toContain('Open in Command Center: https://app.example.com/dashboard/trips/t');
  });
});
