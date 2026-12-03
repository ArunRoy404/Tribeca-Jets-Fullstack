import { describe, expect, it } from 'vitest';
import { DEFAULT_TIME_ZONE } from '../../common/dates/time-zone.js';
import { FailedSignInScope, LeadStage } from '../../generated/prisma/enums.js';
import { updateSettingsSchema } from './dto/settings.dto.js';
import {
  brandingView,
  deskDefaultsView,
  settingsDiff,
  settingsView,
  type SettingsRow,
} from './settings.view.js';

const LOGO_ID = '3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b';
const ON_DARK_ID = '7a1c9e3b-2d4f-4a6b-9c8e-0f1a2b3c4d5e';

const row: SettingsRow = {
  accountantName: null,
  accountantEmail: null,
  accountantCc: [],
  fetReportSubject: null,
  fetReportBody: null,
  fetReportPeriod: 'MONTH',
  fetDueDays: 14,
  fetWarningDays: 3,
  fetReminders: true,
  notificationEmailsEnabled: true,
  companyName: 'Tribeca Jets',
  companyTimeZone: DEFAULT_TIME_ZONE,
  companyEmail: 'fly@example.com',
  website: 'www.example.com',
  phone: '+1 212 555 0100',
  address: 'New York, NY',
  clientServicesLabel: 'Client Services',
  logoUrl: `/api/uploads/${LOGO_ID}`,
  logoOnDarkUrl: `/api/uploads/${ON_DARK_ID}`,
  showContactBlock: true,
  logoOnDocuments: true,
  showBrokerContact: false,
  wireBankName: 'JPMorgan Chase Bank, N.A.',
  wireBeneficiaryName: 'Tribeca Jets LLC',
  wireRoutingNumber: '021000021',
  wireAccountNumber: '123456789',
  wireSwiftBic: 'CHASUS33',
  wireInstructions: 'Include invoice number in remittance memo.',
  defaultMarkupPercent: 15,
  quoteValidityHours: 24,
  defaultFetPercent: 7.5,
  followUpIntervalDays: 3,
  defaultLeadStage: LeadStage.NEW,
  defaultQuoteTerms: 'Subject to availability.',
  idleLogoutEnabled: true,
  idleTimeoutMinutes: 10,
  idleWarningMinutes: 1,
  showIdleWarning: true,
  requireAdminTwoFactor: false,
  failedSignInLimit: 5,
  failedSignInWindowMinutes: 15,
  signInLockoutMinutes: 15,
  failedSignInScope: FailedSignInScope.ACCOUNT_AND_IP,
  codeSendLimit: 3,
  codeSendWindowMinutes: 15,
  codeAttemptLimit: 5,
  flightAlertsToBrokers: true,
  followUpReminders: true,
  paymentReminders: true,
  quoteExpiryReminders: true,
  quoteExpiryWarningHours: 4,
  paymentReminderDays: 1,
  followUpReminderMinutes: 0,
  updatedAt: new Date('2026-10-07T12:00:00Z'),
};

describe('desk defaults', () => {
  it('returns exactly the five staff form defaults, without markup or any company/security fields', () => {
    expect(deskDefaultsView(row)).toEqual({
      quoteValidityHours: 24,
      defaultFetPercent: 7.5,
      defaultQuoteTerms: 'Subject to availability.',
      defaultLeadStage: LeadStage.NEW,
      followUpIntervalDays: 3,
    });
    expect(
      deskDefaultsView({ ...row, defaultQuoteTerms: null }).defaultQuoteTerms,
    ).toBeNull();
    expect(deskDefaultsView(row)).not.toHaveProperty('defaultMarkupPercent');
  });
});

