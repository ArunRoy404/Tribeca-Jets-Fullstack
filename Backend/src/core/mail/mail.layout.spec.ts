import { describe, expect, it } from 'vitest';
import { escapeHtml, renderEmail, renderMessage } from './mail.layout.js';

describe('renderEmail', () => {
  const html = renderEmail({
    preheader: 'Your code is 123456',
    eyebrow: 'Sign-in verification',
    heading: 'Your sign-in code',
    paragraphs: ['Hi <b>Roy</b>,', ''],
    code: { value: '123456', caption: 'Expires in 10 minutes' },
    notice: 'Not you?',
  });

  it('escapes every value a person supplied', () => {
    expect(html).toContain('Hi &lt;b&gt;Roy&lt;/b&gt;,');
    expect(html).not.toContain('<b>Roy</b>');
  });

  it('shows the code, the preheader and the text wordmark without a logo', () => {
    expect(html).toContain('123456');
    expect(html).toContain('Your code is 123456');
    expect(html).toContain('COMPANY');
    expect(html).not.toContain('<img');
  });

  it('uses the logo when one is given', () => {
    expect(
      renderEmail({
        preheader: 'x',
        heading: 'y',
        logoUrl: 'https://cdn.example.com/logo.png',
      }),
    ).toContain('<img src="https://cdn.example.com/logo.png"');
  });
});

describe('the company brand (Settings)', () => {
  const branded = renderEmail({
    preheader: 'x',
    heading: 'y',
    brand: {
      name: 'Acme Air & Co',
      logoUrl: 'https://app.example.com/api/settings/branding/logo?v=1',
    },
  });

  it('carries the company logo and names the company in the footer', () => {
    expect(branded).toContain(
      '<img src="https://app.example.com/api/settings/branding/logo?v=1"',
    );
    expect(branded).toContain('alt="Acme Air &amp; Co"');
    expect(branded).toContain('Acme Air &amp; Co Command Center');
    expect(branded).not.toContain('Tribeca');
  });

  it('falls back to the company name as the wordmark without a logo', () => {
    const html = renderEmail({
      preheader: 'x',
      brand: { name: 'Acme Air', logoUrl: null },
    });
    expect(html).toContain('ACME&nbsp;AIR');
    expect(html).not.toContain('<img');
  });
});

describe('renderMessage', () => {
  it('keeps paragraphs and line breaks, links URLs, and escapes the rest', () => {
    const html = renderMessage(
      'Hi Dana,\n\nYour quote: https://example.com/q/1\nThanks <3',
      'Hi Dana',
    );
    expect(html).toContain('Hi Dana,</p>');
    expect(html).toContain('<a href="https://example.com/q/1"');
    expect(html).toContain('<br>Thanks &lt;3');
    expect(html).toContain('Reply to this email to reach the sender directly');
  });
});

describe('escapeHtml', () => {
  it('escapes quotes for attributes', () => {
    expect(escapeHtml(`"a" & 'b'`)).toBe('&quot;a&quot; &amp; &#39;b&#39;');
  });
});

describe('isPermanentMailFailure', async () => {
  const { isPermanentMailFailure } = await import('./mail.queue.js');
  it('stops on a 5xx refusal and retries anything else', () => {
    expect(isPermanentMailFailure({ responseCode: 550 })).toBe(true);
    expect(isPermanentMailFailure({ responseCode: 421 })).toBe(false);
    expect(isPermanentMailFailure(new Error('ECONNREFUSED'))).toBe(false);
    expect(isPermanentMailFailure(null)).toBe(false);
  });
});

describe('B5 shared blocks', () => {
  it('escapes details labels and values, including attributes and credentials', () => {
    const malicious = '<script>"&</script>';
    const html = renderEmail({
      preheader: malicious,
      eyebrow: malicious,
      heading: malicious,
      details: [{ label: malicious, value: malicious }],
      code: { value: malicious, caption: malicious },
      credentials: [{ label: malicious, value: malicious }],
      button: { label: malicious, href: malicious },
      notice: malicious,
      after: [malicious],
      brand: { name: malicious, logoUrl: malicious },
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;&quot;&amp;&lt;/script&gt;');
    expect(html).toContain('<!--[if mso]>');
    expect(html).toContain('max-width:600px');
  });
  it('prefers the logo on dark, then the main logo, then the configured wordmark', () => {
    const base = {
      name: 'Sample Charter Co.',
      logoUrl: 'https://example.com/main.png',
      logoOnDarkUrl: 'https://example.com/dark.png',
    };
    expect(renderEmail({ preheader: '', brand: base })).toContain(
      'src="https://example.com/dark.png"',
    );
    expect(
      renderEmail({ preheader: '', brand: { ...base, logoOnDarkUrl: null } }),
    ).toContain('src="https://example.com/main.png"');
    const wordmark = renderEmail({ preheader: '', brand: { name: base.name } });
    expect(wordmark).toContain('SAMPLE&nbsp;CHARTER&nbsp;CO.');
    expect(wordmark).not.toContain('Tribeca');
  });
  it('includes every contact field only when the whole block is enabled', () => {
    const brand = {
      name: 'Sample Charter Co.',
      showContactBlock: true,
      contact: {
        website: 'www.example.com',
        email: 'desk@example.com',
        phone: '+1 212 555 0101',
        address: '1 Sample Street',
      },
    };
    const on = renderEmail({ preheader: '', brand });
    const off = renderEmail({
      preheader: '',
      brand: { ...brand, showContactBlock: false },
    });
    for (const value of Object.values(brand.contact)) {
      expect(on).toContain(value);
      expect(off).not.toContain(value);
    }
  });
});

describe('email logo proportions', () => {
  it('keeps the logo in its own proportions inside a 48px-high, 200px-wide box', async () => {
    const { logoDimensions, header } = await import('./mail.layout.js');
    expect(logoDimensions({ width: 512, height: 512 })).toEqual({ width: 48, height: 48 });
    expect(logoDimensions({ width: 1000, height: 100 })).toEqual({ width: 200, height: 20 });
    expect(logoDimensions({ width: 300, height: 90 })).toEqual({ width: 160, height: 48 });
    expect(logoDimensions(null)).toEqual({ width: 160, height: 48 });
    const html = header({ name: 'Sample Charter Co.', logoUrl: 'https://example.com/logo.png', logoSize: { width: 512, height: 512 } });
    expect(html).toContain('width="48" height="48"');
    expect(html).not.toContain('object-fit');
  });
});
