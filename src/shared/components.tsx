import { Code, Layout, Rect, Txt } from '@revideo/2d';
import { createRef, useThread, waitFor } from '@revideo/core';
import { THEME } from './theme';
import { tinocHighlighter } from './tinocHighlighter';
import { cppHighlighter } from './cppHighlighter';
import { terminalHighlighter } from './terminalHighlighter';
import type { EpisodeBeat } from './types';

export const STAGE_BG = '#16161A';
export const CARD_BG = '#1B1E26';
export const CARD_HEADER = '#222631';
export const CARD_BORDER = '#2E3444';

// Clean minimal rats159 palette (zero neon, zero fancy borders)
export const MINIMAL_BG = '#16161A';
export const MINIMAL_CODE_BG = '#2E2E30';
export const MINIMAL_TEXT = '#F2F2F5';
export const MINIMAL_SUBTEXT = '#D6D6DC';
export const MINIMAL_MUTED = '#9699A2';
export const MINIMAL_BLUE = '#5B8DEF';

/**
 * Find the exact timestamp (in seconds) when a spoken word matching `pattern`
 * occurs inside `beat.words`, or fall back smoothly to `beat.start + beat.duration * fallbackFrac`.
 */
export function wordTime(
  beat: EpisodeBeat,
  pattern: string | RegExp,
  fallbackFrac: number,
  afterSec = 0
): number {
  const words = beat.words || [];
  const rx = typeof pattern === 'string' ? new RegExp(pattern, 'i') : pattern;
  for (const w of words) {
    if (w.start >= afterSec && rx.test(w.word)) {
      return w.start;
    }
  }
  return beat.start + beat.duration * fallbackFrac;
}

/** Smoothly wait until absolute timeline timestamp `targetSec` (zero drift). */
export function* waitUntil(targetSec: number) {
  const delta = targetSec - useThread().time();
  if (delta > 0.004) {
    yield* waitFor(delta);
  }
}

/**
 * Pure minimal rats159-style code block:
 * - Matte dark gray rounded rectangle (#2E2E30), soft drop shadow
 * - NO filename header bar, NO 3 macOS dots, NO colored border
 */
export function createMinimalCodeBox(
  code: string,
  opts: {
    lang?: 'cpp' | 'tinoc';
    width?: number;
    fontSize?: number;
    x?: number;
    y?: number;
    opacity?: number;
    codeRef?: ReturnType<typeof createRef<Code>>;
    boxRef?: ReturnType<typeof createRef<Rect>>;
  } = {}
) {
  const w = opts.width ?? 860;
  const longestCode = Math.max(1, ...code.split('\n').map((l) => l.length));
  const fs = Math.min(
    opts.fontSize ?? 26,
    Math.max(16, Math.floor(Math.max(240, w - 68) / (longestCode * 0.62)))
  );
  const highlighter = opts.lang === 'tinoc' ? tinocHighlighter : cppHighlighter;

  return (
    <Rect
      ref={opts.boxRef}
      x={opts.x ?? 0}
      y={opts.y ?? 0}
      width={w}
      opacity={opts.opacity ?? 0}
      radius={22}
      fill={MINIMAL_CODE_BG}
      shadowBlur={28}
      shadowColor={'rgba(0, 0, 0, 0.48)'}
      shadowOffsetY={8}
      padding={[28, 34]}
      alignItems={'start'}
      justifyContent={'start'}
      layout
    >
      <Code
        ref={opts.codeRef}
        highlighter={highlighter}
        fontFamily={THEME.fontMono}
        fontSize={fs}
        lineHeight={Math.round(fs * 1.48)}
        code={code}
      />
    </Rect>
  );
}