describe('public branding', () => {
  it('always carries the name and the public logo address, never the upload URL', () => {
    const branding = brandingView(row);
    expect(branding.companyName).toBe('Tribeca Jets');
    expect(branding.logoUrl).toBe(`/api/settings/branding/logo?v=${LOGO_ID}`);
    expect(JSON.stringify(branding)).not.toContain('/api/uploads/');
  });

  it('has no logo address when none is set', () => {
    expect(brandingView({ ...row, logoUrl: null }).logoUrl).toBeNull();
  });

  it('carries the logo for dark backgrounds by its own public address, or null (10 Nov 2026)', () => {
    expect(brandingView(row).logoOnDarkUrl).toBe(
      `/api/settings/branding/logo-on-dark?v=${ON_DARK_ID}`,
    );
    expect(
      brandingView({ ...row, logoOnDarkUrl: null }).logoOnDarkUrl,
    ).toBeNull();
  });

  it('shows contact details only while the contact block is on', () => {
    expect(brandingView(row).contact?.email).toBe('fly@example.com');
    expect(
      brandingView({ ...row, showContactBlock: false }).contact,
    ).toBeNull();
  });

  /** The public route is read with no session: nothing internal may leak. */
  it('carries nothing but branding', () => {
    const text = JSON.stringify(brandingView(row));
    for (const internal of [
      'companyTimeZone',
      'idleTimeout',
      'requireAdminTwoFactor',
      'whatsapp',
      'Markup',
      'Fet',
      'Reminder',
      'Terms',
      'SignIn',
      'code',
    ]) {
      expect(text).not.toContain(internal);
    }
  });
});

describe('settings view', () => {
  it('groups the row by screen', () => {
    const view = settingsView(row);
    expect(Object.keys(view)).toEqual([
      'accountant',
      'company',
      'defaults',
      'security',
      'rateLimits',
      'notifications',
      'updatedAt',
    ]);
    expect(view.defaults.defaultFetPercent).toBe(7.5);
    expect(view.company.companyTimeZone).toBe(DEFAULT_TIME_ZONE);
    expect(view.security).not.toHaveProperty('companyName');
    expect(view.security).not.toHaveProperty('whatsappAssistantEnabled');
  });
});

describe('the audit diff', () => {
  it('records only what moved', () => {
    expect(
      settingsDiff(row, {
        defaults: { defaultFetPercent: 7.5, quoteValidityHours: 48 },
      }),
    ).toEqual({ quoteValidityHours: { from: 24, to: 48 } });
  });

  it('is empty when a save changed nothing', () => {
    expect(
      settingsDiff(row, { company: { companyName: 'Tribeca Jets' } }),
    ).toEqual({});
  });
});

