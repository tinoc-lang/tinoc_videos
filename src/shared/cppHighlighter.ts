import type { CodeHighlighter, HighlightResult } from '@revideo/2d';

// Understated, low-saturation rats159-style syntax palette (zero neon)
const COL_TEXT = '#D8D8DC';
const COL_COMMENT = '#6E7073';
const COL_KEYWORD = '#C98468'; // muted warm terracotta
const COL_FUNC = '#639CD9';    // muted soft blue
const COL_STRING = '#7FAE7B';  // muted sage green
const COL_NUMBER = '#639CD9';  // muted soft blue

const KEYWORDS = new Set([
  'alignas', 'alignof', 'auto', 'break', 'case', 'catch', 'class', 'const',
  'consteval', 'constexpr', 'constinit', 'continue', 'co_await', 'co_return',
  'co_yield', 'decltype', 'default', 'delete', 'do', 'else', 'enum', 'explicit',
  'export', 'extern', 'false', 'for', 'friend', 'goto', 'if', 'import', 'inline',
  'module', 'mutable', 'namespace', 'new', 'noexcept', 'nullptr', 'NULL',
  'operator', 'private', 'protected', 'public', 'register', 'reinterpret_cast',
  'requires', 'return', 'sizeof', 'static', 'static_assert', 'static_cast',
  'struct', 'switch', 'template', 'this', 'throw', 'true', 'try', 'typedef',
  'typename', 'union', 'using', 'virtual', 'volatile', 'while', 'concept',
  'void', 'bool', 'char', 'short', 'int', 'long', 'float', 'double', 'signed',
  'unsigned', 'mov', 'call', 'ret', 'def', 'in',
]);

interface TokenSpan {
  start: number;
  end: number;
  color: string;
}

const TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*")|('(?:\\.|[^'\\])*')|(^\s*#\s*[a-z_]+)|(<[a-zA-Z0-9_./+-]+>)|(\b0[xXbB][0-9a-fA-F']+\b|\b\d+(?:\.\d+)?[uUlLfF]*\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)(?=\s*\()|(\b[A-Za-z_][A-Za-z0-9_]*\b)/gm;

function lexCpp(code: string): TokenSpan[] {
  const spans: TokenSpan[] = [];
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = TOKEN_RE.exec(code)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    let color = COL_TEXT;

    if (m[1]) {
      color = COL_COMMENT;
    } else if (m[2] || m[3] || m[5]) {
      color = COL_STRING;
    } else if (m[4]) {
      color = COL_KEYWORD;
    } else if (m[6]) {
      color = COL_NUMBER;
    } else if (m[7]) {
      color = KEYWORDS.has(m[7]) ? COL_KEYWORD : COL_FUNC;
    } else if (m[8]) {
      color = KEYWORDS.has(m[8]) ? COL_KEYWORD : COL_TEXT;
    }

    spans.push({ start, end, color });
  }
  return spans;
}

export class CppHighlighter implements CodeHighlighter<TokenSpan[]> {
  initialize(): boolean {
    return true;
  }

  prepare(code: string): TokenSpan[] {
    return lexCpp(code);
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
      color: COL_TEXT,
      skipAhead: 1,
    };
  }

  tokenize(code: string): string[] {
    const tokens: string[] = [];
    let last = 0;
    for (const span of lexCpp(code)) {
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

export const cppHighlighter = new CppHighlighter();
