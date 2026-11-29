/**
 * The one HTML shell every outbound email is built in.
 *
 * Email clients are not browsers: Gmail strips `<style>` in places, Outlook
 * renders with Word, and dark mode rewrites colours. So this is the
 * conservative dialect — nested tables, inline styles, web-safe fonts, no
 * images required — and it reads correctly with images blocked.
 *
 * The brand comes from the company's settings (#26) through `brand`: the
 * logo when one is uploaded (an absolute, public URL — an inbox cannot send
 * our session cookie), otherwise the company name as a text wordmark. Every
 * value
 * that came from a person is escaped here, so a client named `<script>` is a
 * name, not markup.
 */

import {
  BRAND_COLORS,
  BRAND_FONTS,
  BRAND_TYPE,
} from '../../common/brand/design-tokens.js';
const COLOR = {
  page: BRAND_COLORS.page,
  ink: BRAND_COLORS.ink,
  text: BRAND_COLORS.ink,
  muted: BRAND_COLORS.muted,
  rule: BRAND_COLORS.border,
  accent: BRAND_COLORS.accentText,
  noticeBg: BRAND_COLORS.page,
  codeBg: BRAND_COLORS.page,
};
const FONT = BRAND_FONTS.email;
const MONO = BRAND_FONTS.mono;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailContent {
  /** The grey preview line an inbox shows beside the subject. */
  preheader: string;
  /** A small uppercase label above the heading — "Sign-in verification". */
  eyebrow?: string;
  /** Omitted for a composed message, whose subject line is its heading. */
  heading?: string;
  /** Plain text, escaped here. A blank string is skipped. */
  paragraphs?: string[];
  details?: { label: string; value: string }[];
  /** Already-escaped HTML for the body — only `renderMessage` builds one. */
  bodyHtml?: string;
  /** A one-time code, shown large and spaced. */
  code?: { value: string; caption: string };
  /** Labelled values in a box — an invitation's email and first password. */
  credentials?: { label: string; value: string }[];
  button?: { label: string; href: string };
  /** A boxed line with an accent rule — the "if this wasn't you" warning. */
  notice?: string;
  /** Paragraphs after the code/button, before the notice. */
  after?: string[];
  /**
   * `system` — automated, replies unmonitored. `personal` — a message a
   * person wrote, whose replies reach them.
   */
  footer?: 'system' | 'personal';
  /** The company, from Settings. Absent only in tests. */
  brand?: EmailBrand;
  /** @deprecated pass `brand.logoUrl`; kept for existing callers. */
  logoUrl?: string | null;
}

/** Who the email is from, as the company's settings name it. */
export interface EmailBrand {
  name: string;
  /** Absolute and publicly reachable, or null for the text wordmark. */
  logoUrl?: string | null;
  logoOnDarkUrl?: string | null;
  /** The shown logo's pixel size, so the `<img>` keeps its proportions. */
  logoSize?: { width: number; height: number } | null;
  showContactBlock?: boolean;
  contact?: {
    website?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  } | null;
}

/** The shell's own default, for a caller with no settings to hand (tests). */
const DEFAULT_BRAND: EmailBrand = { name: 'Company', logoUrl: null };

function paragraphHtml(text: string): string {
  return `<p style="margin:0 0 16px;font-family:${FONT};font-size:${BRAND_TYPE.email.body}px;line-height:24px;color:${COLOR.text};">${text}</p>`;
}