describe('PATCH /settings validation', () => {
  const ok = (body: unknown) => updateSettingsSchema.safeParse(body).success;

  it('accepts one section on its own', () => {
    expect(ok({ defaults: { quoteValidityHours: 48 } })).toBe(true);
  });

  it('accepts and canonicalises a company time zone', () => {
    const companyTimeZone = new Intl.DateTimeFormat('en-US', {
      timeZone: 'US/Eastern',
    }).resolvedOptions().timeZone;
    expect(
      updateSettingsSchema.parse({
        company: { companyTimeZone: ' US/Eastern ' },
      }),
    ).toEqual({ company: { companyTimeZone } });
  });

  it('refuses an invalid or null replacement for the company time zone', () => {
    expect(ok({ company: { companyTimeZone: 'Mars/Olympus' } })).toBe(false);
    expect(ok({ company: { companyTimeZone: null } })).toBe(false);
  });

  it('refuses a value the screen has no option for', () => {
    expect(ok({ defaults: { quoteValidityHours: 36 } })).toBe(false);
    expect(ok({ security: { idleTimeoutMinutes: 7 } })).toBe(false);
  });

  it('refuses a misspelt key rather than ignoring it', () => {
    expect(ok({ defaults: { quoteValidity: 48 } })).toBe(false);
    expect(ok({ branding: {} })).toBe(false);
  });

  it('refuses the former security section key for the WhatsApp assistant', () => {
    expect(ok({ security: { whatsappAssistantEnabled: true } })).toBe(false);
  });

  it('holds percentages to the column precision', () => {
    expect(ok({ defaults: { defaultFetPercent: 7.5 } })).toBe(true);
    expect(ok({ defaults: { defaultFetPercent: 7.5125 } })).toBe(false);
    expect(ok({ defaults: { defaultMarkupPercent: 101 } })).toBe(false);
  });

  it('turns an emptied text box into a clear, not an empty string', () => {
    const parsed = updateSettingsSchema.parse({
      company: { phone: '', companyEmail: '' },
    });
    expect(parsed.company).toEqual({ phone: null, companyEmail: null });
  });

  it('keeps an absent field absent — saving one screen never resets another', () => {
    const parsed = updateSettingsSchema.parse({
      company: { companyName: 'Tribeca Jets' },
    });
    expect(parsed).toEqual({ company: { companyName: 'Tribeca Jets' } });
  });

  it('only stores a logo as an upload URL', () => {
    expect(ok({ company: { logoUrl: `/api/uploads/${LOGO_ID}` } })).toBe(true);
    expect(
      ok({ company: { logoUrl: 'https://elsewhere.example.com/logo.png' } }),
    ).toBe(false);
  });

  it('wants the idle warning before the timeout', () => {
    expect(
      ok({ security: { idleTimeoutMinutes: 5, idleWarningMinutes: 5 } }),
    ).toBe(false);
  });

  it('switches automatic logout off and on, and only with a true/false', () => {
    expect(ok({ security: { idleLogoutEnabled: false } })).toBe(true);
    expect(ok({ security: { idleLogoutEnabled: true } })).toBe(true);
    expect(ok({ security: { idleLogoutEnabled: 'off' } })).toBe(false);
  });

  it('shows the switch on the security screen, never in the public branding', () => {
    expect(settingsView(row).security).toHaveProperty(
      'idleLogoutEnabled',
      true,
    );
    expect(brandingView(row)).not.toHaveProperty('idleLogoutEnabled');
  });

  it('takes a rate limit as an offered number or null — the screen\'s "Never"', () => {
    expect(
      ok({
        rateLimits: {
          failedSignInLimit: 10,
          codeSendLimit: null,
          codeAttemptLimit: null,
        },
      }),
    ).toBe(true);
    expect(ok({ rateLimits: { failedSignInLimit: 7 } })).toBe(false);
    expect(ok({ rateLimits: { failedSignInLimit: 0 } })).toBe(false);
    // A window or a pause has no "Never" — only a limit does.
    expect(ok({ rateLimits: { signInLockoutMinutes: null } })).toBe(false);
    expect(
      ok({
        rateLimits: {
          signInLockoutMinutes: 1440,
          failedSignInWindowMinutes: 60,
        },
      }),
    ).toBe(true);
  });

  it('counts failures only by the three offered scopes', () => {
    expect(ok({ rateLimits: { failedSignInScope: 'ACCOUNT' } })).toBe(true);
    expect(ok({ rateLimits: { failedSignInScope: 'EVERYONE' } })).toBe(false);
  });

  it('records "Never" in the audit diff as null', () => {
    expect(
      settingsDiff(row, { rateLimits: { failedSignInLimit: null } }),
    ).toEqual({
      failedSignInLimit: { from: 5, to: null },
    });
  });
});

describe('B10 notification settings contract', () => {
  it('returns only the effective channel switch and implemented reminder controls', () => {
    expect(Object.keys(settingsView(row).notifications)).toEqual([
      'fetDueDays',
      'fetWarningDays',
      'fetReminders',
      'notificationEmailsEnabled',
      'flightAlertsToBrokers',
      'followUpReminders',
      'paymentReminders',
      'quoteExpiryReminders',
      'quoteExpiryWarningHours',
      'paymentReminderDays',
      'followUpReminderMinutes',
    ]);
    expect(
      settingsView({ ...row, notificationEmailsEnabled: false }).notifications
        .notificationEmailsEnabled,
    ).toBe(false);
    expect(
      updateSettingsSchema.parse({
        notifications: { notificationEmailsEnabled: false },
      }).notifications,
    ).toEqual({ notificationEmailsEnabled: false });
  });
});

it('round-trips B12b Accountant settings and validates addresses', () => {
  const accountant = {
    accountantName: 'Alex',
    accountantEmail: 'accountant@example.com',
    accountantCc: ['copy@example.com'],
    fetReportSubject: 'FET {report_number}',
    fetReportBody: 'Attached',
    fetReportPeriod: 'QUARTER' as const,
  };
  expect(updateSettingsSchema.parse({ accountant }).accountant).toEqual(
    accountant,
  );
  expect(settingsView({ ...row, ...accountant }).accountant).toEqual(
    accountant,
  );
  expect(
    updateSettingsSchema.safeParse({
      accountant: { accountantEmail: 'invalid' },
    }).success,
  ).toBe(false);
  expect(
    updateSettingsSchema.safeParse({
      accountant: { accountantCc: ['invalid'] },
    }).success,
  ).toBe(false);
});
