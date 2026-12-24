import { Audio, Code, Layout, Rect, Txt, lines, makeScene2D } from '@revideo/2d';
import {
  all,
  createRef,
  easeInOutCubic,
  easeOutCubic,
  linear,
  useScene,
  useThread,
  waitFor,
} from '@revideo/core';
import { SAFE_SHORT, THEME } from '../shared/theme';
import { tinocHighlighter } from '../shared/tinocHighlighter';
import { terminalHighlighter } from '../shared/terminalHighlighter';
import type { EpisodeBeat, RenderData } from '../shared/types';
import defaultData from '../../episodes/ep00-meet-tinoc/script.json';
import defaultMeta from '../../episodes/ep00-meet-tinoc/meta.json';
import { runCpp01ShortBetterC } from './episodes/cpp01ShortBetterC';
import { runMath01FastInvSqrt } from './episodes/math01FastInvSqrt';
import { runMath02CoinParadox } from './episodes/math02CoinParadox';

function buildFallbackRenderData(): RenderData {
  let cursor = 0;
  const beats = defaultData.beats.map((b) => {
    const estDur = Math.max(3.0, b.narration.split(/\s+/).length * 0.36);
    const out = {
      ...b,
      start: cursor,
      duration: estDur,
      speech_duration: estDur - 0.2,
      words: [],
    };
    cursor += estDur;
    return out;
  });
  return {
    slug: defaultMeta.slug,
    meta: defaultMeta as RenderData['meta'],
    audioSrc: '',
    totalDuration: cursor,
    beats: beats as EpisodeBeat[],
    captions: [],
  };
}

/** Pick crisp Cascadia Code font size so no line ever clips or wraps inside the card. */
function computeCodeFontSize(code: string, isWide: boolean): number {
  const maxLen = Math.max(1, ...code.split('\n').map((line) => line.length));
  if (isWide) {
    if (maxLen <= 46) return 32;
    if (maxLen <= 56) return 28;
    return 24;
  }
  if (maxLen <= 34) return 29;
  if (maxLen <= 40) return 26;
  if (maxLen <= 46) return 23;
  return 20;
}

/** Compute exact pixel height of the code card so we can smoothly interpolate height on beat changes. */
function computeCodeCardHeight(code: string, isWide: boolean): number {
  const fs = computeCodeFontSize(code, isWide);
  const lh = Math.round(fs * 1.52);
  const lineCount = code.split('\n').length;
  // 48px header + 56px vertical padding + lines
  return 48 + 56 + lineCount * lh;
}

/** Pick terminal font size so authentic tinoc_book boxes and ^^^^^^^ carets fit on 1 line. */
function computeTerminalFontSize(terminal: string, isWide: boolean): number {
  const maxLen = Math.max(1, ...terminal.split('\n').map((line) => line.length));
  if (isWide) {
    return maxLen <= 60 ? 22 : 18;
  }
  if (maxLen <= 44) return 21;
  if (maxLen <= 50) return 19;
  if (maxLen <= 58) return 17;
  return 15;
}

/** Split explicit \n headline into balanced lines with zero awkward orphan wraps. */
function splitHeadline(headline: string): [string, string] {
  const parts = headline.split('\n');
  return [parts[0] || '', parts[1] || ''];
}

/** Derive crisp editor tab language badge from filename. */
function getLangTag(filename: string): string {
  if (filename.endsWith('.c') || filename.endsWith('.h')) return 'c11';
  if (filename.endsWith('.sh')) return 'shell';
  return 'tinoc';
}

/** Derive accurate terminal header label from tone and terminal content. */
function getTerminalLabel(terminal: string, tone?: string): string {
  if (tone === 'error') {
    return terminal.includes('error[') ? 'COMPILER ERROR' : 'EXIT STATUS';
  }
  if (terminal.includes('tinoc[BUILD]')) return 'TINOC BUILD · C11';
  if (terminal.includes('tinoc[CHECK]')) return 'TINOC CHECK';
  if (terminal.includes('tinoc --help')) return 'TINOC CLI';
  if (terminal.includes('Subscribe') || terminal.includes('EP 02') || terminal.includes('EP 03')) {
    return 'FREE BOOK & NEXT EPISODE';
  }
  if (tone === 'info') return 'TINOC RUN · C11 ABI';
  return 'TINOC RUN';
}