export function paragraph(text: string): string {
  return paragraphHtml(escapeHtml(text));
}
export function eyebrow(text: string): string {
  return `<div style="margin:0 0 10px;font-family:${FONT};font-size:${BRAND_TYPE.email.caption}px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;color:${COLOR.accent};">${escapeHtml(text)}</div>`;
}
export function heading(text: string): string {
  return `<h1 style="margin:0 0 20px;font-family:${FONT};font-size:${BRAND_TYPE.email.title}px;line-height:31px;font-weight:600;color:${COLOR.ink};overflow-wrap:anywhere;">${escapeHtml(text)}</h1>`;
}
export function divider(): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid ${COLOR.rule};height:16px;font-size:0;">&nbsp;</td></tr></table>`;
}
export function details(rows: { label: string; value: string }[]): string {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;border-collapse:collapse;table-layout:fixed;">${rows.map((row) => `<tr><th scope="row" align="left" style="width:40%;padding:12px 8px 12px 0;border-bottom:1px solid ${COLOR.rule};font-family:${FONT};font-size:${BRAND_TYPE.email.small}px;font-weight:400;color:${COLOR.muted};overflow-wrap:anywhere;">${escapeHtml(row.label)}</th><td align="right" style="padding:12px 0 12px 8px;border-bottom:1px solid ${COLOR.rule};font-family:${FONT};font-size:${BRAND_TYPE.email.small}px;color:${COLOR.ink};overflow-wrap:anywhere;">${escapeHtml(row.value)}</td></tr>`).join('')}</table>`;
}
/** The logo's box: 48px high, at most 200px wide, in its own proportions. */
const LOGO_BOX = { width: 200, height: 48 } as const;
export function logoDimensions(size: { width: number; height: number } | null | undefined): { width: number; height: number } {
  if (!size?.width || !size?.height) return { width: 160, height: LOGO_BOX.height };
  const scale = Math.min(LOGO_BOX.height / size.height, LOGO_BOX.width / size.width);
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

export function header(brand: EmailBrand): string {
  const name = escapeHtml(brand.name);
  const logo = brand.logoOnDarkUrl || brand.logoUrl;
  const { width, height } = logoDimensions(brand.logoSize);
  const mark = logo
    ? `<img src="${escapeHtml(logo)}" alt="${name}" width="${width}" height="${height}" style="display:block;width:${width}px;height:${height}px;max-width:100%;border:0;">`
    : `<div style="font-family:${FONT};font-size:${BRAND_TYPE.email.wordmark}px;font-weight:600;letter-spacing:1.5px;color:${BRAND_COLORS.white};overflow-wrap:anywhere;">${name.toUpperCase().replace(/ /g, '&nbsp;')}</div>
       <div style="margin-top:6px;font-family:${FONT};font-size:${BRAND_TYPE.email.label}px;letter-spacing:2px;color:${BRAND_COLORS.white};">COMMAND&nbsp;CENTER</div>`;
  return `<tr><td class="email-padding" style="background:${COLOR.ink};padding:30px 32px;">${mark}</td></tr>
    <tr><td style="background:${BRAND_COLORS.accent};height:3px;line-height:3px;font-size:0;">&nbsp;</td></tr>`;
}

export function codeBlock(code: { value: string; caption: string }): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;">
    <tr><td align="center" style="background:${COLOR.codeBg};border:1px solid ${COLOR.rule};border-radius:8px;padding:26px 16px;">
      <div style="font-family:${MONO};font-size:${BRAND_TYPE.email.code}px;font-weight:600;letter-spacing:12px;color:${COLOR.ink};padding-left:12px;">${escapeHtml(code.value)}</div>
      <div style="margin-top:12px;font-family:${FONT};font-size:${BRAND_TYPE.email.secondary}px;letter-spacing:0.3px;color:${COLOR.muted};">${escapeHtml(code.caption)}</div>
    </td></tr></table>`;
}

export function credentials(rows: { label: string; value: string }[]): string {
  const cells = rows
    .map(
      (row, i) => `<tr>
        <td style="padding:${i ? '12px' : '0'} 0 0;font-family:${FONT};font-size:${BRAND_TYPE.email.caption}px;letter-spacing:1.6px;text-transform:uppercase;color:${COLOR.muted};">${escapeHtml(row.label)}</td>
      </tr><tr>
        <td style="padding:4px 0 0;font-family:${MONO};font-size:${BRAND_TYPE.email.credential}px;font-weight:600;color:${COLOR.ink};word-break:break-all;">${escapeHtml(row.value)}</td>
      </tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;">
    <tr><td style="background:${COLOR.codeBg};border:1px solid ${COLOR.rule};border-radius:8px;padding:20px 24px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cells}</table>
    </td></tr></table>`;
}

export function button(action: { label: string; href: string }): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;">
    <tr><td style="background:${COLOR.ink};border-radius:6px;padding:14px 24px;">
      <a href="${escapeHtml(action.href)}" style="display:inline-block;font-family:${FONT};font-size:${BRAND_TYPE.email.button}px;font-weight:600;letter-spacing:0.4px;color:${BRAND_COLORS.white};text-decoration:none;">${escapeHtml(action.label)}</a>
    </td></tr></table>`;
}

