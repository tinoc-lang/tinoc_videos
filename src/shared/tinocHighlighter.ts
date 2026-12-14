import type { CodeHighlighter, HighlightResult } from '@revideo/2d';
import { THEME } from './theme';

const KEYWORDS = new Set([
  // 28 reserved keywords
  'proc', 'return', 'true', 'false', 'and', 'or', 'nullptr',
  'let', 'mut', 'const', 'if', 'else', 'while', 'loop', 'for',
  'switch', 'break', 'continue', 'struct', 'enum', 'type',
  'extern', 'defer', 'errdefer', 'try', 'catch', 'when', 'where',
  // contextual keywords
  'pub', 'pkg', 'import', 'as', 'self', 'union', 'error', 'raw',
]);

const TYPES = new Set([
  'i8', 'i16', 'i32', 'i64', 'isize',
  'u8', 'u16', 'u32', 'u64', 'usize',
  'f32', 'f64', 'bool', 'char', 'str', 'void',
  'c_char', 'c_short', 'c_ushort', 'c_int', 'c_uint',
  'c_long', 'c_ulong', 'c_str', 'va_list',
]);

interface TokenSpan {
  start: number;
  end: number;
  color: string;
}

const TOKEN_RE =
  /(\/\/[^\n]*)|("(?:\\.|[^"\\])*")|('(?:\\.|[^'\\])*')|(@[a-z_][a-z0-9_]*)|(#[a-z_][a-z0-9_]*)|(\$[A-Za-z_][A-Za-z0-9_]*)|(\b0[xXbBoO][0-9a-fA-F_]+\b|\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|(\.&|\.\*|->|!=|==|<=|>=|\+\+|\.\.)/g;

function lexTinoc(code: string): TokenSpan[] {
  const spans: TokenSpan[] = [];
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = TOKEN_RE.exec(code)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    let color: string = THEME.text;

    if (m[1]) {
      color = '#8090AA'; // comment
    } else if (m[2] || m[3]) {
      color = THEME.emerald; // string / char
    } else if (m[4]) {
      color = THEME.amber; // @builtin
    } else if (m[5]) {
      color = THEME.rose; // #directive
    } else if (m[6]) {
      color = THEME.amberSoft; // $T generic
    } else if (m[7]) {
      color = THEME.orange; // number
    } else if (m[8]) {
      const word = m[8];
      if (KEYWORDS.has(word)) {
        color = THEME.violet;
      } else if (TYPES.has(word) || /^[A-Z][A-Za-z0-9_]*$/.test(word)) {
        color = THEME.cyan;
      } else {
        color = THEME.text;
      }
    } else if (m[9]) {
      color = THEME.amber; // .& .* -> operators
    }

    spans.push({ start, end, color });
  }
  return spans;
}

/**
 * Zero-dependency custom CodeHighlighter for Tinoc beta-v1.0-p1.
 */
export class TinocHighlighter implements CodeHighlighter<TokenSpan[]> {
  initialize(): boolean {
    return true;
  }

  prepare(code: string): TokenSpan[] {
    return lexTinoc(code);
  }

  highlight(index: number, cache: TokenSpan[]): HighlightResult {
    // Binary search for token containing `index`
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
    for (const span of lexTinoc(code)) {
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

export const tinocHighlighter = new TinocHighlighter();
