/**
 * The Settings sections, in the order the left-hand nav lists them.
 *
 * Six, not the eight the Figma file draws. "Overview" repeated the nav and
 * the other tabs' toggles, and "Backup & Retention" configured things the
 * server already does outside the app — its one true fact is shown as a
 * read-only line under Data Import & Export. What was dropped, and why, is
 * logged in docs/MODULE_FEATURE_STATUS.md (Settings).
 */
/**
 * The Settings screens, in nav order.
 *
 * **Integrations is hidden** (owner's decision, 7 Oct 2026): it was three
 * static links and stored nothing. `IntegrationsSection` and `QUICK_LINKS`
 * stay so it can come back as one entry here — MODULE_FEATURE_STATUS.md, #26.
 */
export const SETTINGS_SECTIONS = [
  {
    id: "company",
    label: "Company & Branding",
    description: "Company profile, logo and document identity",
    title: "Company & Branding",
    subtitle:
      "Control company identity, contact information and how the company appears in the app and in client-facing documents.",
  },
  {
    id: "defaults",
    label: "CRM & Quote Defaults",
    description: "Pricing, FET and workflow defaults",
    title: "CRM & Quote Defaults",
    subtitle:
      "Set pricing, tax, quote, trip and client workflow defaults used by brokers.",
  },
  {
    id: "accountant",
    label: "Accountant",
    title: "Accountant",
    description: "FET report recipient and defaults",
    subtitle:
      "Prepare reports for your accountant. Emails are sent only when you click Send.",
  },
  {
    id: "security",
    label: "Security & Session",
    description: "2FA, inactivity logout and sessions",
    title: "Security & Session",
    subtitle:
      "Configure account protection, inactivity logout and signed-in sessions.",
  },
  {
    // Owner's decision, 15 Oct 2026: only failed sign-ins and emailed codes
    // are limited, and the company chooses how much. The id is the API's
    // section key (`GET /settings` → `rateLimits`).
    id: "rateLimits",
    label: "Rate Limiting",
    description: "Failed sign-ins, pauses and codes",
    title: "Rate Limiting",
    subtitle:
      "Choose how many failed sign-ins and verification codes are allowed before a pause, and how long it lasts. A correct sign-in is never limited.",
  },
  {
    id: "notifications",
    label: "Notifications & Automation",
    description: "Alerts, reminders and automation",
    title: "Notifications & Automation",
    subtitle:
      "Control alerts, reminders, automated messages and who receives them.",
  },
  {
    id: "whatsapp",
    label: "WhatsApp & AI",
    description: "Assistant credentials and linked phone",
    title: "WhatsApp & AI",
    subtitle:
      "Configure the WhatsApp assistant and verify the phone it answers.",
    superAdminOnly: true,
  },
  {
    id: "data",
    label: "Data Import & Export",
    description: "CRM migration, exports and backups",
    title: "Data Import & Export",
    subtitle:
      "Import legacy CRM data safely and create annual or historical exports without losing record history.",
  },
];

export const SETTINGS_SECTION_IDS = SETTINGS_SECTIONS.map(
  (section) => section.id,
);
export const DEFAULT_SETTINGS_SECTION = SETTINGS_SECTION_IDS[0];

export const sectionById = (id) =>
  SETTINGS_SECTIONS.find((section) => section.id === id) ??
  SETTINGS_SECTIONS[0];

/** Markup presets offered beside the default markup field, in percent. */
export const MARKUP_PRESETS = [10, 15, 20, 25];

export const QUOTE_VALIDITY_OPTIONS = [
  { value: "12", label: "12 hours" },
  { value: "24", label: "24 hours" },
  { value: "48", label: "48 hours" },
  { value: "72", label: "72 hours" },
  { value: "168", label: "7 days" },
];

export const FOLLOW_UP_INTERVAL_OPTIONS = [
  { value: "1", label: "1 day" },
  { value: "2", label: "2 days" },
  { value: "3", label: "3 days" },
  { value: "5", label: "5 days" },
  { value: "7", label: "7 days" },
];

export const IDLE_TIMEOUT_OPTIONS = [
  { value: "5", label: "5 minutes" },
  { value: "10", label: "10 minutes" },
  { value: "15", label: "15 minutes" },
  { value: "30", label: "30 minutes" },
  { value: "60", label: "60 minutes" },
];

export const IDLE_WARNING_OPTIONS = [
  { value: "1", label: "1 minute" },
  { value: "2", label: "2 minutes" },
  { value: "5", label: "5 minutes" },
];

/**
 * Rate Limiting. A limit's "Never" is `NEVER` in the form and `null` on the
 * wire (the `limit` field kind below); every other value is a number, as the
 * API's option lists in `settings.options.ts` — change both together.
 */
export const NEVER = "NEVER";

export const FAILED_SIGN_IN_LIMIT_OPTIONS = [
  { value: "3", label: "3 failed attempts" },
  { value: "5", label: "5 failed attempts" },
  { value: "10", label: "10 failed attempts" },
  { value: "20", label: "20 failed attempts" },
  { value: NEVER, label: "Never — no limit" },
];

