import { Audio, Code, Layout, Rect, Txt, lines, makeScene2D } from '@revideo/2d';
import {
  all,
  createRef,
  easeOutCubic,
  linear,
  useScene,
  useThread,
  waitFor,
} from '@revideo/core';
import { SAFE_SHORT, THEME } from '../shared/theme';
import { tinocHighlighter } from '../shared/tinocHighlighter';
import type { EpisodeBeat, RenderData } from '../shared/types';
import defaultData from '../../episodes/ep00-meet-tinoc/script.json';
import defaultMeta from '../../episodes/ep00-meet-tinoc/meta.json';

function buildFallbackRenderData(): RenderData {
  let cursor = 0;
  const beats = defaultData.beats.map((b) => {
    const estDur = Math.max(3.0, b.narration.split(/\s+/).length * 0.34);
    const out = {
      ...b,
      start: cursor,
      duration: estDur,
      speech_duration: estDur - 0.16,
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

/** Pick crisp monospace font size so no line ever clips or wraps inside the card. */
function computeCodeFontSize(code: string, isWide: boolean): number {
  const maxLen = Math.max(
    1,
    ...code.split('\n').map((line) => line.length)
  );
  if (isWide) {
    if (maxLen <= 46) return 32;
    if (maxLen <= 56) return 28;
    return 24;
  }
  if (maxLen <= 34) return 30;
  if (maxLen <= 40) return 27;
  if (maxLen <= 46) return 24;
  return 21;
}

/** Pick terminal font size so ASCII carets (^^^^^) never wrap and stay pixel-aligned. */
function computeTerminalFontSize(terminal: string, isWide: boolean): number {
  const maxLen = Math.max(
    1,
    ...terminal.split('\n').map((line) => line.length)
  );
  if (isWide) {
    return maxLen <= 58 ? 24 : 20;
  }
  if (maxLen <= 42) return 23;
  if (maxLen <= 48) return 20;
  if (maxLen <= 54) return 18;
  return 16;
}

export default makeScene2D('shortRunner', function* (view) {
  const rawJson = useScene().variables.get('renderDataJson', '')();
  const data: RenderData = rawJson
    ? (JSON.parse(rawJson) as RenderData)
    : buildFallbackRenderData();

  const isWide = data.meta.format === 'wide';
  const screenW = isWide ? 1920 : 1080;
  const screenH = isWide ? 1080 : 1920;
  const cardWidth = isWide ? 1480 : SAFE_SHORT.contentWidth;

  view.fill(THEME.bg);

  // Voiceover audio track starting at t = 0.000s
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

  // Refs for dynamic UI nodes
  const badgeTextRef = createRef<Txt>();
  const headlineRef = createRef<Txt>();
  const filenameRef = createRef<Txt>();
  const codeRef = createRef<Code>();
  const termCardRef = createRef<Rect>();
  const termAccentRef = createRef<Rect>();
  const termLabelRef = createRef<Txt>();
  const termTextRef = createRef<Txt>();
  const captionPillRef = createRef<Rect>();
  const captionRowRef = createRef<Layout>();

  const firstBeat = data.beats[0];
  const initCodeSize = computeCodeFontSize(firstBeat.code, isWide);

  // Main dead-center vertical flex stack (zero overlapping elements!)
  view.add(
    <Layout
      x={0}
      y={isWide ? -40 : -110}
      width={cardWidth}
      direction={'column'}
      alignItems={'center'}
      gap={isWide ? 24 : 30}
      layout
    >
      {/* Clean Minimal Episode Pill Badge (layout enabled so padding wraps text properly) */}
      <Rect
        padding={[10, 24]}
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
          fontSize={22}
          fontWeight={700}
          fill={THEME.amberBright}
          letterSpacing={1.4}
        />
      </Rect>

      {/* Crisp rats159-style Centered Bold White Headline */}
      <Txt
        ref={headlineRef}
        width={cardWidth}
        textWrap={true}
        textAlign={'center'}
        text={firstBeat.headline}
        fontFamily={THEME.fontSans}
        fontSize={isWide ? 54 : 50}
        fontWeight={800}
        lineHeight={isWide ? 64 : 60}
        fill={THEME.text}
      />

      {/* Clean Minimal Code Card (no distracting traffic-light clutter) */}
      <Rect
        width={cardWidth}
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
            text={'tinoc'}
            fontFamily={THEME.fontMono}
            fontSize={18}
            fontWeight={700}
            fill={THEME.amber}
          />
        </Rect>

        {/* Left-Aligned Syntax-Highlighted Code */}
        <Layout
          width={'100%'}
          padding={[30, 32]}
          justifyContent={'start'}
          alignItems={'start'}
          layout
        >
          <Code
            ref={codeRef}
            highlighter={tinocHighlighter}
            fontFamily={THEME.fontMono}
            fontSize={initCodeSize}
            lineHeight={Math.round(initCodeSize * 1.5)}
            code={firstBeat.code}
          />
        </Layout>
      </Rect>

      {/* Clean Terminal / Compiler Diagnostic Card (flex-stacked below code: never overlaps!) */}
      <Rect
        ref={termCardRef}
        width={cardWidth}
        radius={16}
        fill={THEME.bgTerminal}
        stroke={THEME.borderSubtle}
        lineWidth={1.5}
        direction={'row'}
        opacity={0}
        clip
        layout
      >
        <Rect
          ref={termAccentRef}
          width={6}
          height={'100%'}
          fill={THEME.emerald}
        />
        <Layout
          direction={'column'}
          padding={[18, 24]}
          gap={8}
          grow={1}
          layout
        >
          <Txt
            ref={termLabelRef}
            text={'OUTPUT'}
            fontFamily={THEME.fontMono}
            fontSize={16}
            fontWeight={700}
            letterSpacing={1.4}
            fill={THEME.emerald}
          />
          <Txt
            ref={termTextRef}
            text={''}
            fontFamily={THEME.fontMono}
            fontSize={22}
            lineHeight={32}
            fill={THEME.textSoft}
            textWrap={false}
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
      y={isWide ? 445 : SAFE_SHORT.captionY}
      padding={[16, 30]}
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

  /**
   * Exact-clock wait helper: locks every cue to the absolute scene timeline
   * (`useThread().time()`), eliminating cumulative frame/animation drift!
   */
  function* waitUntilTime(targetSec: number) {
    const delta = targetSec - useThread().time();
    if (delta > 0.004) {
      yield* waitFor(delta);
    }
  }

  /**
   * Zero-drift word-synced caption track:
   * Displays 2-3 word phrases and lights up each exact word in amber
   * at its exact sample-accurate timestamp.
   */
  function* runCaptions() {
    if (!data.captions || data.captions.length === 0) {
      return;
    }

    for (const chunk of data.captions) {
      yield* waitUntilTime(chunk.start);

      // Build word nodes for this phrase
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
            fill={THEME.textSoft}
          />
        );
        wordNodes.push(ref());
      }

      captionPillRef().opacity(1);

      // Highlight each word at its exact start timestamp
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

  /**
   * Zero-drift beat animation track:
   * Every beat starts at its exact `beat.start` timestamp from the audio stream.
   */
  function* runBeats() {
    for (let i = 0; i < data.beats.length; i++) {
      const beat = data.beats[i];
      yield* waitUntilTime(beat.start);

      // Update header & filename
      badgeTextRef().text(beat.badge);
      headlineRef().text(beat.headline);
      filenameRef().text(beat.filename);

      const nextFontSize = computeCodeFontSize(beat.code, isWide);
      const nextLineHeight = Math.round(nextFontSize * 1.5);

      if (i > 0) {
        const morphTime = Math.min(0.38, beat.duration * 0.2);
        yield* all(
          codeRef().fontSize(nextFontSize, morphTime, easeOutCubic),
          codeRef().lineHeight(nextLineHeight, morphTime, easeOutCubic),
          codeRef().code(beat.code, morphTime, easeOutCubic)
        );
      }

      // Highlight exact requested lines (not a contiguous min..max range!)
      if (beat.highlightLines && beat.highlightLines.length > 0) {
        const sel = beat.highlightLines.map((lineNum) => lines(lineNum));
        yield* codeRef().selection(sel, 0.22);
      } else {
        yield* codeRef().selection(lines(0, 99), 0.18);
      }

      // Show or hide terminal / compiler diagnostic card cleanly
      if (beat.terminal && beat.terminal.trim().length > 0) {
        const isErr = beat.terminalTone === 'error';
        const isInfo = beat.terminalTone === 'info';
        const toneColor = isErr
          ? THEME.rose
          : isInfo
            ? THEME.cyan
            : THEME.emerald;
        const label = isErr ? 'COMPILER ERROR' : isInfo ? 'NOTE' : 'OUTPUT';
        const termSize = computeTerminalFontSize(beat.terminal, isWide);

        termAccentRef().fill(toneColor);
        termLabelRef().fill(toneColor);
        termLabelRef().text(label);
        termTextRef().fontSize(termSize);
        termTextRef().lineHeight(Math.round(termSize * 1.48));
        termTextRef().text(beat.terminal);

        yield* termCardRef().opacity(1, 0.2, easeOutCubic);
      } else if (termCardRef().opacity() > 0.05) {
        yield* termCardRef().opacity(0, 0.16);
        termTextRef().text('');
      }
    }

    // Hold cleanly until the exact end of the audio track
    yield* waitUntilTime(data.totalDuration);
  }

  // Run progress bar, beats, and word-synced captions in parallel
  yield* all(
    progressRef().width(screenW, data.totalDuration, linear),
    runBeats(),
    runCaptions()
  );
});
