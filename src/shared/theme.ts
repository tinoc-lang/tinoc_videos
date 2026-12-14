/**
 * Tinoc Brand Theme & YouTube Shorts 1080x1920 Safe-Zone Constants.
 * Matches the Zola book dark theme for cohesive brand recognition.
 */

export const THEME = {
  bg: '#0B0F17',
  bgCard: '#121826',
  bgHeader: '#182032',
  border: '#27344D',
  borderAccent: '#F59E0B',

  text: '#F1F5F9',
  textMuted: '#94A3B8',

  amber: '#F59E0B',
  amberSoft: '#FDE68A',
  cyan: '#22D3EE',
  emerald: '#10B981',
  rose: '#F43F5E',
  violet: '#A78BFA',
  orange: '#FB923C',

  fontSans: 'Inter, system-ui, -apple-system, sans-serif',
  fontMono: '"JetBrains Mono", "Cascadia Code", monospace',
} as const;

/**
 * YouTube Shorts safe zone inside 1080x1920 (center-origin coordinates):
 * - Top 320px kept clear of search/nav
 * - Bottom 380px kept clear of title, channel, Subscribe, and scrubber
 * - Right 120px kept clear of Like/Comment/Share buttons
 */
export const SAFE_SHORT = {
  contentWidth: 900,
  offsetX: -28,
  badgeY: -620,
  headlineY: -525,
  codeCardY: -105,
  terminalY: 255,
  captionY: 455,
} as const;