export const FAILED_SIGN_IN_WINDOW_OPTIONS = [
  { value: "5", label: "Within 5 minutes" },
  { value: "15", label: "Within 15 minutes" },
  { value: "30", label: "Within 30 minutes" },
  { value: "60", label: "Within 1 hour" },
];

export const SIGN_IN_LOCKOUT_OPTIONS = [
  { value: "1", label: "1 minute" },
  { value: "5", label: "5 minutes" },
  { value: "15", label: "15 minutes" },
  { value: "30", label: "30 minutes" },
  { value: "60", label: "1 hour" },
  { value: "1440", label: "24 hours" },
];

/** Whose failures add up to one pause — `FailedSignInScope` on the API. */
export const FAILED_SIGN_IN_SCOPE_OPTIONS = [
  { value: "ACCOUNT_AND_IP", label: "The same account on the same network" },
  { value: "ACCOUNT", label: "The same account, from anywhere" },
  { value: "IP", label: "Everyone on the same network" },
];

/** What each scope means, shown under the choice. */
export const FAILED_SIGN_IN_SCOPE_HINTS = {
  ACCOUNT_AND_IP:
    "Recommended. A colleague's typing mistakes never pause anyone else, even in the same office.",
  ACCOUNT:
    "Also stops guessing spread over many networks — but anyone who knows an email address can pause that person.",
  IP: "Everyone in one office shares one count, whichever account they type.",
};

export const CODE_SEND_LIMIT_OPTIONS = [
  { value: "3", label: "3 codes" },
  { value: "5", label: "5 codes" },
  { value: "10", label: "10 codes" },
  { value: NEVER, label: "Never — no limit" },
];

export const CODE_SEND_WINDOW_OPTIONS = [
  { value: "15", label: "Per 15 minutes" },
  { value: "30", label: "Per 30 minutes" },
  { value: "60", label: "Per hour" },
];

export const CODE_ATTEMPT_LIMIT_OPTIONS = [
  { value: "3", label: "3 wrong guesses" },
  { value: "5", label: "5 wrong guesses" },
  { value: "10", label: "10 wrong guesses" },
  { value: NEVER, label: "Never — no limit" },
];

export const QUOTE_EXPIRY_WARNING_OPTIONS = [
  { value: "1", label: "1 hour before" },
  { value: "2", label: "2 hours before" },
  { value: "4", label: "4 hours before" },
  { value: "12", label: "12 hours before" },
  { value: "24", label: "24 hours before" },
];

export const PAYMENT_REMINDER_OPTIONS = [
  { value: "0", label: "Only on the due date" },
  { value: "1", label: "1 day before" },
  { value: "3", label: "3 days before" },
  { value: "7", label: "7 days before" },
];

export const FOLLOW_UP_REMINDER_OPTIONS = [
  { value: "0", label: "At due time" },
  { value: "15", label: "15 minutes before" },
  { value: "60", label: "1 hour before" },
  { value: "1440", label: "1 day before" },
];

/** What an import can create. Each maps onto an existing module's records. */
export const IMPORT_TYPES = [
  { value: "CLIENTS", label: "Clients" },
  { value: "OPERATORS", label: "Operators" },
  { value: "AIRCRAFT", label: "Aircraft" },
  { value: "AIRPORTS", label: "Airports" },
];

export const EXPORT_SCOPES = [
  { value: "ALL", label: "All CRM Records" },
  { value: "CLIENTS", label: "Clients" },
  { value: "TRIPS", label: "Trips" },
  { value: "QUOTES", label: "Quotes" },
  { value: "RECEIVABLES", label: "Receivables" },
  { value: "OPERATOR_PAYMENTS", label: "Operator Payments" },
  { value: "COMMISSIONS", label: "Commissions" },
];

/**
 * Legacy `.xls` is refused by the upload rules (it is OLE2, byte-identical to
 * `.doc` and macro-bearing), so an import takes the modern formats only.
 */
export const IMPORT_ACCEPT = ".csv,.xlsx";
export const IMPORT_MAX_MB = 25;

/** The destination fields a source column can map onto, per import type. */
export const IMPORT_TARGET_FIELDS = {
  CLIENTS: [
    "Client Name",
    "Primary Email",
    "Primary Phone",
    "Lead Source",
    "Preferred Airports",
  ],
  OPERATORS: [
    "Operator Name",
    "Email",
    "Phone",
    "Certification",
    "Base Airport",
  ],
  AIRCRAFT: ["Tail Number", "Model", "Category", "Seats", "Operator"],
  AIRPORTS: ["ICAO", "IATA", "Name", "City", "Country"],
};

/**
 * The backup schedule the server runs (docs/DEPLOYMENT-VPS.md). A fact about
 * the deployment, not a setting — so it is stated, never offered as a control.
 */
export const BACKUP_POLICY =
  "Daily at 03:00 UTC to Cloudflare R2, kept for 30 days.";

