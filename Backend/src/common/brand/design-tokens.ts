/** Shared email and PDF identity. Change the family here when the owner chooses it. */
export const BRAND_FONT = 'Montserrat';
export const BRAND_FONTS = {
  email: `${BRAND_FONT}, 'Helvetica Neue', Helvetica, Arial, sans-serif`,
  mono: "'SF Mono', Menlo, Consolas, monospace",
  googleFontsUrl: `https://fonts.googleapis.com/css2?family=${BRAND_FONT.replace(/ /g, '+')}:wght@400;600;700&display=swap`,
} as const;
export const BRAND_COLORS = {
  ink: '#252832',
  page: '#f3f4f8',
  accent: '#b44ff3',
  // 6.98:1 against white; the app purple is reserved for decoration (3.92:1).
  accentText: '#8030b5',
  muted: '#808080',
  border: '#ddddde',
  white: '#ffffff',
} as const;
export const BRAND_TYPE = {
  pdf: {
    title: 19,
    section: 8,
    body: 9.5,
    small: 8.5,
    caption: 7,
    wordmark: 14,
    route: 17,
    total: 11,
  },
  email: {
    title: 23,
    body: 15,
    small: 13,
    caption: 11,
    wordmark: 17,
    code: 34,
    credential: 16,
    label: 10,
    secondary: 12,
    button: 14,
  },
} as const;
