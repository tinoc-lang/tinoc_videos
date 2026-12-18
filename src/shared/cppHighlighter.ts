import type { CodeHighlighter, HighlightResult } from '@revideo/2d';
import { THEME } from './theme';

const KEYWORDS = new Set([
  // C & C++ keywords
  'alignas', 'alignof', 'auto', 'break', 'case', 'catch', 'class', 'const',
  'consteval', 'constexpr', 'constinit', 'continue', 'co_await', 'co_return',
  'co_yield', 'decltype', 'default', 'delete', 'do', 'else', 'enum', 'explicit',
  'export', 'extern', 'false', 'for', 'friend', 'goto', 'if', 'import', 'inline',
  'module', 'mutable', 'namespace', 'new', 'noexcept', 'nullptr', 'NULL',
  'operator', 'private', 'protected', 'public', 'register', 'reinterpret_cast',
  'requires', 'return', 'sizeof', 'static', 'static_assert', 'static_cast',
  'struct', 'switch', 'template', 'this', 'throw', 'true', 'try', 'typedef',
  'typename', 'union', 'using', 'virtual', 'volatile', 'while', 'concept',
  // Common x86-64 assembly mnemonics
  'mov', 'movq', 'movl', 'lea', 'add', 'sub', 'cmp', 'jmp', 'jne', 'je',
  'call', 'ret', 'push', 'pop', 'xor', 'nop', 'syscall',
]);

const TYPES = new Set([
  'void', 'bool', 'char', 'short', 'int', 'long', 'float', 'double', 'signed',
  'unsigned', 'size_t', 'ssize_t', 'ptrdiff_t', 'int8_t', 'int16_t', 'int32_t',
  'int64_t', 'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t', 'uintptr_t',
  'std', 'vector', 'string', 'string_view', 'unique_ptr', 'shared_ptr',
  'regex', 'unordered_map', 'atomic', 'span', 'optional', 'expected',
  // x86-64 registers
  'rax', 'rbx', 'rcx', 'rdx', 'rsi', 'rdi', 'rsp', 'rbp', 'rip',
  'eax', 'ebx', 'ecx', 'edx', 'esi', 'edi', 'r8', 'r9', 'r10', 'r11',
]);

interface TokenSpan {
  start: number;
  end: number;
  color: string;
}

const TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|;[^\n]*)|("(?:\\.|[^"\\])*")|('(?:\\.|[^'\\])*')|(^\s*#\s*[a-z_]+|<[a-zA-Z0-9_./+-]+>)|(\b_Z[A-Za-z0-9_]+\b)|(\b0[xXbB][0-9a-fA-F']+\b|\b\d+(?:\.\d+)?[uUlLfF]*\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|(::|->|!=|==|<=|>=|<<|>>|\+\+|--)/gm;

function lexCpp(code: string): TokenSpan[] {
  const spans: TokenSpan[] = [];
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = TOKEN_RE.exec(code)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    let color: string = THEME.text;

    if (m[1]) {
      color = '#8090AA'; // comment (C/C++ // or ASM ;)
    } else if (m[2] || m[3]) {
      color = THEME.emerald; // string / char
    } else if (m[4]) {
      color = THEME.rose; // preprocessor #include / <vector>
    } else if (m[5]) {
      color = THEME.rose; // C++ mangled symbol _Z...
    } else if (m[6]) {
      color = THEME.orange; // numeric literal
    } else if (m[7]) {
      const word = m[7];
      if (KEYWORDS.has(word)) {
        color = THEME.violet;
      } else if (TYPES.has(word) || /^[A-Z][A-Za-z0-9_]*$/.test(word)) {
        color = THEME.cyan;
      } else {
        color = THEME.text;
      }
    } else if (m[8]) {
      color = THEME.amberBright; // :: -> operators
    }

    spans.push({ start, end, color });
  }
  return spans;
}

/**
 * Zero-dependency syntax highlighter for C, C++, and x86-64 Assembly.
 */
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
      color: THEME.text,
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
