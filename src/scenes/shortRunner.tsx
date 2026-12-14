import { Audio, Code, Layout, Rect, Txt, lines, makeScene2D } from '@revideo/2d';
import {
  all,
  createRef,
  easeOutCubic,
  linear,
  useScene,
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
      speech_duration: estDur - 0.15,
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

export default makeScene2D('shortRunner', function* (view) {
  const rawJson = useScene().variables.get('renderDataJson', '')();
  const data: RenderData = rawJson
    ? (JSON.parse(rawJson) as RenderData)
    : buildFallbackRenderData();

  const isWide = data.meta.format === 'wide';
  const cardWidth = isWide ? 1480 : SAFE_SHORT.contentWidth;
  const offsetX = isWide ? 0 : SAFE_SHORT.offsetX;

  view.fill(THEME.bg);

  // Subtle ambient gradient accent circles behind the code card
  view.add(
    <>
      <Rect
        width={isWide ? 1920 : 1080}
        height={isWide ? 1080 : 1920}
        fill={THEME.bg}
      />
      <Rect
        width={680}
        height={680}
        radius={340}
        x={offsetX - 240}
        y={-420}
        fill={'rgba(245, 158, 11, 0.08)'}
      />
      <Rect
        width={620}
        height={620}
        radius={310}
        x={offsetX + 260}
        y={320}
        fill={'rgba(34, 211, 238, 0.07)'}
      />
    </>
  );

  // Audio track (voiceover synced to exact beat timestamps)
  if (data.audioSrc) {
    view.add(<Audio src={data.audioSrc} play={true} />);
  }

  // Top progress bar (proven Shorts retention cue)
  const progressRef = createRef<Rect>();
  const screenW = isWide ? 1920 : 1080;
  const screenH = isWide ? 1080 : 1920;
  view.add(
    <Rect
      ref={progressRef}
      width={0}
      height={8}
      x={-screenW / 2}
      y={-screenH / 2 + 4}
      offsetX={-1}
      fill={THEME.amber}
    />
  );

  // Top Badge + Dynamic Headline
  const badgeTextRef = createRef<Txt>();
  const headlineRef = createRef<Txt>();
  const filenameRef = createRef<Txt>();
  const codeRef = createRef<Code>();
  const termBoxRef = createRef<Rect>();
  const termTextRef = createRef<Txt>();
  const captionBoxRef = createRef<Rect>();
  const captionTxtRef = createRef<Txt>();

  const firstBeat = data.beats[0];

  view.add(
    <Layout x={offsetX}>
      {/* Episode Badge */}
      <Rect
        y={isWide ? -445 : SAFE_SHORT.badgeY}
        padding={[12, 26]}
        radius={999}
        fill={'rgba(245, 158, 11, 0.14)'}
        stroke={THEME.amber}
        lineWidth={2}
      >
        <Txt
          ref={badgeTextRef}
          text={firstBeat.badge}
          fontFamily={THEME.fontMono}
          fontSize={24}
          fontWeight={700}
          fill={THEME.amber}
          letterSpacing={1.5}
        />
      </Rect>

      {/* Main Hook Headline */}
      <Txt
        ref={headlineRef}
        y={isWide ? -365 : SAFE_SHORT.headlineY}
        width={cardWidth}
        textWrap={true}
        textAlign={'center'}
        text={firstBeat.headline}
        fontFamily={THEME.fontSans}
        fontSize={isWide ? 54 : 52}
        fontWeight={800}
        lineHeight={62}
        fill={THEME.text}
      />

      {/* Animated Tinoc Code Window */}
      <Rect
        y={isWide ? -20 : SAFE_SHORT.codeCardY}
        width={cardWidth}
        minHeight={isWide ? 470 : 540}
        radius={24}
        fill={THEME.bgCard}
        stroke={THEME.border}
        lineWidth={2}
        direction={'column'}
        layout
        clip
        shadowColor={'rgba(0,0,0,0.55)'}
        shadowBlur={42}
        shadowOffsetY={18}
      >
        {/* Window Titlebar */}
        <Rect
          width={'100%'}
          height={58}
          fill={THEME.bgHeader}
          padding={[0, 24]}
          alignItems={'center'}
          justifyContent={'space-between'}
          layout
        >
          <Layout gap={12} alignItems={'center'} layout>
            <Rect width={14} height={14} radius={7} fill={'#EF4444'} />
            <Rect width={14} height={14} radius={7} fill={'#F59E0B'} />
            <Rect width={14} height={14} radius={7} fill={'#10B981'} />
          </Layout>
          <Txt
            ref={filenameRef}
            text={firstBeat.filename}
            fontFamily={THEME.fontMono}
            fontSize={22}
            fontWeight={600}
            fill={THEME.textMuted}
          />
          <Txt
            text={'tinoc beta-v1.0-p1'}
            fontFamily={THEME.fontMono}
            fontSize={18}
            fill={THEME.amber}
          />
        </Rect>

        {/* Syntax-Highlighted Morphing Code */}
        <Layout padding={[32, 32]} width={'100%'} grow={1} alignItems={'center'} layout>
          <Code
            ref={codeRef}
            highlighter={tinocHighlighter}
            fontFamily={THEME.fontMono}
            fontSize={isWide ? 32 : 28}
            lineHeight={isWide ? 46 : 42}
            code={firstBeat.code}
          />
        </Layout>
      </Rect>

      {/* Animated Terminal / Compiler Diagnostic Box */}
      <Rect
        ref={termBoxRef}
        y={isWide ? 320 : SAFE_SHORT.terminalY}
        width={cardWidth}
        padding={[22, 28]}
        radius={20}
        fill={'#090D14'}
        stroke={THEME.emerald}
        lineWidth={2.5}
        opacity={0}
        scale={0.94}
        layout
      >
        <Txt
          ref={termTextRef}
          text={''}
          fontFamily={THEME.fontMono}
          fontSize={isWide ? 24 : 23}
          lineHeight={34}
          fill={THEME.text}
          textWrap={true}
          width={cardWidth - 56}
        />
      </Rect>

      {/* Bold Word-Synced Captions (Inside YouTube Safe Zone) */}
      <Rect
        ref={captionBoxRef}
        y={isWide ? 450 : SAFE_SHORT.captionY}
        padding={[14, 28]}
        radius={16}
        fill={'rgba(11, 15, 23, 0.88)'}
        stroke={'rgba(245, 158, 11, 0.45)'}
        lineWidth={2}
        opacity={0}
        layout
      >
        <Txt
          ref={captionTxtRef}
          text={''}
          fontFamily={THEME.fontSans}
          fontSize={isWide ? 44 : 48}
          fontWeight={900}
          fill={THEME.amberSoft}
          stroke={'#000000'}
          lineWidth={6}
          strokeFirst={true}
          textAlign={'center'}
        />
      </Rect>
    </Layout>
  );

  // Caption track generator running in parallel with the beat animations
  function* runCaptions() {
    if (!data.captions || data.captions.length === 0) {
      return;
    }
    let now = 0;
    for (const chunk of data.captions) {
      const waitBefore = Math.max(0, chunk.start - now);
      if (waitBefore > 0.005) {
        yield* waitFor(waitBefore);
        now += waitBefore;
      }
      captionTxtRef().text(chunk.text);
      captionBoxRef().opacity(1);
      captionBoxRef().scale(0.92);
      yield* captionBoxRef().scale(1.0, 0.08, easeOutCubic);
      now += 0.08;

      const hold = Math.max(0.05, chunk.end - now);
      yield* waitFor(hold);
      now += hold;
    }
    yield* captionBoxRef().opacity(0, 0.15);
  }

  // Main beat-by-beat animation track locked to exact TTS beat durations
  function* runBeats() {
    for (let i = 0; i < data.beats.length; i++) {
      const beat = data.beats[i];
      const dur = Math.max(0.6, beat.duration);
      let spent = 0;

      // Update header, filename, and morph code smoothly
      badgeTextRef().text(beat.badge);
      headlineRef().text(beat.headline);
      filenameRef().text(beat.filename);

      if (i > 0) {
        const morphTime = Math.min(0.45, dur * 0.25);
        yield* all(
          codeRef().code(beat.code, morphTime, easeOutCubic),
          headlineRef().scale(0.95, 0.08).to(1.0, 0.18, easeOutCubic)
        );
        spent += morphTime;
      }

      // Highlight requested lines (or full code if empty)
      if (beat.highlightLines && beat.highlightLines.length > 0) {
        const minL = Math.min(...beat.highlightLines);
        const maxL = Math.max(...beat.highlightLines);
        yield* codeRef().selection(lines(minL, maxL), 0.25);
        spent += 0.25;
      } else {
        yield* codeRef().selection(lines(0, 99), 0.2);
        spent += 0.2;
      }

      // Show or hide terminal / compiler diagnostic box
      if (beat.terminal && beat.terminal.trim().length > 0) {
        const toneColor =
          beat.terminalTone === 'error'
            ? THEME.rose
            : beat.terminalTone === 'info'
              ? THEME.cyan
              : THEME.emerald;
        termBoxRef().stroke(toneColor);
        termTextRef().text(beat.terminal);
        yield* all(
          termBoxRef().opacity(1, 0.22, easeOutCubic),
          termBoxRef().scale(1.0, 0.22, easeOutCubic)
        );
        spent += 0.22;
      } else if (termBoxRef().opacity() > 0.05) {
        yield* all(
          termBoxRef().opacity(0, 0.18),
          termBoxRef().scale(0.95, 0.18)
        );
        spent += 0.18;
      }

      const remaining = Math.max(0, dur - spent);
      if (remaining > 0) {
        yield* waitFor(remaining);
      }
    }
  }

  // Run progress bar, beat animations, and synced captions in parallel
  yield* all(
    progressRef().width(screenW, data.totalDuration, linear),
    runBeats(),
    runCaptions()
  );
});
