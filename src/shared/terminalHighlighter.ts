import type { CodeHighlighter, HighlightResult } from '@revideo/2d';
import { THEME } from './theme';

interface TokenSpan {
  start: number;
  end: number;
  color: string;
}

/**
 * Authentic Tinoc terminal highlighter for `tinoc[RUN]:` boxes and `error[TYPE]:` diagnostics.
 * Preserves every space verbatim (via Revideo <Code>) so ASCII carets (^^^^^^^) align pixel-perfectly.
 */
const TERM_RE =
  /(error\[[A-Z]+\]:?)|(tinoc\[[A-Z]+\]:?)|(\^{2,})|(╭─\[[^\]]*\]|╭─|├─|╰─|│|──────┬──────|╰──)|(\b(?:ok|PASS)\b)|(\b(?:front|cc|found|expected|note|help)\b:?)|(\b\d+(?:\.\d+)?\s*ms\b)|(<jit>)|(github\.com\/[^\s]+)|(\$\s+tinoc[^\n]*)/g;

function lexTerminal(code: string): TokenSpan[] {
  const spans: TokenSpan[] = [];
  TERM_RE.lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = TERM_RE.exec(code)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    let color: string = THEME.text;

    if (m[1] || m[3]) {
      color = THEME.rose; // error[TYPE]: and ^^^^^^^ carets
    } else if (m[2] || m[5]) {
      color = THEME.emerald; // tinoc[RUN]: and ok
    } else if (m[4]) {
      color = '#64748B'; // box-drawing chrome ╭─ ├─ ╰─ │
    } else if (m[6]) {
      color = THEME.cyan; // front, cc, note:, help:
    } else if (m[7]) {
      color = THEME.amberBright; // 11.62 ms timings
    } else if (m[8]) {
      color = THEME.violet; // <jit>
    } else if (m[9]) {
      color = THEME.amberBright; // repo URL
    } else if (m[10]) {
      color = THEME.textSoft; // $ tinoc ...
    }

    spans.push({ start, end, color });
  }
  return spans;
}

export class TerminalHighlighter implements CodeHighlighter<TokenSpan[]> {
  initialize(): boolean {
    return true;
  }

  prepare(code: string): TokenSpan[] {
    return lexTerminal(code);
  }

  highlight(index: number, cache: TokenSpan[]): HighlightResult {
    let lo = 0;
    let hi = cache.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const span = cache[mid];
      if (index < span.start) {
        hi = mid - 1;
      } else if (index >= span.end) {
        lo = mid + 1;
      } else {
        return {
          color: span.color,
          skipAhead: span.end - index,
        };
      }
    }
    return {
      color: THEME.text,
      skipAhead: 1,
    };
  }

  tokenize(code: string): string[] {
    const tokens: string[] = [];
    let last = 0;
    for (const span of lexTerminal(code)) {
      if (span.start > last) {
        tokens.push(code.slice(last, span.start));
      }
      tokens.push(code.slice(span.start, span.end));
      last = span.end;
    }
    if (last < code.length) {
      tokens.push(code.slice(last));
    }
    return tokens;
  }
}

export const terminalHighlighter = new TerminalHighlighter();
