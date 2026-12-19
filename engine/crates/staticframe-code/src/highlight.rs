//! Pure-Rust syntax highlighting powered by `syntect 5.3` (`default-fancy` — zero C `onig`).
//! Maps highlighted scopes to our soft matte `rats159` dark-canvas palette (`#2E2E30` card bg).

use staticframe_core::{palette, Rgba};
use syntect::easy::HighlightLines;
use syntect::highlighting::{Theme, ThemeSet};
use syntect::parsing::SyntaxSet;
use syntect::util::LinesWithEndings;

/// Safety cap inspired by `sharkdp/bat`: skip regex highlighting on pathological long lines.
const MAX_HIGHLIGHT_LINE_CHARS: usize = 16_384;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CodeToken {
    pub text: String,
    pub color: Rgba,
    pub line: usize,
    pub col: usize,
}

pub struct SyntaxHighlighter {
    syntax_set: SyntaxSet,
    theme: Theme,
}

impl Default for SyntaxHighlighter {
    fn default() -> Self {
        Self::new()
    }
}

impl SyntaxHighlighter {
    pub fn new() -> Self {
        let syntax_set = SyntaxSet::load_defaults_newlines();
        let ts = ThemeSet::load_defaults();
        // Base16 Ocean Dark matches matte charcoal best; colors are softly harmonized below.
        let theme = ts
            .themes
            .get("base16-ocean.dark")
            .cloned()
            .unwrap_or_else(|| ts.themes.values().next().cloned().expect("builtin theme"));
        Self { syntax_set, theme }
    }

    /// Highlight source code into line/column-indexed word/punctuation tokens (whitespace skipped
    /// for crisp 2D token morphing while preserving exact monospace column coordinates).
    pub fn tokenize(&self, code: &str, lang: &str) -> Vec<CodeToken> {
        let syntax = self
            .syntax_set
            .find_syntax_by_token(lang)
            .or_else(|| self.syntax_set.find_syntax_by_extension(lang))
            .unwrap_or_else(|| self.syntax_set.find_syntax_plain_text());

        let mut highlighter = HighlightLines::new(syntax, &self.theme);
        let mut tokens = Vec::new();

        for (line_idx, raw_line) in LinesWithEndings::from(code).enumerate() {
            let line = raw_line.trim_end_matches(['\r', '\n']);
            if line.len() > MAX_HIGHLIGHT_LINE_CHARS {
                tokens.push(CodeToken {
                    text: line.to_string(),
                    color: palette::SYN_IDENT,
                    line: line_idx,
                    col: 0,
                });
                continue;
            }

            let ranges = highlighter
                .highlight_line(raw_line, &self.syntax_set)
                .unwrap_or_default();

            let mut col = 0usize;
            for (style, segment) in ranges {
                let color = harmonize_color(style.foreground.r, style.foreground.g, style.foreground.b);
                let seg = segment.trim_end_matches(['\r', '\n']);
                for piece in split_code_atoms(seg) {
                    let piece_len = piece.chars().count();
                    if !piece.trim().is_empty() {
                        tokens.push(CodeToken {
                            text: piece.to_string(),
                            color,
                            line: line_idx,
                            col,
                        });
                    }
                    col += piece_len;
                }
            }
        }

        tokens
    }

    /// Highlight code into per-line `(text, Rgba)` spans suitable for direct `draw_rich_text`.
    pub fn highlight_lines(&self, code: &str, lang: &str) -> Vec<Vec<(String, Rgba)>> {
        let syntax = self
            .syntax_set
            .find_syntax_by_token(lang)
            .or_else(|| self.syntax_set.find_syntax_by_extension(lang))
            .unwrap_or_else(|| self.syntax_set.find_syntax_plain_text());

        let mut highlighter = HighlightLines::new(syntax, &self.theme);
        let mut out = Vec::new();

        for raw_line in LinesWithEndings::from(code) {
            let clean = raw_line.trim_end_matches(['\r', '\n']);
            if clean.len() > MAX_HIGHLIGHT_LINE_CHARS {
                out.push(vec![(clean.to_string(), palette::SYN_IDENT)]);
                continue;
            }
            let ranges = highlighter
                .highlight_line(raw_line, &self.syntax_set)
                .unwrap_or_default();
            let spans: Vec<(String, Rgba)> = ranges
                .into_iter()
                .map(|(st, s)| {
                    (
                        s.trim_end_matches(['\r', '\n']).to_string(),
                        harmonize_color(st.foreground.r, st.foreground.g, st.foreground.b),
                    )
                })
                .filter(|(s, _)| !s.is_empty())
                .collect();
            out.push(spans);
        }
        out
    }
}

/// Split a highlighted segment into atomic identifier/number/punctuation/whitespace runs
/// so morphing keeps tokens cleanly matched even across edited expressions like `add(int a)`.
fn split_code_atoms(s: &str) -> Vec<&str> {
    let mut out = Vec::new();
    let bytes = s.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        let ch = s[i..].chars().next().unwrap();
        let start = i;
        let len = ch.len_utf8();
        if ch.is_whitespace() {
            i += len;
            while i < bytes.len() {
                let c = s[i..].chars().next().unwrap();
                if !c.is_whitespace() {
                    break;
                }
                i += c.len_utf8();
            }
        } else if ch.is_alphanumeric() || ch == '_' {
            i += len;
            while i < bytes.len() {
                let c = s[i..].chars().next().unwrap();
                if !(c.is_alphanumeric() || c == '_') {
                    break;
                }
                i += c.len_utf8();
            }
        } else {
            i += len;
        }
        out.push(&s[start..i]);
    }
    out
}

/// Gently lift overly dark colors and cap saturation so text stays crisp & matte on `#2E2E30`.
fn harmonize_color(r: u8, g: u8, b: u8) -> Rgba {
    let luma = 0.2126 * r as f32 + 0.7152 * g as f32 + 0.0722 * b as f32;
    if luma < 95.0 {
        return palette::SYN_COMMENT;
    }
    Rgba::rgb(r, g, b)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn highlights_cpp_tokens() {
        let hl = SyntaxHighlighter::new();
        let toks = hl.tokenize("int add(int a, int b) {\n  return a + b;\n}\n", "cpp");
        assert!(toks.iter().any(|t| t.text == "int"));
        assert!(toks.iter().any(|t| t.text == "add"));
        assert!(toks.iter().any(|t| t.text == "return"));
    }
}
