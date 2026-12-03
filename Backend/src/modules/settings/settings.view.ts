import type {
  FailedSignInScope,
  LeadStage,
} from '../../generated/prisma/enums.js';
import { uploadIdFrom } from '../../common/dto/uploads.js';

/**
 * The shapes the settings row is read in, as pure functions so the rules —
 * above all "what the public branding may show" — are tested without a
 * server.
 */

/** The row as the service reads it (Decimals already turned into numbers). */
export interface SettingsRow {
  accountantName: string | null;
  accountantEmail: string | null;
  accountantCc: string[];
  fetReportSubject: string | null;
  fetReportBody: string | null;
  fetReportPeriod: 'MONTH' | 'QUARTER';
  companyName: string;
  companyTimeZone: string;
  companyEmail: string | null;
  website: string | null;
  phone: string | null;
  address: string | null;
  clientServicesLabel: string | null;
  logoUrl: string | null;
  logoOnDarkUrl: string | null;
  showContactBlock: boolean;
  logoOnDocuments: boolean;
  showBrokerContact: boolean;
  wireBankName: string | null;
  wireBeneficiaryName: string | null;
  wireRoutingNumber: string | null;
  wireAccountNumber: string | null;
  wireSwiftBic: string | null;
  wireInstructions: string | null;
  defaultMarkupPercent: number;
  quoteValidityHours: number;
  defaultFetPercent: number;
  followUpIntervalDays: number;
  defaultLeadStage: LeadStage;
  defaultQuoteTerms: string | null;
  idleLogoutEnabled: boolean;
  idleTimeoutMinutes: number;
  idleWarningMinutes: number;
  showIdleWarning: boolean;
  requireAdminTwoFactor: boolean;
  /** Null on a limit is "Never". */
  failedSignInLimit: number | null;
  failedSignInWindowMinutes: number;
  signInLockoutMinutes: number;
  failedSignInScope: FailedSignInScope;
  codeSendLimit: number | null;
  codeSendWindowMinutes: number;
  codeAttemptLimit: number | null;
  notificationEmailsEnabled: boolean;
  flightAlertsToBrokers: boolean;
  fetDueDays: number;
  fetWarningDays: number;
  fetReminders: boolean;
  followUpReminders: boolean;
  paymentReminders: boolean;
  quoteExpiryReminders: boolean;
  quoteExpiryWarningHours: number;
  paymentReminderDays: number;
  followUpReminderMinutes: number;
  updatedAt: Date;
}

/** Which keys belong to which Settings screen — the API's sections. */
export const SECTIONS = {
  accountant: [
    'accountantName',
    'accountantEmail',
    'accountantCc',
    'fetReportSubject',
    'fetReportBody',
    'fetReportPeriod',
  ],
  company: [
    'companyName',
    'companyTimeZone',
    'companyEmail',
    'website',
    'phone',
    'address',
    'clientServicesLabel',
    'logoUrl',
    'logoOnDarkUrl',
    'showContactBlock',
    'logoOnDocuments',
    'showBrokerContact',
    'wireBankName',
    'wireBeneficiaryName',
    'wireRoutingNumber',
    'wireAccountNumber',
    'wireSwiftBic',
    'wireInstructions',
  ],
  defaults: [
    'defaultMarkupPercent',
    'quoteValidityHours',
    'defaultFetPercent',
    'followUpIntervalDays',
    'defaultLeadStage',
    'defaultQuoteTerms',
  ],
  security: [
    'idleLogoutEnabled',
    'idleTimeoutMinutes',
    'idleWarningMinutes',
    'showIdleWarning',
    'requireAdminTwoFactor',
  ],
  rateLimits: [
    'failedSignInLimit',
    'failedSignInWindowMinutes',
    'signInLockoutMinutes',
    'failedSignInScope',
    'codeSendLimit',
    'codeSendWindowMinutes',
    'codeAttemptLimit',
  ],
  notifications: [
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
  ],
} as const satisfies Record<string, readonly (keyof SettingsRow)[]>;

type Section = keyof typeof SECTIONS;

const pick = <K extends keyof SettingsRow>(
  row: SettingsRow,
  keys: readonly K[],
) =>
  Object.fromEntries(keys.map((key) => [key, row[key]])) as Pick<
    SettingsRow,
    K
  >;

/** `GET /settings`: one object per screen, the shape `PATCH` accepts. */
export function settingsView(row: SettingsRow) {
  return {
    accountant: pick(row, SECTIONS.accountant),
    company: pick(row, SECTIONS.company),
    defaults: pick(row, SECTIONS.defaults),
    security: pick(row, SECTIONS.security),
    rateLimits: pick(row, SECTIONS.rateLimits),
    notifications: pick(row, SECTIONS.notifications),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Staff form defaults only. Margin policy stays behind Quotes · View money. */
export function deskDefaultsView(row: SettingsRow) {
  return {
    quoteValidityHours: row.quoteValidityHours,
    defaultFetPercent: row.defaultFetPercent,
    defaultQuoteTerms: row.defaultQuoteTerms,
    defaultLeadStage: row.defaultLeadStage,
    followUpIntervalDays: row.followUpIntervalDays,
  };
}

/** The public address of the logo, versioned by its upload so a new logo is a new URL. */
export const LOGO_PATH = '/api/settings/branding/logo';

/** The logo for dark backgrounds, served the same way. */
export const LOGO_ON_DARK_PATH = '/api/settings/branding/logo-on-dark';

/**
 * `GET /settings/branding` — read with no session, by the sign-in page and
 * every sidebar, so it carries only what the company shows the world.
 *
 * - **Name and logo always** — the app is branded whatever the toggles say.
 *   The logo is the public route, never the upload URL: an upload needs a
 *   session, and the sign-in page has none.
 * - **Contact details only with `showContactBlock`.** Off means absent, not
 *   empty, so nothing renders a blank "Email:" line.
 * - **The document toggles**, so a letterhead or PDF can follow them without
 *   a second call. They are switches, not data.
 *
 * Nothing else: no defaults, no security policy, no rate limits, no
 * notification settings.
 */
export function brandingView(row: SettingsRow) {
  const logoId = uploadIdFrom(row.logoUrl);
  const onDarkId = uploadIdFrom(row.logoOnDarkUrl);
  return {
    companyName: row.companyName,
    logoUrl: logoId ? `${LOGO_PATH}?v=${logoId}` : null,
    // Null when none is uploaded; the app then draws `logoUrl` there too.
    logoOnDarkUrl: onDarkId ? `${LOGO_ON_DARK_PATH}?v=${onDarkId}` : null,
    contact: row.showContactBlock
      ? {
          email: row.companyEmail,
          website: row.website,
          phone: row.phone,
          address: row.address,
          clientServicesLabel: row.clientServicesLabel,
        }
      : null,
    documents: {
      showContactBlock: row.showContactBlock,
      showLogo: row.logoOnDocuments,
      showBrokerContact: row.showBrokerContact,
    },
  };
}

/**
 * What a save changed, as `{ field: { from, to } }` — the audit entry's
 * metadata. Unchanged fields are left out, so "saved with nothing changed"
 * reads as exactly that.
 */
export function settingsDiff(
  before: SettingsRow,
  changes: Partial<Record<Section, Partial<SettingsRow>>>,
): Record<string, { from: unknown; to: unknown }> {
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const section of Object.keys(changes) as Section[]) {
    for (const [key, to] of Object.entries(changes[section] ?? {})) {
      if (to === undefined) continue;
      const from = before[key as keyof SettingsRow];
      if (from !== to) diff[key] = { from, to };
    }
  }
  return diff;
}