export function notice(text: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 8px;">
    <tr><td style="background:${COLOR.noticeBg};border-left:3px solid ${COLOR.accent};padding:14px 18px;font-family:${FONT};font-size:${BRAND_TYPE.email.small}px;line-height:20px;color:${COLOR.text};">${escapeHtml(text)}</td></tr></table>`;
}

export function footer(kind: 'system' | 'personal', brand: EmailBrand): string {
  const name = escapeHtml(brand.name);
  const line =
    kind === 'system'
      ? `This is an automated message from ${name} Command Center. Replies to this address are not monitored.`
      : `Sent from ${name} Command Center. Reply to this email to reach the sender directly.`;
  const contact =
    brand.showContactBlock && brand.contact
      ? [
          brand.name,
          brand.contact.website,
          brand.contact.email,
          brand.contact.phone,
          brand.contact.address,
        ]
          .filter(Boolean)
          .map((value) => escapeHtml(value!))
          .join('<br>')
      : '';
  return `<tr><td style="padding:24px 16px 0;font-family:${FONT};font-size:${BRAND_TYPE.email.caption}px;line-height:18px;color:${COLOR.muted};text-align:center;">
      ${contact ? `${contact}<br><br>` : ''}${line}<br>&copy; ${new Date().getFullYear()} ${name}
    </td></tr>`;
}

/** The full HTML document for one email. */
export function renderEmail(content: EmailContent): string {
  const brand: EmailBrand = content.brand ?? {
    ...DEFAULT_BRAND,
    logoUrl: content.logoUrl ?? null,
  };
  const body = [
    content.eyebrow ? eyebrow(content.eyebrow) : '',
    content.heading ? heading(content.heading) : '',
    content.bodyHtml ?? '',
    ...(content.paragraphs ?? [])
      .filter(Boolean)
      .map((text) => paragraph(text)),
    content.details?.length ? details(content.details) : '',
    content.code ? codeBlock(content.code) : '',
    content.credentials?.length ? credentials(content.credentials) : '',
    content.button ? button(content.button) : '',
    ...(content.after ?? []).filter(Boolean).map((text) => paragraph(text)),
    content.notice ? notice(content.notice) : '',
    divider(),
  ].join('\n');

  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${escapeHtml(content.heading ?? content.preheader)}</title>
<link href="${BRAND_FONTS.googleFontsUrl}" rel="stylesheet">
<style>@media only screen and (max-width:480px){.email-padding{padding:24px 16px!important;}}</style>
</head>
<body style="margin:0;padding:0;background:${COLOR.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(content.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.page};">
  <tr><td align="center" style="padding:24px 8px;">
    <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;table-layout:fixed;">
      ${header(brand)}
      <tr><td class="email-padding" style="background:${BRAND_COLORS.white};padding:32px;overflow-wrap:anywhere;border-radius:0 0 10px 10px;border:1px solid ${COLOR.rule};border-top:0;">
        ${body}
      </td></tr>
      ${footer(content.footer ?? 'system', brand)}
    </table>
    <!--[if mso]></td></tr></table><![endif]-->
  </td></tr>
</table>
</body></html>`;
}

/** URLs in a composed message become links; everything else stays text. */
function linkify(escaped: string): string {
  return escaped.replace(
    /(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g,
    `<a href="$1" style="color:${COLOR.ink};text-decoration:underline;">$1</a>`,
  );
}

/**
 * A message a person wrote (Email Templates, #21) in the same shell: blank
 * lines are paragraphs, single newlines are line breaks, links are links.
 * No heading — the subject line is the heading, and repeating it in the body
 * reads as a newsletter rather than a letter.
 */
export function renderMessage(
  text: string,
  preheader: string,
  brand?: EmailBrand,
): string {
  const bodyHtml = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) =>
      paragraphHtml(linkify(escapeHtml(block)).replace(/\n/g, '<br>')),
    )
    .join('\n');
  return renderEmail({ preheader, bodyHtml, footer: 'personal', brand });
}

/** Matching plain-text details and all-or-nothing contact identity. */
export function emailDetailsText(
  rows: { label: string; value: string }[],
): string[] {
  return rows.map((row) => `${row.label}: ${row.value}`);
}
export function emailContactText(brand: EmailBrand): string[] {
  return brand.showContactBlock && brand.contact
    ? [
        brand.name,
        brand.contact.website,
        brand.contact.email,
        brand.contact.phone,
        brand.contact.address,
      ].filter((line): line is string => Boolean(line))
    : [];
}