/** Quick links the Integrations tab opens in a new tab. */
export const QUICK_LINKS = [
  {
    id: "avinode",
    name: "Avinode",
    description: "Quick link and sourcing workflow handoff.",
    href: "https://marketplace.avinode.com",
  },
  {
    id: "docusign",
    name: "DocuSign",
    description: "Quick link for signed charter documents and agreements.",
    href: "https://app.docusign.com",
  },
  {
    id: "website",
    name: "TribecaJets.com",
    description: "The public website, for checking what clients see.",
    href: "https://www.tribecajets.com",
  },
];

/**
 * How each stored setting travels between the API and the screens, per
 * section — the keys are the API's own.
 *
 * - `text` — sent trimmed; the API stores an emptied box as cleared, and
 *   answers a required one (the company name) with its own message.
 * - `upload` — an upload URL, or `null` to remove it.
 * - `number` — a number on the wire, a string in a box or a select (the
 *   option lists above are strings); a blank box is sent as `null`, which
 *   the API refuses with the field's message rather than storing 0.
 * - `limit` — a number, or `null` for "Never", which the select holds as
 *   `NEVER` (Rate Limiting).
 * - `bool`, `enum` — the same either side.
 */
export const SETTINGS_FIELDS = {
  accountant: {
    accountantName: "nullableText",
    accountantEmail: "nullableText",
    accountantCc: "emails",
    fetReportSubject: "nullableText",
    fetReportBody: "nullableText",
    fetReportPeriod: "enum",
  },
  company: {
    companyName: "text",
    companyTimeZone: "text",
    companyEmail: "text",
    website: "text",
    phone: "text",
    address: "text",
    clientServicesLabel: "text",
    logoUrl: "upload",
    logoOnDarkUrl: "upload",
    showContactBlock: "bool",
    logoOnDocuments: "bool",
    showBrokerContact: "bool",
    // Bank wire details (client feedback 7.1). Missing from this list until
    // 10 Nov 2026, so the card loaded blank and saved nothing.
    wireBankName: "text",
    wireBeneficiaryName: "text",
    wireRoutingNumber: "text",
    wireAccountNumber: "text",
    wireSwiftBic: "text",
    wireInstructions: "text",
  },
  defaults: {
    defaultMarkupPercent: "number",
    quoteValidityHours: "number",
    defaultFetPercent: "number",
    followUpIntervalDays: "number",
    defaultLeadStage: "enum",
    defaultQuoteTerms: "text",
  },
  security: {
    idleLogoutEnabled: "bool",
    idleTimeoutMinutes: "number",
    idleWarningMinutes: "number",
    showIdleWarning: "bool",
    requireAdminTwoFactor: "bool",
  },
  rateLimits: {
    failedSignInLimit: "limit",
    failedSignInWindowMinutes: "number",
    signInLockoutMinutes: "number",
    failedSignInScope: "enum",
    codeSendLimit: "limit",
    codeSendWindowMinutes: "number",
    codeAttemptLimit: "limit",
  },
  notifications: {
    fetDueDays: "number",
    fetWarningDays: "number",
    fetReminders: "bool",
    notificationEmailsEnabled: "bool",
    flightAlertsToBrokers: "bool",
    followUpReminders: "bool",
    paymentReminders: "bool",
    quoteExpiryReminders: "bool",
    quoteExpiryWarningHours: "number",
    paymentReminderDays: "number",
    followUpReminderMinutes: "number",
  },
};

/** A section as the API sent it, in the shape its form edits. */
export function settingsToForm(section, values) {
  const fields = SETTINGS_FIELDS[section] ?? {};
  return Object.fromEntries(
    Object.entries(fields).map(([key, kind]) => {
      const value = values?.[key];
      if (kind === "number")
        return [
          key,
          value === null || value === undefined ? "" : String(value),
        ];
      if (kind === "limit")
        return [
          key,
          value === null ? NEVER : value === undefined ? "" : String(value),
        ];
      if (kind === "emails") return [key, (value ?? []).join(", ")];
      if (kind === "nullableText") return [key, value ?? ""];
      if (kind === "text" || kind === "upload") return [key, value ?? ""];
      if (kind === "bool") return [key, Boolean(value)];
      return [key, value ?? ""];
    }),
  );
}

/**
 * The PATCH body for one section: only the fields that differ from what the
 * server holds, so a save never rewrites a value nobody touched.
 */
export function settingsPayload(section, form, saved) {
  const fields = SETTINGS_FIELDS[section] ?? {};
  const changed = Object.entries(fields).filter(
    ([key]) => form?.[key] !== saved?.[key],
  );
  if (changed.length === 0) return null;
  return {
    [section]: Object.fromEntries(
      changed.map(([key, kind]) => {
        const value = form[key];
        if (kind === "number")
          return [key, value === "" ? null : Number(value)];
        if (kind === "limit")
          return [key, value === NEVER || value === "" ? null : Number(value)];
        if (kind === "emails")
          return [
            key,
            value
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean),
          ];
        if (kind === "nullableText") return [key, value.trim() || null];
        if (kind === "text") return [key, value.trim()];
        if (kind === "upload") return [key, value || null];
        return [key, value];
      }),
    ),
  };
}