export default makeScene2D('shortRunner', function* (view) {
  const rawJson = useScene().variables.get('renderDataJson', '')();
  const data: RenderData = rawJson
    ? (JSON.parse(rawJson) as RenderData)
    : buildFallbackRenderData();

  const sceneKey = data.meta?.scene || data.slug;
  const isMath02 = sceneKey === 'math02CoinParadox' || sceneKey === 'math02-short-coin-paradox';
  if (isMath02 || sceneKey === 'math01FastInvSqrt' || sceneKey === 'math01-short-fast-inv-sqrt') {
    // Neutral matte dark (#16161A) matching minimal-dev-video aesthetic.
    // Dead-centered stage (x=0, y=-55) + borderless active-word highlighted captions (ZERO pill/box).
    view.fill('#16161A');
    if (data.audioSrc) {
      view.add(<Audio src={data.audioSrc} play={true} />);
    }
    const stageRef = createRef<Layout>();
    const capRowRef = createRef<Layout>();
    view.add(
      <>
        <Layout ref={stageRef} x={0} y={-55} />
        <Layout
          ref={capRowRef}
          x={0}
          y={isMath02 ? 430 : 470}
          width={860}
          direction={'row'}
          wrap={'wrap'}
          gap={12}
          alignItems={'center'}
          justifyContent={'center'}
          opacity={0}
          layout
        />
      </>
    );

    const runCaptions = function* () {
      const caps = data.captions || [];
      for (const c of caps) {
        const waitStart = c.start - useThread().time();
        if (waitStart > 0.008) {
          yield* waitFor(waitStart);
        }

        capRowRef().removeChildren();
        const wordNodes: Txt[] = [];
        const hasWords = c.words && c.words.length > 0;
        const tokens = hasWords
          ? c.words.map((w) => w.word)
          : c.text.split(/\s+/).filter(Boolean);

        for (const tok of tokens) {
          const wRef = createRef<Txt>();
          capRowRef().add(
            <Txt
              ref={wRef}
              text={tok}
              fontFamily={THEME.fontSerif}
              fontSize={38}
              fontWeight={600}
              fill={'#E4E4EA'}
            />
          );
          wordNodes.push(wRef());
        }

        capRowRef().opacity(1);

        if (hasWords) {
          for (let wi = 0; wi < c.words.length; wi++) {
            const w = c.words[wi];
            const delta = w.start - useThread().time();
            if (delta > 0.006) {
              yield* waitFor(delta);
            }
            for (let k = 0; k < wordNodes.length; k++) {
              const isActive = k === wi;
              wordNodes[k].fill(isActive ? '#F4D35E' : '#E4E4EA');
              wordNodes[k].scale(isActive ? 1.06 : 1.0);
            }
          }
        }

        const maxEnd = Math.max(c.start + 0.08, data.totalDuration - 0.12);
        const targetEnd = Math.min(c.end, maxEnd);
        const hold = Math.max(0.06, targetEnd - useThread().time());
        yield* waitFor(hold);
        if (useThread().time() >= data.totalDuration - 0.14) {
          break;
        }
      }
      capRowRef().removeChildren();
      capRowRef().opacity(0);
    };

    yield* all(
      isMath02 ? runMath02CoinParadox(data, stageRef) : runMath01FastInvSqrt(data, stageRef),
      runCaptions()
    );
    const remaining = Math.max(0, data.totalDuration - useThread().time());
    if (remaining > 0.02) {
      yield* waitFor(remaining);
    }
    return;
  }

  if (sceneKey === 'cpp01ShortBetterC' || sceneKey === 'cpp01-short-better-c') {
    // Pure neutral matte dark (#141416) — eliminates blue-gray chroma bias & shadowBlur banding
    view.fill('#141416');
    if (data.audioSrc) {
      view.add(<Audio src={data.audioSrc} play={true} />);
    }
    const stageRef = createRef<Layout>();
    view.add(<Layout ref={stageRef} x={0} y={0} />);
    yield* runCpp01ShortBetterC(data, stageRef);
    const remaining = Math.max(0, data.totalDuration - useThread().time());
    if (remaining > 0.02) {
      yield* waitFor(remaining);
    }
    return;
  }

  const isWide = data.meta.format === 'wide';
  const screenW = isWide ? 1920 : 1080;
  const screenH = isWide ? 1080 : 1920;
  const cardWidth = isWide ? 1480 : SAFE_SHORT.contentWidth;

  view.fill(THEME.bg);

  // Voiceover audio track starting at exact t = 0.000s
  if (data.audioSrc) {
    view.add(<Audio src={data.audioSrc} play={true} />);
  }

  // Sleek top progress bar
  const progressRef = createRef<Rect>();
  view.add(
    <Rect
      ref={progressRef}
      width={0}
      height={6}
      x={-screenW / 2}
      y={-screenH / 2 + 3}
      offsetX={-1}
      fill={THEME.amber}
    />
  );

  // Refs for smooth animated UI
  const headerGroupRef = createRef<Layout>();
  const badgeTextRef = createRef<Txt>();
  const headLine1Ref = createRef<Txt>();
  const headLine2Ref = createRef<Txt>();
  const codeCardRef = createRef<Rect>();
  const filenameRef = createRef<Txt>();
  const langTagRef = createRef<Txt>();
  const codeRef = createRef<Code>();
  const termCardRef = createRef<Rect>();
  const termAccentRef = createRef<Rect>();
  const termLabelRef = createRef<Txt>();
  const termCodeRef = createRef<Code>();
  const captionPillRef = createRef<Rect>();
  const captionRowRef = createRef<Layout>();

  const firstBeat = data.beats[0];
  const [initH1, initH2] = splitHeadline(firstBeat.headline);
  const initCodeSize = computeCodeFontSize(firstBeat.code, isWide);
  const initCodeH = computeCodeCardHeight(firstBeat.code, isWide);
  const initTermSize = computeTerminalFontSize(firstBeat.terminal || ' ', isWide);

  /**
   * Top-anchored vertical flex stack (offsetY = -1):
   * Badge & Headline stay ROCK-SOLID in place while Code Card smoothly glides
   * its height during beat transitions (zero vertical jump/jitter!).
   */
  view.add(
    <Layout
      x={0}
      y={isWide ? -470 : -650}
      offsetY={-1}
      width={cardWidth}
      direction={'column'}
      alignItems={'center'}
      gap={isWide ? 22 : 26}
      layout
    >
      {/* Header Group: Episode Badge + Balanced 2-Line Headline */}
      <Layout
        ref={headerGroupRef}
        direction={'column'}
        alignItems={'center'}
        gap={18}
        width={cardWidth}
        layout
      >
        <Rect
          padding={[9, 24]}
          radius={999}
          fill={'rgba(245, 158, 11, 0.12)'}
          stroke={'rgba(245, 158, 11, 0.55)'}
          lineWidth={1.5}
          alignItems={'center'}
          justifyContent={'center'}
          layout
        >
          <Txt
            ref={badgeTextRef}
            text={firstBeat.badge}
            fontFamily={THEME.fontMono}
            fontSize={21}
            fontWeight={700}
            fill={THEME.amberBright}
            letterSpacing={1.4}
          />
        </Rect>

        {/* Explicit 2-line headline prevents ugly orphan single-word wraps */}
        <Layout
          direction={'column'}
          alignItems={'center'}
          justifyContent={'center'}
          height={isWide ? 122 : 118}
          gap={4}
          width={cardWidth}
          layout
        >
          <Txt
            ref={headLine1Ref}
            text={initH1}
            fontFamily={THEME.fontSans}
            fontSize={isWide ? 52 : 48}
            fontWeight={800}
            lineHeight={56}
            fill={THEME.text}
            textAlign={'center'}
          />
          <Txt
            ref={headLine2Ref}
            text={initH2}
            fontFamily={THEME.fontSans}
            fontSize={isWide ? 52 : 48}
            fontWeight={800}
            lineHeight={56}
            fill={THEME.textSoft}
            textAlign={'center'}
          />
        </Layout>
      </Layout>

      {/* Smoothly-Resizing Code Card */}
      <Rect
        ref={codeCardRef}
        width={cardWidth}
        height={initCodeH}
        radius={20}
        fill={THEME.bgCard}
        stroke={THEME.border}
        lineWidth={1.5}
        direction={'column'}
        layout
        clip
        shadowColor={'rgba(0, 0, 0, 0.45)'}
        shadowBlur={32}
        shadowOffsetY={12}
      >
        {/* Slim Editor Tab Header */}
        <Rect
          width={'100%'}
          height={48}
          fill={THEME.bgHeader}
          padding={[0, 24]}
          alignItems={'center'}
          justifyContent={'space-between'}
          shrink={0}
          layout
        >
          <Txt
            ref={filenameRef}
            text={firstBeat.filename}
            fontFamily={THEME.fontMono}
            fontSize={20}
            fontWeight={600}
            fill={THEME.textSoft}
          />
          <Txt
            ref={langTagRef}
            text={getLangTag(firstBeat.filename)}
            fontFamily={THEME.fontMono}
            fontSize={18}
            fontWeight={700}
            fill={THEME.amber}
          />
        </Rect>

        {/* Left-Aligned Syntax-Highlighted Code */}
        <Layout
          width={'100%'}
          padding={[28, 32]}
          justifyContent={'start'}
          alignItems={'start'}
          grow={1}
          layout
        >
          <Code
            ref={codeRef}
            highlighter={tinocHighlighter}
            fontFamily={THEME.fontMono}
            fontSize={initCodeSize}
            lineHeight={Math.round(initCodeSize * 1.52)}
            code={firstBeat.code}
          />
        </Layout>
      </Rect>

      {/* Authentic Tinoc Terminal Card (<Code> preserves exact spaces & colors!) */}
      <Rect
        ref={termCardRef}
        width={cardWidth}
        radius={16}
        fill={THEME.bgTerminal}
        stroke={THEME.borderSubtle}
        lineWidth={1.5}
        direction={'row'}
        alignItems={'stretch'}
        opacity={0}
        clip
        layout
      >
        <Rect
          ref={termAccentRef}
          width={6}
          alignSelf={'stretch'}
          fill={THEME.emerald}
          shrink={0}
        />
        <Layout
          direction={'column'}
          padding={[16, 24]}
          gap={10}
          grow={1}
          alignItems={'start'}
          layout
        >
          <Txt
            ref={termLabelRef}
            text={'TERMINAL'}
            fontFamily={THEME.fontMono}
            fontSize={15}
            fontWeight={700}
            letterSpacing={1.5}
            fill={THEME.emerald}
          />
          <Code
            ref={termCodeRef}
            highlighter={terminalHighlighter}
            fontFamily={THEME.fontMono}
            fontSize={initTermSize}
            lineHeight={Math.round(initTermSize * 1.46)}
            code={''}
          />
        </Layout>
      </Rect>
    </Layout>
  );

  // Word-by-word active-highlight caption pill in YouTube Shorts safe zone
  view.add(
    <Rect
      ref={captionPillRef}
      x={0}
      y={isWide ? 455 : 495}
      padding={[15, 30]}
      radius={18}
      fill={THEME.bgCaption}
      stroke={THEME.border}
      lineWidth={1.5}
      opacity={0}
      alignItems={'center'}
      justifyContent={'center'}
      layout
    >
      <Layout
        ref={captionRowRef}
        direction={'row'}
        gap={14}
        alignItems={'center'}
        justifyContent={'center'}
        layout
      />
    </Rect>
  );

  /** Exact-clock wait helper: locks every cue to the absolute 60fps scene timeline. */
  function* waitUntilTime(targetSec: number) {
    const delta = targetSec - useThread().time();
    if (delta > 0.004) {
      yield* waitFor(delta);
    }
  }

  /** Zero-drift word-synced caption track. */
  function* runCaptions() {
    if (!data.captions || data.captions.length === 0) {
      return;
    }

    for (const chunk of data.captions) {
      yield* waitUntilTime(chunk.start);

      captionRowRef().removeChildren();
      const wordNodes: Txt[] = [];
      for (const w of chunk.words) {
        const ref = createRef<Txt>();
        captionRowRef().add(
          <Txt
            ref={ref}
            text={w.word}
            fontFamily={THEME.fontSans}
            fontSize={isWide ? 40 : 44}
            fontWeight={800}
            fill={THEME.text}
          />
        );
        wordNodes.push(ref());
      }

      captionPillRef().opacity(1);

      for (let wi = 0; wi < chunk.words.length; wi++) {
        const w = chunk.words[wi];
        yield* waitUntilTime(w.start);
        for (let k = 0; k < wordNodes.length; k++) {
          wordNodes[k].fill(k === wi ? THEME.amberBright : THEME.text);
        }
      }

      yield* waitUntilTime(chunk.end);
    }

    yield* captionPillRef().opacity(0, 0.15);
  }

  /** Smooth beat-by-beat animation track locked to exact audio timestamps. */
  function* runBeats() {
    for (let i = 0; i < data.beats.length; i++) {
      const beat = data.beats[i];
      yield* waitUntilTime(beat.start);

      const [h1, h2] = splitHeadline(beat.headline);
      const nextFontSize = computeCodeFontSize(beat.code, isWide);
      const nextLineHeight = Math.round(nextFontSize * 1.52);
      const nextCardH = computeCodeCardHeight(beat.code, isWide);

      if (i > 0) {
        // 1. Fade out old terminal + header cleanly before morphing
        yield* all(
          headerGroupRef().opacity(0, 0.14, easeOutCubic),
          termCardRef().opacity(0, 0.14, easeOutCubic)
        );

        // Swap header text while invisible
        badgeTextRef().text(beat.badge);
        headLine1Ref().text(h1);
        headLine2Ref().text(h2);
        filenameRef().text(beat.filename);
        langTagRef().text(getLangTag(beat.filename));

        // 2. Smoothly glide code card height + morph code + fade header back in together!
        const morphTime = Math.min(0.5, beat.duration * 0.22);
        yield* all(
          headerGroupRef().opacity(1, 0.24, easeOutCubic),
          codeCardRef().height(nextCardH, morphTime, easeInOutCubic),
          codeRef().fontSize(nextFontSize, morphTime, easeInOutCubic),
          codeRef().lineHeight(nextLineHeight, morphTime, easeInOutCubic),
          codeRef().code(beat.code, morphTime, easeInOutCubic)
        );
      }

      // 3. Smoothly spotlight exact lines for this beat
      if (beat.highlightLines && beat.highlightLines.length > 0) {
        const sel = beat.highlightLines.map((lineNum) => lines(lineNum));
        yield* codeRef().selection(sel, 0.28, easeOutCubic);
      } else {
        yield* codeRef().selection(lines(0, 99), 0.24, easeOutCubic);
      }

      // 4. Smoothly reveal authentic Tinoc terminal output
      if (beat.terminal && beat.terminal.trim().length > 0) {
        const isErr = beat.terminalTone === 'error';
        const isInfo = beat.terminalTone === 'info';
        const toneColor = isErr
          ? THEME.rose
          : isInfo
            ? THEME.cyan
            : THEME.emerald;
        const label = getTerminalLabel(beat.terminal, beat.terminalTone);
        const termSize = computeTerminalFontSize(beat.terminal, isWide);

        termAccentRef().fill(toneColor);
        termLabelRef().fill(toneColor);
        termLabelRef().text(label);
        termCodeRef().fontSize(termSize);
        termCodeRef().lineHeight(Math.round(termSize * 1.46));
        termCodeRef().code(beat.terminal);

        termCardRef().margin([12, 0, 0, 0]);
        yield* all(
          termCardRef().opacity(1, 0.26, easeOutCubic),
          termCardRef().margin([0, 0, 0, 0], 0.26, easeOutCubic)
        );
      } else {
        termCodeRef().code('');
      }
    }

    yield* waitUntilTime(data.totalDuration);
  }

  // Yield one frame before starting parallel tracks so async nodes initialize cleanly
  yield;

  yield* all(
    progressRef().width(screenW, data.totalDuration, linear),
    runBeats(),
    runCaptions()
  );
});
