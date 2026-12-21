/**
 * Clean minimal dark theme inspired by top low-level programming Shorts (rats159 style)
 * and dark-mode visual math explainers (3Blue1Brown / STIX Two serif typography).
 */

export const THEME = {
  // Deep matte charcoal background (zero distracting glows)
  bg: '#111216',
  bgPureBlack: '#000000',
  bgMinimal: '#141416',
  bgCard: '#1B1D24',
  bgHeader: '#22252F',
  bgTerminal: '#15171D',
  bgCaption: 'rgba(20, 22, 29, 0.94)',
  border: '#2E3240',
  borderSubtle: '#262A36',

  text: '#F8FAFC',
  textSoft: '#CBD5E1',
  textMuted: '#8B95A8',

  amber: '#F59E0B',
  amberBright: '#FBBF24',
  amberSoft: '#FDE68A',
  cyan: '#38BDF8',
  emerald: '#10B981',
  rose: '#F43F5E',
  violet: '#C084FC',
  orange: '#FB923C',

  // Minimal Math + Programming palette (low-saturation, high mobile contrast on #000000)
  mathBlue: '#5B8DEF',
  mathWarm: '#C98468',
  mathSage: '#7FAE7B',
  mathAxis: '#52525B',
  mathGrid: '#1C1C21',

  fontSans: 'Inter, "Liberation Sans", system-ui, sans-serif',
  fontSerif: '"STIX Two Text", "STIX Two Math", Georgia, serif',
  fontMono: '"Cascadia Code", "JetBrains Mono", "Liberation Mono", monospace',
} as const;

/**
 * YouTube Shorts 1080x1920 safe zone (dead-center x=0, 80px margins left/right):
 * - Top 230px clear of Shorts top chrome
 * - Bottom 420px clear of title, channel, Subscribe, and scrubber
 * - Content stack stays cleanly inside y = [-680, +320]
 * - Active-word captions sit cleanly at y = +465 (above YouTube bottom overlay)
 */
export const SAFE_SHORT = {
  contentWidth: 920,
  stackTopY: -660,
  captionY: 465,
} as const;