/** Legacy floating code card (preserved for long01 compatibility). */
export function createCodeCard(
  filename: string,
  code: string,
  opts: {
    lang?: 'cpp' | 'tinoc';
    width?: number;
    fontSize?: number;
    x?: number;
    y?: number;
    opacity?: number;
    borderColor?: string;
    codeRef?: ReturnType<typeof createRef<Code>>;
    fileRef?: ReturnType<typeof createRef<Txt>>;
    cardRef?: ReturnType<typeof createRef<Rect>>;
  } = {}
) {
  const w = opts.width ?? 820;
  const longestCode = Math.max(1, ...code.split('\n').map((l) => l.length));
  const fs = Math.min(
    opts.fontSize ?? 24,
    Math.max(15, Math.floor(Math.max(200, w - 56) / (longestCode * 0.62)))
  );
  const highlighter = opts.lang === 'tinoc' ? tinocHighlighter : cppHighlighter;

  return (
    <Rect
      ref={opts.cardRef}
      x={opts.x ?? 0}
      y={opts.y ?? 0}
      width={w}
      opacity={opts.opacity ?? 0}
      radius={18}
      fill={CARD_BG}
      stroke={opts.borderColor ?? CARD_BORDER}
      lineWidth={1.8}
      direction={'column'}
      clip
      layout
    >
      <Rect
        width={'100%'}
        height={44}
        fill={CARD_HEADER}
        padding={[0, 20]}
        alignItems={'center'}
        justifyContent={'space-between'}
        layout
      >
        <Txt
          ref={opts.fileRef}
          text={filename}
          fontFamily={THEME.fontMono}
          fontSize={17}
          fontWeight={600}
          fill={THEME.textSoft}
        />
        <Layout direction={'row'} gap={8} layout>
          <Rect width={11} height={11} radius={6} fill={'#3A3F50'} />
          <Rect width={11} height={11} radius={6} fill={'#3A3F50'} />
          <Rect width={11} height={11} radius={6} fill={'#3A3F50'} />
        </Layout>
      </Rect>
      <Layout
        width={'100%'}
        padding={[22, 26]}
        alignItems={'start'}
        justifyContent={'start'}
        layout
      >
        <Code
          ref={opts.codeRef}
          highlighter={highlighter}
          fontFamily={THEME.fontMono}
          fontSize={fs}
          lineHeight={Math.round(fs * 1.46)}
          code={code}
        />
      </Layout>
    </Rect>
  );
}

/** Legacy terminal output box (preserved for long01 compatibility). */
export function createTermCard(
  label: string,
  terminal: string,
  tone: 'ok' | 'error' | 'info',
  opts: {
    width?: number;
    fontSize?: number;
    x?: number;
    y?: number;
    opacity?: number;
    cardRef?: ReturnType<typeof createRef<Rect>>;
  } = {}
) {
  const color =
    tone === 'error' ? THEME.rose : tone === 'info' ? THEME.cyan : THEME.emerald;
  const w = opts.width ?? 820;
  const longestTerm = Math.max(1, ...terminal.split('\n').map((l) => l.length));
  const fs = Math.min(
    opts.fontSize ?? 18,
    Math.max(13, Math.floor(Math.max(200, w - 54) / (longestTerm * 0.62)))
  );

  return (
    <Rect
      ref={opts.cardRef}
      x={opts.x ?? 0}
      y={opts.y ?? 0}
      width={w}
      opacity={opts.opacity ?? 0}
      radius={14}
      fill={'#101218'}
      stroke={tone === 'error' ? 'rgba(244, 63, 94, 0.45)' : CARD_BORDER}
      lineWidth={1.5}
      direction={'row'}
      alignItems={'stretch'}
      clip
      layout
    >
      <Rect width={5} alignSelf={'stretch'} fill={color} shrink={0} />
      <Layout
        direction={'column'}
        padding={[16, 22]}
        gap={8}
        grow={1}
        alignItems={'start'}
        layout
      >
        <Txt
          text={label}
          fontFamily={THEME.fontMono}
          fontSize={14}
          fontWeight={700}
          letterSpacing={1.4}
          fill={color}
        />
        <Code
          highlighter={terminalHighlighter}
          fontFamily={THEME.fontMono}
          fontSize={fs}
          lineHeight={Math.round(fs * 1.38)}
          code={terminal}
        />
      </Layout>
    </Rect>
  );
}
