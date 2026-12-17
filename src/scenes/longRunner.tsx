import { Audio, Code, Layout, Rect, Txt, lines, makeScene2D } from '@revideo/2d';
import {
  all,
  chain,
  createRef,
  easeInCubic,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  linear,
  useScene,
  useThread,
  waitFor,
} from '@revideo/core';
import { THEME } from '../shared/theme';
import { tinocHighlighter } from '../shared/tinocHighlighter';
import { terminalHighlighter } from '../shared/terminalHighlighter';
import type { EpisodeBeat, RenderData } from '../shared/types';

const BG = '#141418';
const CARD_BG = '#1B1E26';
const CARD_HEADER = '#222631';
const CARD_BORDER = '#2E3444';

/**
 * Find the exact timestamp (in seconds) when a spoken word matching `pattern`
 * occurs inside `beat.words`, or fall back smoothly to `beat.start + beat.duration * fallbackFrac`.
 */
function wordTime(beat: EpisodeBeat, pattern: string | RegExp, fallbackFrac: number, afterSec = 0): number {
  const words = beat.words || [];
  const rx = typeof pattern === 'string' ? new RegExp(pattern, 'i') : pattern;
  for (const w of words) {
    if (w.start >= afterSec && rx.test(w.word)) {
      return w.start;
    }
  }
  return beat.start + beat.duration * fallbackFrac;
}

/** Smoothly wait until absolute timeline timestamp `targetSec` (never drifts). */
function* waitUntil(targetSec: number) {
  const delta = targetSec - useThread().time();
  if (delta > 0.004) {
    yield* waitFor(delta);
  }
}

/** Build a clean rats159-style floating code card (no dashboard chrome). */
function createCodeCard(
  filename: string,
  code: string,
  opts: {
    width?: number;
    fontSize?: number;
    x?: number;
    y?: number;
    opacity?: number;
    codeRef?: ReturnType<typeof createRef<Code>>;
    fileRef?: ReturnType<typeof createRef<Txt>>;
    cardRef?: ReturnType<typeof createRef<Rect>>;
  } = {}
) {
  const w = opts.width ?? 820;
  const longestCode = Math.max(1, ...code.split('\n').map(l => l.length));
  const fs = Math.min(
    opts.fontSize ?? 24,
    Math.max(15, Math.floor(Math.max(200, w - 56) / (longestCode * 0.62)))
  );
  return (
    <Rect
      ref={opts.cardRef}
      x={opts.x ?? 0}
      y={opts.y ?? 0}
      width={w}
      opacity={opts.opacity ?? 0}
      radius={18}
      fill={CARD_BG}
      stroke={CARD_BORDER}
      lineWidth={1.5}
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
      <Layout width={'100%'} padding={[22, 26]} alignItems={'start'} justifyContent={'start'} layout>
        <Code
          ref={opts.codeRef}
          highlighter={tinocHighlighter}
          fontFamily={THEME.fontMono}
          fontSize={fs}
          lineHeight={Math.round(fs * 1.46)}
          code={code}
        />
      </Layout>
    </Rect>
  );
}

/** Build a clean verbatim tinoc terminal box. */
function createTermCard(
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
  const color = tone === 'error' ? THEME.rose : tone === 'info' ? THEME.cyan : THEME.emerald;
  const w = opts.width ?? 820;
  const longestTerm = Math.max(1, ...terminal.split('\n').map(l => l.length));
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
      <Layout direction={'column'} padding={[16, 22]} gap={8} grow={1} alignItems={'start'} layout>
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

export default makeScene2D('longRunner', function* (view) {
  const rawJson = useScene().variables.get('renderDataJson', '')();
  if (!rawJson) {
    throw new Error('longRunner requires renderDataJson variable');
  }
  const data = JSON.parse(rawJson) as RenderData;
  const beats = data.beats;

  view.fill(BG);

  if (data.audioSrc) {
    view.add(<Audio src={data.audioSrc} play={true} />);
  }

  // Ultra-subtle 3px timeline progress line at very top (rats159-style minimal)
  const progressRef = createRef<Rect>();
  view.add(
    <Rect
      ref={progressRef}
      width={0}
      height={3}
      x={-960}
      y={-538.5}
      offsetX={-1}
      fill={THEME.amber}
    />
  );

  // Reusable rats159-style floating section title (appears center -> glides to top)
  const titleRef = createRef<Txt>();
  view.add(
    <Txt
      ref={titleRef}
      text={''}
      x={0}
      y={0}
      opacity={0}
      fontFamily={THEME.fontSans}
      fontSize={72}
      fontWeight={800}
      fill={THEME.text}
    />
  );

  // Active stage container cleared cleanly between chapters
  const stageRef = createRef<Layout>();
  view.add(<Layout ref={stageRef} x={0} y={0} />);

  function* showChapterTitle(text: string, holdSec = 0.55) {
    titleRef().text(text);
    titleRef().y(0);
    titleRef().scale(0.92);
    titleRef().fontSize(72);
    titleRef().opacity(0);
    yield* all(
      titleRef().opacity(1, 0.32, easeOutCubic),
      titleRef().scale(1, 0.36, easeOutCubic)
    );
    yield* waitFor(holdSec);
    yield* all(
      titleRef().y(-445, 0.5, easeInOutCubic),
      titleRef().fontSize(42, 0.5, easeInOutCubic)
    );
  }

  function* clearStage(fadeDur = 0.28) {
    yield* all(
      stageRef().opacity(0, fadeDur, easeInCubic),
      titleRef().opacity(0, fadeDur, easeInCubic)
    );
    stageRef().removeChildren();
    stageRef().opacity(1);
  }

  function* runFilm() {
    // =========================================================================
    // BEAT 0: THE HOOK — Why C's Type System Lies to You (11 kinetic cues)
    // =========================================================================
    {
      const b = beats[0];
      yield* waitUntil(b.start);

      const codeCardRef = createRef<Rect>();
      const codeRef = createRef<Code>();
      const barWrapRef = createRef<Layout>();
      const barLabelRef = createRef<Txt>();
      const barSizeRef = createRef<Txt>();
      const barFillRef = createRef<Rect>();
      const warnRef = createRef<Rect>();
      const heroTitleRef = createRef<Txt>();
      const heroSubRef = createRef<Txt>();
      const stripRef = createRef<Layout>();

      stageRef().add(
        createCodeCard('main.c', 'int score = 42;', {
          width: 780,
          fontSize: 36,
          y: -40,
          opacity: 0,
          cardRef: codeCardRef,
          codeRef,
        })
      );

      stageRef().add(
        <Layout
          ref={barWrapRef}
          x={0}
          y={135}
          width={780}
          opacity={0}
          direction={'column'}
          gap={12}
          layout
        >
          <Layout direction={'row'} justifyContent={'space-between'} layout>
            <Txt ref={barLabelRef} text={'Linux x64 · int'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={600} fill={THEME.textSoft} />
            <Txt ref={barSizeRef} text={'4 bytes (32 bits)'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={700} fill={THEME.amberBright} />
          </Layout>
          <Rect width={780} height={34} radius={10} fill={'#1F2430'} layout alignItems={'center'}>
            <Rect ref={barFillRef} width={390} height={34} radius={10} fill={THEME.amber} />
          </Rect>
        </Layout>
      );

      stageRef().add(
        <Rect
          ref={warnRef}
          x={0}
          y={255}
          opacity={0}
          padding={[16, 28]}
          radius={14}
          fill={'rgba(244, 63, 94, 0.14)'}
          stroke={'rgba(244, 63, 94, 0.6)'}
          lineWidth={2}
          layout
        >
          <Txt
            text={'C silently wraps 300 -> 44  (zero compiler error!)'}
            fontFamily={THEME.fontMono}
            fontSize={24}
            fontWeight={700}
            fill={THEME.rose}
          />
        </Rect>
      );

      // Cue 1: C code card glides up dead-center
      yield* all(
        codeCardRef().opacity(1, 0.4, easeOutCubic),
        codeCardRef().y(-80, 0.45, easeOutCubic)
      );

      // Cue 2: "four bytes" -> bar appears at 4 B
      yield* waitUntil(wordTime(b, /four/i, 0.11));
      yield* all(
        barWrapRef().opacity(1, 0.35, easeOutCubic),
        barWrapRef().y(110, 0.35, easeOutCubic)
      );

      // Cue 3: "two" -> bar physically shrinks to 2 B in rose!
      yield* waitUntil(wordTime(b, /\btwo\b/i, 0.21));
      barLabelRef().text('16-bit MCU · int');
      barSizeRef().text('2 bytes (16 bits)');
      barSizeRef().fill(THEME.rose);
      yield* all(
        barFillRef().width(195, 0.45, easeInOutCubic),
        barFillRef().fill(THEME.rose, 0.45, easeInOutCubic)
      );

      // Cue 4: "long" -> code morphs in-place to add `long total = 1000;`
      yield* waitUntil(wordTime(b, /\blong\b/i, 0.29));
      yield* all(
        codeRef().fontSize(30, 0.35, easeInOutCubic),
        codeRef().code('int  score = 42;\nlong total = 1000;', 0.4, easeInOutCubic)
      );
      barLabelRef().text('Linux x64 · long');
      barSizeRef().text('8 bytes (64 bits)');
      barSizeRef().fill(THEME.orange);
      yield* all(
        barFillRef().width(780, 0.5, easeInOutCubic),
        barFillRef().fill(THEME.orange, 0.45, easeInOutCubic)
      );

      // Cue 5: "Windows" -> bar snaps back to 4 B!
      yield* waitUntil(wordTime(b, /windows/i, 0.39));
      barLabelRef().text('Windows x64 · long');
      barSizeRef().text('4 bytes (32 bits)!');
      barSizeRef().fill(THEME.rose);
      yield* all(
        barFillRef().width(390, 0.42, easeInOutCubic),
        barFillRef().fill(THEME.rose, 0.42, easeInOutCubic)
      );

      // Cue 6: "cram" / "huge" -> silent overflow line morphs in + rose alert pops
      yield* waitUntil(wordTime(b, /cram|huge|worse/i, 0.49));
      yield* all(
        codeRef().fontSize(26, 0.35, easeInOutCubic),
        codeRef().code('int  score = 42;\nlong total = 1000;\nunsigned char x = 300;', 0.45, easeInOutCubic),
        codeRef().selection(lines(2), 0.35, easeOutCubic)
      );
      yield* all(
        warnRef().opacity(1, 0.35, easeOutBack),
        warnRef().y(235, 0.35, easeOutCubic)
      );

      // Cue 7: "stripping" / "Today" -> C problem sweeps left, Tinoc hero title enters cleanly
      yield* waitUntil(wordTime(b, /today|stripping/i, 0.63));
      yield* all(
        codeCardRef().x(-1400, 0.45, easeInCubic),
        barWrapRef().x(-1400, 0.45, easeInCubic),
        warnRef().x(-1400, 0.45, easeInCubic)
      );

      stageRef().add(
        <Txt
          ref={heroTitleRef}
          text={'How Memory Actually Works'}
          x={0}
          y={-50}
          opacity={0}
          scale={0.92}
          fontFamily={THEME.fontSans}
          fontSize={76}
          fontWeight={800}
          fill={THEME.text}
        />
      );
      stageRef().add(
        <Txt
          ref={heroSubRef}
          text={'Bytes, Types & Raw Bits in Tinoc (C11 Backend)'}
          x={0}
          y={40}
          opacity={0}
          fontFamily={THEME.fontMono}
          fontSize={28}
          fontWeight={600}
          fill={THEME.amberBright}
        />
      );

      yield* all(
        heroTitleRef().opacity(1, 0.4, easeOutCubic),
        heroTitleRef().scale(1, 0.4, easeOutCubic)
      );

      // Cue 8: "Tinoc" -> subtitle + sleek 8-byte RAM strip glide in
      yield* waitUntil(wordTime(b, /tinoc|tinawk/i, 0.76, 22));
      const previewBytes = ['0x48', '0x69', '0x00', '0x2A', '0x00', '0x00', '0x00', '0x01'];
      stageRef().add(
        <Layout ref={stripRef} x={0} y={195} opacity={0} direction={'row'} gap={14} layout>
          {previewBytes.map((hex, idx) => (
            <Rect
              width={118}
              height={78}
              radius={12}
              fill={idx === 3 ? 'rgba(245, 158, 11, 0.18)' : CARD_BG}
              stroke={idx === 3 ? THEME.amberBright : CARD_BORDER}
              lineWidth={idx === 3 ? 2.5 : 1.5}
              alignItems={'center'}
              justifyContent={'center'}
              layout
            >
              <Txt
                text={hex}
                fontFamily={THEME.fontMono}
                fontSize={26}
                fontWeight={700}
                fill={idx === 3 ? THEME.amberBright : THEME.text}
              />
            </Rect>
          ))}
        </Layout>
      );
      yield* all(
        heroSubRef().opacity(1, 0.35, easeOutCubic),
        stripRef().opacity(1, 0.45, easeOutCubic),
        stripRef().y(175, 0.45, easeOutCubic)
      );

      // Cue: "pointers, structs, and memory management" -> 3 crisp pills pop below
      yield* waitUntil(wordTime(b, /pointers|structs/i, 0.88, 28));
      const unlockRow = createRef<Layout>();
      stageRef().add(
        <Layout ref={unlockRow} x={0} y={325} opacity={0} direction={'row'} alignItems={'center'} gap={18} layout>
          <Rect padding={[12, 22]} radius={12} fill={CARD_BG} stroke={THEME.cyan} lineWidth={1.5} layout>
            <Txt text={'Pointers'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.cyan} />
          </Rect>
          <Rect padding={[12, 22]} radius={12} fill={CARD_BG} stroke={THEME.emerald} lineWidth={1.5} layout>
            <Txt text={'Structs'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.emerald} />
          </Rect>
          <Rect padding={[12, 22]} radius={12} fill={CARD_BG} stroke={THEME.amberBright} lineWidth={1.5} layout>
            <Txt text={'Memory Management'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.amberBright} />
          </Rect>
          <Txt text={'-> 10× clearer'} fontFamily={THEME.fontSans} fontSize={24} fontWeight={700} fill={THEME.textSoft} />
        </Layout>
      );
      yield* unlockRow().opacity(1, 0.35, easeOutCubic);
    }

    // =========================================================================
    // BEAT 1: RAM IS ONE BIG ROW OF BYTE BOXES (14 kinetic cues)
    // =========================================================================
    {
      const b = beats[1];
      yield* waitUntil(b.start);
      yield* clearStage(0.24);
      yield* showChapterTitle('Memory Model', 0.35);

      const cellsData = ['0x48', '0x69', '0x00', '0x2A', '0x00', '0x00', '0x00', '0x01'];
      const cellRefs = cellsData.map(() => createRef<Layout>());
      const boxRefs = cellsData.map(() => createRef<Rect>());
      const addrRefs = cellsData.map(() => createRef<Txt>());
      const rowRef = createRef<Layout>();

      stageRef().add(
        <Layout ref={rowRef} x={0} y={-80} direction={'row'} gap={16} layout>
          {cellsData.map((hex, i) => (
            <Layout ref={cellRefs[i]} opacity={0} direction={'column'} alignItems={'center'} gap={10} layout>
              <Txt ref={addrRefs[i]} text={`@${i}`} fontFamily={THEME.fontMono} fontSize={20} fontWeight={600} fill={THEME.textMuted} />
              <Rect
                ref={boxRefs[i]}
                width={156}
                height={118}
                radius={14}
                fill={CARD_BG}
                stroke={CARD_BORDER}
                lineWidth={2}
                alignItems={'center'}
                justifyContent={'center'}
                layout
              >
                <Txt text={hex} fontFamily={THEME.fontMono} fontSize={32} fontWeight={700} fill={THEME.text} />
              </Rect>
            </Layout>
          ))}
        </Layout>
      );

      // Cue 12: Stagger-pop all 8 RAM mailboxes across screen
      yield* all(
        ...cellRefs.map((r, i) => chain(waitFor(i * 0.06), r().opacity(1, 0.25, easeOutCubic)))
      );

      // Cue 13: "address" -> wave-highlight @0..@7 in amber
      yield* waitUntil(wordTime(b, /address/i, 0.14));
      yield* all(
        ...addrRefs.map((r, i) => chain(waitFor(i * 0.07), r().fill(THEME.amberBright, 0.2, easeOutCubic)))
      );

      // Cue 14: "one byte" / "eight bits" -> Box @3 (0x2A) lifts & glows, 8 bit switches unfold underneath
      yield* waitUntil(wordTime(b, /byte|eight/i, 0.25));
      yield* all(
        ...cellRefs.map((r, i) => (i === 3 ? r().y(-22, 0.35, easeOutCubic) : r().opacity(0.32, 0.35, easeOutCubic))),
        boxRefs[3]().stroke(THEME.amberBright, 0.35),
        boxRefs[3]().fill('rgba(245, 158, 11, 0.16)', 0.35)
      );

      const bits = ['0', '0', '1', '0', '1', '0', '1', '0'];
      const weights = ['128', '64', '32', '16', '8', '4', '2', '1'];
      const bitDrawerRef = createRef<Rect>();
      const bitBoxRefs = bits.map(() => createRef<Rect>());
      const bitSumRef = createRef<Txt>();

      stageRef().add(
        <Rect
          ref={bitDrawerRef}
          x={0}
          y={195}
          opacity={0}
          padding={[28, 36]}
          radius={18}
          fill={'#181B24'}
          stroke={THEME.amber}
          lineWidth={2}
          direction={'column'}
          alignItems={'center'}
          gap={18}
          layout
        >
          <Txt
            text={'Address @3 (0x2A)  =  1 Byte  =  8 Bits'}
            fontFamily={THEME.fontMono}
            fontSize={22}
            fontWeight={700}
            fill={THEME.amberBright}
          />
          <Layout direction={'row'} gap={16} layout>
            {bits.map((bit, idx) => (
              <Layout direction={'column'} alignItems={'center'} gap={6} layout>
                <Rect
                  ref={bitBoxRefs[idx]}
                  width={106}
                  height={86}
                  radius={12}
                  fill={'#12151D'}
                  stroke={CARD_BORDER}
                  lineWidth={2}
                  alignItems={'center'}
                  justifyContent={'center'}
                  layout
                >
                  <Txt
                    text={bit}
                    fontFamily={THEME.fontMono}
                    fontSize={40}
                    fontWeight={800}
                    fill={bit === '1' ? THEME.emerald : THEME.textMuted}
                  />
                </Rect>
                <Txt text={weights[idx]} fontFamily={THEME.fontMono} fontSize={18} fill={THEME.textMuted} />
              </Layout>
            ))}
          </Layout>
          <Txt
            ref={bitSumRef}
            text={'32 + 8 + 2 = 42'}
            fontFamily={THEME.fontMono}
            fontSize={24}
            fontWeight={700}
            fill={THEME.emerald}
          />
        </Rect>
      );

      yield* all(
        bitDrawerRef().opacity(1, 0.4, easeOutCubic),
        bitDrawerRef().y(165, 0.4, easeOutCubic)
      );
      // Light up active 1-bits sequentially (indices 2, 4, 6)
      for (const idx of [2, 4, 6]) {
        yield* all(
          bitBoxRefs[idx]().fill('rgba(16, 185, 129, 0.22)', 0.16, easeOutCubic),
          bitBoxRefs[idx]().stroke(THEME.emerald, 0.16, easeOutCubic)
        );
      }

      // Cue 15: "two hundred fifty-six" -> update bottom caption to show 256 patterns
      yield* waitUntil(wordTime(b, /fifty|patterns/i, 0.39, 18));
      bitSumRef().text('00000000 (0)  ..  11111111 (255)   ·   2⁸ = 256 patterns');

      // Cue 16: "groups" / "neighboring" -> collapse drawer, highlight 4 neighboring boxes (@4..@7) as 32-bit int!
      yield* waitUntil(wordTime(b, /groups/i, 0.53, 24));
      yield* all(
        bitDrawerRef().opacity(0, 0.3, easeInCubic),
        cellRefs[3]().y(0, 0.3, easeOutCubic),
        boxRefs[3]().stroke(CARD_BORDER, 0.3),
        boxRefs[3]().fill(CARD_BG, 0.3),
        ...cellRefs.map((r, i) => r().opacity(i >= 4 ? 1 : 0.28, 0.35, easeOutCubic)),
        ...[4, 5, 6, 7].map((i) =>
          all(
            boxRefs[i]().stroke(THEME.cyan, 0.35),
            boxRefs[i]().fill('rgba(56, 189, 248, 0.16)', 0.35)
          )
        )
      );

      const groupLabelRef = createRef<Rect>();
      stageRef().add(
        <Rect
          ref={groupLabelRef}
          x={344}
          y={110}
          opacity={0}
          padding={[16, 36]}
          radius={14}
          fill={'rgba(56, 189, 248, 0.14)'}
          stroke={THEME.cyan}
          lineWidth={2}
          layout
        >
          <Txt text={'4 neighboring bytes  =  1 value (32 bits)'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={700} fill={THEME.cyan} />
        </Rect>
      );
      yield* groupLabelRef().opacity(1, 0.35, easeOutCubic);

      // Cue 17: "no idea" / "same bits" -> clear hallway, show 01000001 branching to 65 / 'A' / float!
      yield* waitUntil(wordTime(b, /idea|sixty/i, 0.63, 32));
      yield* all(rowRef().opacity(0, 0.25), groupLabelRef().opacity(0, 0.25));

      const rawBitsRef = createRef<Rect>();
      const b1Ref = createRef<Rect>();
      const b2Ref = createRef<Rect>();
      const b3Ref = createRef<Rect>();

      stageRef().add(
        <Rect
          ref={rawBitsRef}
          x={0}
          y={-150}
          opacity={0}
          padding={[24, 48]}
          radius={18}
          fill={CARD_BG}
          stroke={THEME.amberBright}
          lineWidth={2}
          layout
        >
          <Txt text={'0 1 0 0 0 0 0 1'} fontFamily={THEME.fontMono} fontSize={54} fontWeight={800} letterSpacing={4} fill={THEME.amberBright} />
        </Rect>
      );
      stageRef().add(
        <Rect ref={b1Ref} x={-460} y={80} opacity={0} width={360} padding={[24, 28]} radius={16} fill={'rgba(16, 185, 129, 0.12)'} stroke={THEME.emerald} lineWidth={2} direction={'column'} gap={8} alignItems={'center'} layout>
          <Txt text={'as u8'} fontFamily={THEME.fontMono} fontSize={20} fill={THEME.textSoft} />
          <Txt text={'65'} fontFamily={THEME.fontMono} fontSize={48} fontWeight={800} fill={THEME.emerald} />
        </Rect>
      );
      stageRef().add(
        <Rect ref={b2Ref} x={0} y={80} opacity={0} width={360} padding={[24, 28]} radius={16} fill={'rgba(56, 189, 248, 0.12)'} stroke={THEME.cyan} lineWidth={2} direction={'column'} gap={8} alignItems={'center'} layout>
          <Txt text={'as char'} fontFamily={THEME.fontMono} fontSize={20} fill={THEME.textSoft} />
          <Txt text={"'A'"} fontFamily={THEME.fontMono} fontSize={48} fontWeight={800} fill={THEME.cyan} />
        </Rect>
      );
      stageRef().add(
        <Rect ref={b3Ref} x={460} y={80} opacity={0} width={360} padding={[24, 28]} radius={16} fill={'rgba(192, 132, 252, 0.12)'} stroke={THEME.violet} lineWidth={2} direction={'column'} gap={8} alignItems={'center'} layout>
          <Txt text={'as f32 byte'} fontFamily={THEME.fontMono} fontSize={20} fill={THEME.textSoft} />
          <Txt text={'float bit'} fontFamily={THEME.fontMono} fontSize={36} fontWeight={800} fill={THEME.violet} />
        </Rect>
      );

      yield* rawBitsRef().opacity(1, 0.3, easeOutCubic);
      yield* b1Ref().opacity(1, 0.25, easeOutCubic);
      yield* b2Ref().opacity(1, 0.25, easeOutCubic);
      yield* b3Ref().opacity(1, 0.25, easeOutCubic);

      // Cue 18: "type" / "compiler" -> prove it in live Tinoc code + real verbatim tinoc[RUN]!
      yield* waitUntil(wordTime(b, /type/i, 0.78, 44));
      yield* all(
        rawBitsRef().opacity(0, 0.25),
        b1Ref().opacity(0, 0.25),
        b2Ref().opacity(0, 0.25),
        b3Ref().opacity(0, 0.25)
      );

      const ramCodeRef = createRef<Rect>();
      const ramTermRef = createRef<Rect>();
      stageRef().add(createCodeCard(b.filename, b.code, { width: 780, fontSize: 22, x: -430, y: 20, cardRef: ramCodeRef }));
      stageRef().add(createTermCard('TINOC RUN', b.terminal || '', 'ok', { width: 780, fontSize: 19, x: 430, y: 20, cardRef: ramTermRef }));

      yield* all(
        ramCodeRef().opacity(1, 0.35, easeOutCubic),
        ramTermRef().opacity(1, 0.45, easeOutCubic)
      );

      // Two exact things a type tells the compiler
      const rule1Ref = createRef<Rect>();
      const rule2Ref = createRef<Rect>();
      stageRef().add(
        <Layout x={0} y={365} direction={'row'} gap={24} layout>
          <Rect ref={rule1Ref} opacity={0} padding={[14, 28]} radius={12} fill={'rgba(56, 189, 248, 0.14)'} stroke={THEME.cyan} lineWidth={1.5} layout>
            <Txt text={'1. How many byte boxes to grab'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.cyan} />
          </Rect>
          <Rect ref={rule2Ref} opacity={0} padding={[14, 28]} radius={12} fill={'rgba(245, 158, 11, 0.14)'} stroke={THEME.amberBright} lineWidth={1.5} layout>
            <Txt text={'2. How to interpret those bits'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.amberBright} />
          </Rect>
        </Layout>
      );
      yield* waitUntil(wordTime(b, /grab/i, 0.88, 48));
      yield* rule1Ref().opacity(1, 0.28, easeOutCubic);
      yield* waitUntil(wordTime(b, /interpret/i, 0.93, 52));
      yield* rule2Ref().opacity(1, 0.28, easeOutCubic);
    }

    // =========================================================================
    // BEAT 2: FIXED-WIDTH TYPES VS C'S GUESSING GAME (12 kinetic cues)
    // =========================================================================
    {
      const b = beats[2];
      yield* waitUntil(b.start);
      yield* clearStage(0.24);
      yield* showChapterTitle('Fixed-Width Types', 0.35);

      const signed = [
        { name: 'i8', size: '1 B', w: 120 },
        { name: 'i16', size: '2 B', w: 200 },
        { name: 'i32', size: '4 B', w: 340 },
        { name: 'i64', size: '8 B', w: 560 },
      ];
      const sRefs = signed.map(() => createRef<Layout>());
      const uRefs = signed.map(() => createRef<Layout>());
      const gridWrapRef = createRef<Layout>();

      stageRef().add(
        <Layout ref={gridWrapRef} x={0} y={-40} direction={'row'} gap={80} layout>
          <Layout direction={'column'} gap={20} layout>
            <Txt text={'SIGNED (negative, 0, positive)'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} fill={THEME.cyan} />
            {signed.map((t, i) => (
              <Layout ref={sRefs[i]} opacity={0} direction={'row'} alignItems={'center'} gap={16} layout>
                <Txt text={t.name} width={70} fontFamily={THEME.fontMono} fontSize={26} fontWeight={700} fill={THEME.text} />
                <Rect width={t.w} height={42} radius={10} fill={i === 2 ? THEME.cyan : 'rgba(56, 189, 248, 0.28)'} stroke={THEME.cyan} lineWidth={1.5} alignItems={'center'} padding={[0, 16]} layout>
                  <Txt text={t.size} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} fill={i === 2 ? '#0B0E14' : THEME.text} />
                </Rect>
              </Layout>
            ))}
          </Layout>
          <Layout direction={'column'} gap={20} layout>
            <Txt text={'UNSIGNED (0 and up · 2× range)'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} fill={THEME.emerald} />
            {signed.map((t, i) => (
              <Layout ref={uRefs[i]} opacity={0} direction={'row'} alignItems={'center'} gap={16} layout>
                <Txt text={t.name.replace('i', 'u')} width={70} fontFamily={THEME.fontMono} fontSize={26} fontWeight={700} fill={THEME.text} />
                <Rect width={t.w} height={42} radius={10} fill={'rgba(16, 185, 129, 0.22)'} stroke={THEME.emerald} lineWidth={1.5} alignItems={'center'} padding={[0, 16]} layout>
                  <Txt text={t.size} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} fill={THEME.emerald} />
                </Rect>
              </Layout>
            ))}
          </Layout>
        </Layout>
      );

      // Cue 20: Signed bars stagger in on "i8"
      yield* waitUntil(wordTime(b, /\bi8\b|signed/i, 0.12));
      for (let i = 0; i < sRefs.length; i++) {
        yield* sRefs[i]().opacity(1, 0.16, easeOutCubic);
      }

      // Cue 20b: "Linux, macOS, Windows, Termux" -> 4-platform invariant badge pops
      yield* waitUntil(wordTime(b, /linux/i, 0.24, 10));
      const platPillRef = createRef<Rect>();
      stageRef().add(
        <Rect ref={platPillRef} x={0} y={245} opacity={0} padding={[12, 28]} radius={12} fill={'rgba(56, 189, 248, 0.14)'} stroke={THEME.cyan} lineWidth={1.5} layout>
          <Txt text={'i32 = ALWAYS 4 bytes  ·  Linux · macOS · Windows · Termux'} fontFamily={THEME.fontMono} fontSize={21} fontWeight={700} fill={THEME.cyan} />
        </Rect>
      );
      yield* platPillRef().opacity(1, 0.3, easeOutCubic);

      // Cue 21: "unsigned" -> unsigned bars stagger in on right
      yield* waitUntil(wordTime(b, /unsigned|\bu8\b|you-8/i, 0.36, 16));
      yield* platPillRef().opacity(0, 0.2);
      for (let i = 0; i < uRefs.length; i++) {
        yield* uRefs[i]().opacity(1, 0.16, easeOutCubic);
      }

      // Cue 22: "minus sign" -> show i8 vs u8 bit-split strip below
      yield* waitUntil(wordTime(b, /minus|double/i, 0.48));
      const bitCompareRef = createRef<Rect>();
      stageRef().add(
        <Rect
          ref={bitCompareRef}
          x={0}
          y={260}
          opacity={0}
          width={1260}
          padding={[24, 32]}
          radius={16}
          fill={CARD_BG}
          stroke={CARD_BORDER}
          lineWidth={1.5}
          direction={'column'}
          gap={16}
          layout
        >
          <Layout direction={'row'} alignItems={'center'} gap={14} layout>
            <Txt text={'i8'} width={56} fontFamily={THEME.fontMono} fontSize={24} fontWeight={800} fill={THEME.rose} />
            <Rect width={130} height={42} radius={8} fill={THEME.rose} alignItems={'center'} justifyContent={'center'} layout>
              <Txt text={'SIGN'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={800} fill={'#FFF'} />
            </Rect>
            <Rect grow={1} height={42} radius={8} fill={'rgba(56, 189, 248, 0.2)'} stroke={THEME.cyan} lineWidth={1.5} alignItems={'center'} justifyContent={'center'} layout>
              <Txt text={'7 value bits  ->  -128 to +127'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} fill={THEME.cyan} />
            </Rect>
          </Layout>
          <Layout direction={'row'} alignItems={'center'} gap={14} layout>
            <Txt text={'u8'} width={56} fontFamily={THEME.fontMono} fontSize={24} fontWeight={800} fill={THEME.emerald} />
            <Rect grow={1} height={42} radius={8} fill={'rgba(16, 185, 129, 0.2)'} stroke={THEME.emerald} lineWidth={1.5} alignItems={'center'} justifyContent={'center'} layout>
              <Txt text={'All 8 bits store value  ->  0 to 255 (2× positive range)'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} fill={THEME.emerald} />
            </Rect>
          </Layout>
        </Rect>
      );
      yield* all(bitCompareRef().opacity(1, 0.35, easeOutCubic), bitCompareRef().y(235, 0.35, easeOutCubic));

      // Cue 23: "pointer" -> usize/isize badge pops
      yield* waitUntil(wordTime(b, /pointer|u-size|usize/i, 0.62));
      const ptrPillRef = createRef<Rect>();
      stageRef().add(
        <Rect ref={ptrPillRef} x={0} y={395} opacity={0} padding={[12, 28]} radius={12} fill={'rgba(245, 158, 11, 0.14)'} stroke={THEME.amber} lineWidth={1.5} layout>
          <Txt text={'usize / isize  =  CPU pointer width (8 bytes on 64-bit)'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.amberBright} />
        </Rect>
      );
      yield* ptrPillRef().opacity(1, 0.3, easeOutCubic);

      // Cue 24: "three hundred" -> grid sweeps left, fail_u8.tnc enters center, then real error[TYPE] slides up!
      yield* waitUntil(wordTime(b, /stuff|three/i, 0.74, 34));
      yield* all(
        gridWrapRef().x(-1800, 0.4, easeInCubic),
        bitCompareRef().opacity(0, 0.25),
        ptrPillRef().opacity(0, 0.25)
      );

      const failCodeRef = createRef<Rect>();
      const failCodeNodeRef = createRef<Code>();
      const failTermRef = createRef<Rect>();

      stageRef().add(createCodeCard(b.filename, b.code, { width: 920, fontSize: 30, y: -120, cardRef: failCodeRef, codeRef: failCodeNodeRef }));
      stageRef().add(createTermCard('TINOC CHECK · COMPILER DIAGNOSTIC', b.terminal || '', 'error', { width: 920, fontSize: 19, y: 205, cardRef: failTermRef }));

      yield* all(
        failCodeRef().opacity(1, 0.35, easeOutCubic),
        failCodeNodeRef().selection(lines(1), 0.35, easeOutCubic)
      );

      // Cue: "C silently wraps it to forty-four" -> red contrast pill pops before Tinoc catches it
      yield* waitUntil(wordTime(b, /wraps|forty/i, 0.80, 38));
      const cWrapPill = createRef<Rect>();
      stageRef().add(
        <Rect ref={cWrapPill} x={0} y={60} opacity={0} padding={[12, 28]} radius={12} fill={'rgba(244, 63, 94, 0.16)'} stroke={THEME.rose} lineWidth={1.5} layout>
          <Txt text={'C silently wraps:  300 % 256  ->  44  (0 errors!)'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.rose} />
        </Rect>
      );
      yield* cWrapPill().opacity(1, 0.28, easeOutCubic);

      yield* waitUntil(wordTime(b, /stops|immediately|mismatch/i, 0.86, 42));
      yield* all(
        cWrapPill().opacity(0, 0.2),
        failTermRef().opacity(1, 0.35, easeOutCubic),
        failTermRef().y(175, 0.35, easeOutCubic)
      );
    }

    // =========================================================================
    // BEAT 3: HEX, BINARY, OCTAL & UNDERSCORES (Complete 8-Stage Kinetic Redesign)
    // =========================================================================
    {
      const b = beats[3];
      yield* waitUntil(b.start);
      yield* clearStage(0.24);
      yield* showChapterTitle('Hex, Binary & Octal', 0.35);

      // Stage 1 (b.start): Base 10 human card enters cleanly
      const base10Ref = createRef<Rect>();
      const rawBinBoxRef = createRef<Rect>();
      stageRef().add(
        <Rect ref={base10Ref} x={0} y={-110} opacity={0} padding={[22, 42]} radius={16} fill={CARD_BG} stroke={CARD_BORDER} lineWidth={1.5} direction={'row'} alignItems={'center'} gap={24} layout>
          <Txt text={'BASE 10'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} letterSpacing={1.4} fill={THEME.textSoft} />
          <Txt text={'255'} fontFamily={THEME.fontMono} fontSize={54} fontWeight={800} fill={THEME.text} />
          <Txt text={'human-friendly'} fontFamily={THEME.fontSans} fontSize={22} fill={THEME.textMuted} />
        </Rect>
      );
      yield* base10Ref().opacity(1, 0.32, easeOutCubic);

      // Stage 2 ("binary"): Raw 32-bit binary pain strip slides in below
      yield* waitUntil(wordTime(b, /binary/i, 0.05));
      stageRef().add(
        <Rect ref={rawBinBoxRef} x={0} y={70} opacity={0} padding={[24, 36]} radius={16} fill={'rgba(244, 63, 94, 0.10)'} stroke={'rgba(244, 63, 94, 0.45)'} lineWidth={1.5} direction={'column'} alignItems={'center'} gap={10} layout>
          <Txt text={'00000000111111111000100000000000'} fontFamily={THEME.fontMono} fontSize={40} fontWeight={700} fill={THEME.text} />
          <Txt text={'32 raw bits in a row  ·  painful to read'} fontFamily={THEME.fontMono} fontSize={19} fontWeight={600} fill={THEME.rose} />
        </Rect>
      );
      yield* rawBinBoxRef().opacity(1, 0.35, easeOutCubic);

      // Stage 3 ("hexadecimal" -> "binary" -> "octal"): 3 literal prefix cards pop sequentially as spoken!
      const prefixRowRef = createRef<Layout>();
      const pHexRef = createRef<Rect>();
      const pBinRef = createRef<Rect>();
      const pOctRef = createRef<Rect>();
      stageRef().add(
        <Layout ref={prefixRowRef} x={0} y={-95} direction={'row'} gap={28} layout>
          <Rect ref={pHexRef} opacity={0} width={450} padding={[26, 28]} radius={18} fill={'rgba(245, 158, 11, 0.12)'} stroke={THEME.amberBright} lineWidth={2} direction={'column'} alignItems={'center'} gap={10} layout>
            <Txt text={'0x  HEXADECIMAL'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={800} letterSpacing={1.2} fill={THEME.amberBright} />
            <Txt text={'0xFF_88_00'} fontFamily={THEME.fontMono} fontSize={40} fontWeight={800} fill={THEME.text} />
            <Txt text={'Base 16  ·  1 digit = 4 bits'} fontFamily={THEME.fontSans} fontSize={20} fill={THEME.textSoft} />
          </Rect>
          <Rect ref={pBinRef} opacity={0} width={450} padding={[26, 28]} radius={18} fill={'rgba(56, 189, 248, 0.12)'} stroke={THEME.cyan} lineWidth={2} direction={'column'} alignItems={'center'} gap={10} layout>
            <Txt text={'0b  BINARY'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={800} letterSpacing={1.2} fill={THEME.cyan} />
            <Txt text={'0b1111_1111'} fontFamily={THEME.fontMono} fontSize={40} fontWeight={800} fill={THEME.text} />
            <Txt text={'Base 2  ·  exact bitmask'} fontFamily={THEME.fontSans} fontSize={20} fill={THEME.textSoft} />
          </Rect>
          <Rect ref={pOctRef} opacity={0} width={450} padding={[26, 28]} radius={18} fill={'rgba(167, 139, 250, 0.12)'} stroke={THEME.violet} lineWidth={2} direction={'column'} alignItems={'center'} gap={10} layout>
            <Txt text={'0o  OCTAL'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={800} letterSpacing={1.2} fill={THEME.violet} />
            <Txt text={'0o377'} fontFamily={THEME.fontMono} fontSize={40} fontWeight={800} fill={THEME.text} />
            <Txt text={'Base 8  ·  Unix permissions'} fontFamily={THEME.fontSans} fontSize={20} fill={THEME.textSoft} />
          </Rect>
        </Layout>
      );

      yield* waitUntil(wordTime(b, /hexadecimal/i, 0.15, 6));
      yield* all(base10Ref().opacity(0, 0.22), rawBinBoxRef().opacity(0, 0.22));
      yield* pHexRef().opacity(1, 0.28, easeOutCubic);

      yield* waitUntil(wordTime(b, /binary/i, 0.20, 9));
      yield* pBinRef().opacity(1, 0.28, easeOutCubic);

      yield* waitUntil(wordTime(b, /octal/i, 0.24, 11));
      yield* pOctRef().opacity(1, 0.28, easeOutCubic);

      // Stage 4 ("four"): 4-bit-per-hex-digit nibble mapping pops below!
      const nibbleRef = createRef<Rect>();
      stageRef().add(
        <Rect ref={nibbleRef} x={0} y={160} opacity={0} width={1180} padding={[24, 34]} radius={18} fill={CARD_BG} stroke={THEME.amberBright} lineWidth={2} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
          <Layout direction={'row'} alignItems={'center'} gap={14} layout>
            <Rect padding={[10, 20]} radius={10} fill={'rgba(245, 158, 11, 0.18)'} stroke={THEME.amberBright} lineWidth={1.5} layout>
              <Txt text={'F  ->  1111'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={800} fill={THEME.amberBright} />
            </Rect>
            <Txt text={'+'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={700} fill={THEME.textMuted} />
            <Rect padding={[10, 20]} radius={10} fill={'rgba(245, 158, 11, 0.18)'} stroke={THEME.amberBright} lineWidth={1.5} layout>
              <Txt text={'F  ->  1111'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={800} fill={THEME.amberBright} />
            </Rect>
          </Layout>
          <Txt text={'=  0xFF  (1 byte · 8 bits)'} fontFamily={THEME.fontMono} fontSize={30} fontWeight={800} fill={THEME.text} />
        </Rect>
      );
      yield* waitUntil(wordTime(b, /four/i, 0.30, 14));
      yield* nibbleRef().opacity(1, 0.32, easeOutCubic);

      // Stage 5 ("orange" / "color"): Clear prefix row & nibble -> RGB 0xFF_88_00 + #FF8800 swatch!
      const hexHeroRef = createRef<Layout>();
      const swatchRef = createRef<Rect>();
      const rgbRowRef = createRef<Layout>();
      const extrasRef = createRef<Layout>();

      yield* waitUntil(wordTime(b, /orange|color/i, 0.40, 20));
      yield* all(prefixRowRef().opacity(0, 0.24), nibbleRef().opacity(0, 0.24));

      stageRef().add(
        <Layout ref={hexHeroRef} x={0} y={-155} opacity={0} direction={'row'} alignItems={'center'} gap={32} layout>
          <Txt text={'0xFF_88_00'} fontFamily={THEME.fontMono} fontSize={72} fontWeight={800} fill={THEME.amberBright} />
          <Rect ref={swatchRef} opacity={0} width={160} height={74} radius={16} fill={'#FF8800'} alignItems={'center'} justifyContent={'center'} layout>
            <Txt text={'#FF8800'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={800} fill={'#121216'} />
          </Rect>
        </Layout>
      );
      stageRef().add(
        <Layout ref={rgbRowRef} x={0} y={30} opacity={0} direction={'row'} gap={24} layout>
          <Rect width={300} padding={[22, 24]} radius={16} fill={'rgba(244, 63, 94, 0.16)'} stroke={THEME.rose} lineWidth={2} direction={'column'} alignItems={'center'} gap={8} layout>
            <Txt text={'0xFF'} fontFamily={THEME.fontMono} fontSize={40} fontWeight={800} fill={THEME.rose} />
            <Txt text={'Red = 255 (1111 1111)'} fontFamily={THEME.fontMono} fontSize={18} fill={THEME.textSoft} />
          </Rect>
          <Rect width={300} padding={[22, 24]} radius={16} fill={'rgba(16, 185, 129, 0.16)'} stroke={THEME.emerald} lineWidth={2} direction={'column'} alignItems={'center'} gap={8} layout>
            <Txt text={'0x88'} fontFamily={THEME.fontMono} fontSize={40} fontWeight={800} fill={THEME.emerald} />
            <Txt text={'Green = 136 (1000 1000)'} fontFamily={THEME.fontMono} fontSize={18} fill={THEME.textSoft} />
          </Rect>
          <Rect width={300} padding={[22, 24]} radius={16} fill={'rgba(56, 189, 248, 0.16)'} stroke={THEME.cyan} lineWidth={2} direction={'column'} alignItems={'center'} gap={8} layout>
            <Txt text={'0x00'} fontFamily={THEME.fontMono} fontSize={40} fontWeight={800} fill={THEME.cyan} />
            <Txt text={'Blue = 0 (0000 0000)'} fontFamily={THEME.fontMono} fontSize={18} fill={THEME.textSoft} />
          </Rect>
        </Layout>
      );
      yield* all(
        hexHeroRef().opacity(1, 0.32, easeOutCubic),
        swatchRef().opacity(1, 0.35, easeOutBack),
        rgbRowRef().opacity(1, 0.35, easeOutCubic)
      );

      // Stage 6 ("underscore"): Readable separators strip pops below
      yield* waitUntil(wordTime(b, /underscore/i, 0.56, 26));
      stageRef().add(
        <Layout ref={extrasRef} x={0} y={235} opacity={0} direction={'row'} gap={24} layout>
          <Rect padding={[18, 28]} radius={14} fill={CARD_BG} stroke={CARD_BORDER} lineWidth={1.5} layout>
            <Txt text={'-1_500_000'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={700} fill={THEME.text} />
          </Rect>
          <Rect padding={[18, 28]} radius={14} fill={CARD_BG} stroke={THEME.cyan} lineWidth={1.5} layout>
            <Txt text={'0b1010_0101  =  165'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={700} fill={THEME.cyan} />
          </Rect>
          <Rect padding={[18, 28]} radius={14} fill={CARD_BG} stroke={THEME.violet} lineWidth={1.5} layout>
            <Txt text={'0o755  =  493'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={700} fill={THEME.violet} />
          </Rect>
        </Layout>
      );
      yield* extrasRef().opacity(1, 0.35, easeOutCubic);

      // Stage 7 ("example" / "literals"): Real listing + verbatim tinoc[RUN] enter!
      yield* waitUntil(wordTime(b, /example|literals/i, 0.75, 36));
      yield* all(
        hexHeroRef().opacity(0, 0.25),
        rgbRowRef().opacity(0, 0.25),
        extrasRef().opacity(0, 0.25)
      );

      const litCodeRef = createRef<Rect>();
      const litCodeNodeRef = createRef<Code>();
      const litTermRef = createRef<Rect>();
      stageRef().add(createCodeCard(b.filename, b.code, { width: 860, fontSize: 17, x: -450, y: -15, cardRef: litCodeRef, codeRef: litCodeNodeRef }));
      stageRef().add(createTermCard('TINOC RUN', b.terminal || '', 'ok', { width: 780, fontSize: 17, x: 440, y: -15, cardRef: litTermRef }));
      yield* all(
        litCodeRef().opacity(1, 0.35, easeOutCubic),
        litCodeNodeRef().selection([lines(4), lines(7, 9)], 0.35, easeOutCubic),
        litTermRef().opacity(1, 0.45, easeOutCubic)
      );

      // Stage 8 ("bases" / "machine"): Convergence banner at bottom
      yield* waitUntil(wordTime(b, /bases|machine/i, 0.86, 42));
      const convPill = createRef<Rect>();
      stageRef().add(
        <Rect ref={convPill} x={0} y={370} opacity={0} padding={[14, 34]} radius={14} fill={'rgba(16, 185, 129, 0.14)'} stroke={THEME.emerald} lineWidth={1.5} layout>
          <Txt text={'255  ==  0xFF  ==  0b1111_1111  ==  0o377   ->   identical machine integer'} fontFamily={THEME.fontMono} fontSize={23} fontWeight={800} fill={THEME.emerald} />
        </Rect>
      );
      yield* convPill().opacity(1, 0.32, easeOutCubic);
    }

    // =========================================================================
    // BEAT 4: let, mut, const (8 kinetic cues)
    // =========================================================================
    {
      const b = beats[4];
      yield* waitUntil(b.start);
      yield* clearStage(0.24);
      yield* showChapterTitle('let, mut, and const', 0.35);

      const cLet = createRef<Rect>();
      const cMut = createRef<Rect>();
      const cConst = createRef<Rect>();
      const cardsRow = createRef<Layout>();

      stageRef().add(
        <Layout ref={cardsRow} x={0} y={-20} direction={'row'} gap={28} layout>
          <Rect ref={cLet} opacity={0} width={470} padding={[28, 30]} radius={18} fill={'rgba(245, 158, 11, 0.10)'} stroke={THEME.amber} lineWidth={2} direction={'column'} gap={12} layout>
            <Txt text={'let'} fontFamily={THEME.fontMono} fontSize={44} fontWeight={800} fill={THEME.amberBright} />
            <Txt text={'Immutable by default.\nSet once, never reassigned.'} fontFamily={THEME.fontSans} fontSize={23} fill={THEME.textSoft} />
          </Rect>
          <Rect ref={cMut} opacity={0} width={470} padding={[28, 30]} radius={18} fill={'rgba(56, 189, 248, 0.10)'} stroke={THEME.cyan} lineWidth={2} direction={'column'} gap={12} layout>
            <Txt text={'mut'} fontFamily={THEME.fontMono} fontSize={44} fontWeight={800} fill={THEME.cyan} />
            <Txt text={'Explicitly mutable.\nOpt-in when state changes.'} fontFamily={THEME.fontSans} fontSize={23} fill={THEME.textSoft} />
          </Rect>
          <Rect ref={cConst} opacity={0} width={470} padding={[28, 30]} radius={18} fill={'rgba(16, 185, 129, 0.10)'} stroke={THEME.emerald} lineWidth={2} direction={'column'} gap={12} layout>
            <Txt text={'const'} fontFamily={THEME.fontMono} fontSize={44} fontWeight={800} fill={THEME.emerald} />
            <Txt text={'Compile-time constant.\nBaked straight into binary.'} fontFamily={THEME.fontSans} fontSize={23} fill={THEME.textSoft} />
          </Rect>
        </Layout>
      );

      yield* waitUntil(wordTime(b, /immutable/i, 0.22));
      yield* cLet().opacity(1, 0.3, easeOutCubic);

      yield* waitUntil(wordTime(b, /mutable/i, 0.42));
      yield* cMut().opacity(1, 0.3, easeOutCubic);

      yield* waitUntil(wordTime(b, /constant/i, 0.65, 11));
      yield* cConst().opacity(1, 0.3, easeOutCubic);

      // Glide cards up & bring in live 01_let_mut_const.tnc + verbatim tinoc[RUN]
      yield* waitUntil(wordTime(b, /baked|binary/i, 0.80));
      yield* all(cardsRow().y(-265, 0.4, easeInOutCubic), cardsRow().scale(0.68, 0.4, easeInOutCubic));

      const lmcCodeRef = createRef<Rect>();
      const lmcTermRef = createRef<Rect>();
      stageRef().add(createCodeCard(b.filename, b.code, { width: 820, fontSize: 20, x: -435, y: 120, cardRef: lmcCodeRef }));
      stageRef().add(createTermCard('TINOC RUN', b.terminal || '', 'ok', { width: 760, fontSize: 19, x: 435, y: 120, cardRef: lmcTermRef }));
      yield* all(lmcCodeRef().opacity(1, 0.35, easeOutCubic), lmcTermRef().opacity(1, 0.42, easeOutCubic));
    }

    // =========================================================================
    // BEAT 5: FAIL MUTATE LET (rats159 code-morph + compiler error box)
    // =========================================================================
    {
      const b = beats[5];
      yield* waitUntil(b.start);
      yield* clearStage(0.22);
      yield* showChapterTitle('Immutability Guard', 0.25);

      const fCodeCard = createRef<Rect>();
      const fCode = createRef<Code>();
      const fTerm = createRef<Rect>();

      stageRef().add(createCodeCard(b.filename, b.code, { width: 980, fontSize: 26, y: -115, cardRef: fCodeCard, codeRef: fCode }));
      stageRef().add(createTermCard('TINOC CHECK · COMPILER DIAGNOSTIC', b.terminal || '', 'error', { width: 980, fontSize: 18, y: 215, cardRef: fTerm }));

      yield* fCodeCard().opacity(1, 0.35, easeOutCubic);

      yield* waitUntil(wordTime(b, /lives/i, 0.16));
      yield* fCode().selection(lines(3, 4), 0.3, easeOutCubic);

      yield* waitUntil(wordTime(b, /stops|check|points/i, 0.35, 5));
      yield* all(fTerm().opacity(1, 0.35, easeOutCubic), fTerm().y(165, 0.35, easeOutCubic));

      // Cue: "switch let to mut" -> quick-fix diff pill pops cleanly at bottom
      yield* waitUntil(wordTime(b, /switch/i, 0.56, 10));
      const fixPill = createRef<Rect>();
      stageRef().add(
        <Rect ref={fixPill} x={0} y={385} opacity={0} padding={[14, 32]} radius={14} fill={CARD_BG} stroke={THEME.emerald} lineWidth={2} direction={'row'} alignItems={'center'} gap={20} layout>
          <Txt text={'- let lives: i32 = 3;'} fontFamily={THEME.fontMono} fontSize={23} fontWeight={700} fill={THEME.rose} />
          <Txt text={'->'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={800} fill={THEME.textMuted} />
          <Txt text={'+ mut lives: i32 = 3;'} fontFamily={THEME.fontMono} fontSize={23} fontWeight={800} fill={THEME.emerald} />
        </Rect>
      );
      yield* fixPill().opacity(1, 0.3, easeOutCubic);

      // Cue: "whenever you see mut" -> highlight line 3 so mut stands out
      yield* waitUntil(wordTime(b, /whenever|eyes/i, 0.78, 15));
      yield* all(
        fCode().selection(lines(3), 0.3, easeOutCubic),
        fixPill().stroke(THEME.amberBright, 0.3)
      );
    }

    // =========================================================================
    // BEAT 6: @size_of & THE 16-BYTE STRING SECRET (13 kinetic cues)
    // =========================================================================
    {
      const b = beats[6];
      yield* waitUntil(b.start);
      yield* clearStage(0.24);
      yield* showChapterTitle('The 16-Byte String Secret', 0.35);

      const qWrap = createRef<Layout>();
      const hiBox = createRef<Rect>();
      const essayBox = createRef<Rect>();
      const qTxt = createRef<Txt>();

      stageRef().add(
        <Layout ref={qWrap} x={0} y={0} direction={'column'} alignItems={'center'} gap={38} layout>
          <Layout direction={'row'} alignItems={'center'} gap={60} layout>
            <Rect ref={hiBox} opacity={0} width={340} height={190} radius={18} fill={CARD_BG} stroke={THEME.cyan} lineWidth={2} direction={'column'} alignItems={'center'} justifyContent={'center'} gap={12} layout>
              <Txt text={'"Hi"'} fontFamily={THEME.fontMono} fontSize={52} fontWeight={800} fill={THEME.cyan} />
              <Txt text={'2 characters'} fontFamily={THEME.fontMono} fontSize={20} fill={THEME.textSoft} />
            </Rect>
            <Txt text={'vs.'} fontFamily={THEME.fontSans} fontSize={40} fontWeight={700} fill={THEME.textMuted} />
            <Rect ref={essayBox} opacity={0} width={520} height={190} radius={18} fill={CARD_BG} stroke={THEME.amberBright} lineWidth={2} direction={'column'} alignItems={'center'} justifyContent={'center'} gap={12} layout>
              <Txt text={'"Lorem ipsum ... (1,000 words)"'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={700} fill={THEME.amberBright} />
              <Txt text={'5,840 bytes of text'} fontFamily={THEME.fontMono} fontSize={20} fill={THEME.textSoft} />
            </Rect>
          </Layout>
          <Txt ref={qTxt} opacity={0} text={'Which `str` takes more space on the stack?'} fontFamily={THEME.fontSans} fontSize={36} fontWeight={700} fill={THEME.text} />
        </Layout>
      );

      yield* hiBox().opacity(1, 0.3, easeOutCubic);
      yield* waitUntil(wordTime(b, /essay|thousand/i, 0.08));
      yield* essayBox().opacity(1, 0.3, easeOutCubic);
      yield* qTxt().opacity(1, 0.3, easeOutCubic);

      // Cue: "size of" -> clear question, show live growing bars + real verbatim tinoc[RUN]
      yield* waitUntil(wordTime(b, /ask|built-in/i, 0.22, 8));
      yield* qWrap().opacity(0, 0.28, easeInCubic);

      const bars = [
        { label: 'bool / char', size: '1 B', w: 50, color: THEME.textSoft },
        { label: 'i32 / f32', size: '4 B', w: 180, color: THEME.cyan },
        { label: 'i64 / f64 / usize', size: '8 B', w: 340, color: THEME.emerald },
        { label: 'str (fat pointer)', size: '16 B', w: 660, color: THEME.amberBright },
      ];
      const barRefs = bars.map(() => createRef<Rect>());
      const barsWrap = createRef<Layout>();
      const sizeTermRef = createRef<Rect>();

      stageRef().add(
        <Layout ref={barsWrap} x={-420} y={10} width={780} direction={'column'} gap={24} layout>
          {bars.map((item, idx) => (
            <Layout direction={'column'} gap={8} layout>
              <Layout direction={'row'} justifyContent={'space-between'} layout>
                <Txt text={item.label} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={item.color} />
                <Txt text={item.size} fontFamily={THEME.fontMono} fontSize={22} fontWeight={800} fill={item.color} />
              </Layout>
              <Rect width={740} height={32} radius={9} fill={'#1F2430'} layout alignItems={'center'}>
                <Rect ref={barRefs[idx]} width={0} height={32} radius={9} fill={item.color} />
              </Rect>
            </Layout>
          ))}
        </Layout>
      );
      stageRef().add(createTermCard('TINOC RUN · 02_sizes_in_memory.tnc', b.terminal || '', 'info', { width: 760, fontSize: 16, x: 440, y: 10, cardRef: sizeTermRef }));

      yield* sizeTermRef().opacity(1, 0.35, easeOutCubic);
      yield* barRefs[0]().width(bars[0].w, 0.32, easeOutCubic);
      yield* waitUntil(wordTime(b, /i32|eye-32/i, 0.36, 15));
      yield* barRefs[1]().width(bars[1].w, 0.32, easeOutCubic);
      yield* waitUntil(wordTime(b, /i64|eye-64/i, 0.41, 18));
      yield* barRefs[2]().width(bars[2].w, 0.32, easeOutCubic);
      yield* waitUntil(wordTime(b, /sixteen/i, 0.47, 22));
      yield* barRefs[3]().width(bars[3].w, 0.38, easeOutCubic);

      // Cue: "Why sixteen" -> reveal C char* scan vs Tinoc 16B Fat Pointer (ptr + len)!
      yield* waitUntil(wordTime(b, /unlike|null/i, 0.56, 25));
      yield* all(barsWrap().opacity(0, 0.28), sizeTermRef().opacity(0, 0.28));

      const cStrRef = createRef<Rect>();
      const fatPtrRef = createRef<Rect>();
      const lenValRef = createRef<Txt>();
      const targetStrRef = createRef<Txt>();

      stageRef().add(
        <Rect ref={cStrRef} x={0} y={-195} opacity={0} width={1180} padding={[22, 32]} radius={16} fill={'rgba(244, 63, 94, 0.10)'} stroke={'rgba(244, 63, 94, 0.5)'} lineWidth={2} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
          <Txt text={'C  char*'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={800} fill={THEME.rose} />
          <Txt text={'[ H ] [ i ] [ \\0 ]   ->   must scan every byte to find length O(n)'} fontFamily={THEME.fontMono} fontSize={24} fill={THEME.textSoft} />
        </Rect>
      );

      stageRef().add(
        <Rect ref={fatPtrRef} x={0} y={95} opacity={0} width={1180} padding={[30, 36]} radius={20} fill={CARD_BG} stroke={THEME.amberBright} lineWidth={2.5} direction={'column'} gap={24} layout>
          <Layout direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
            <Txt text={'Tinoc  str   (ALWAYS 16 BYTES)'} fontFamily={THEME.fontMono} fontSize={26} fontWeight={800} fill={THEME.amberBright} />
            <Txt ref={targetStrRef} text={'pointing to: "Hi"'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={700} fill={THEME.text} />
          </Layout>
          <Layout direction={'row'} gap={20} layout>
            <Rect grow={1} padding={[24, 24]} radius={14} fill={'rgba(56, 189, 248, 0.16)'} stroke={THEME.cyan} lineWidth={2} direction={'column'} alignItems={'center'} gap={6} layout>
              <Txt text={'ptr  (8 bytes)'} fontFamily={THEME.fontMono} fontSize={30} fontWeight={800} fill={THEME.cyan} />
              <Txt text={'address of first byte'} fontFamily={THEME.fontSans} fontSize={20} fill={THEME.textSoft} />
            </Rect>
            <Rect grow={1} padding={[24, 24]} radius={14} fill={'rgba(16, 185, 129, 0.16)'} stroke={THEME.emerald} lineWidth={2} direction={'column'} alignItems={'center'} gap={6} layout>
              <Txt ref={lenValRef} text={'len = 2  (8 bytes)'} fontFamily={THEME.fontMono} fontSize={30} fontWeight={800} fill={THEME.emerald} />
              <Txt text={'O(1) instant length · zero-copy slices'} fontFamily={THEME.fontSans} fontSize={20} fill={THEME.textSoft} />
            </Rect>
          </Layout>
        </Rect>
      );

      yield* cStrRef().opacity(1, 0.35, easeOutCubic);
      yield* waitUntil(wordTime(b, /fat/i, 0.67, 30));
      yield* fatPtrRef().opacity(1, 0.4, easeOutCubic);

      // Cue: "novel" -> target switches to 1,000-word novel, len flips to 5840, str STAYS 16 BYTES!
      yield* waitUntil(wordTime(b, /novel|whole/i, 0.80, 38));
      targetStrRef().text('pointing to: [ 1,000-word novel ... ]');
      lenValRef().text('len = 5840  (8 bytes)');
      yield* fatPtrRef().scale(1.03, 0.18, easeOutCubic);
      yield* fatPtrRef().scale(1.0, 0.18, easeInOutCubic);

      // Cue: "slice substrings with zero memory allocation"
      yield* waitUntil(wordTime(b, /slice|allocation/i, 0.89, 43));
      const slicePill = createRef<Rect>();
      stageRef().add(
        <Rect ref={slicePill} x={0} y={345} opacity={0} padding={[14, 32]} radius={14} fill={'rgba(16, 185, 129, 0.14)'} stroke={THEME.emerald} lineWidth={1.5} layout>
          <Txt text={'slice = text[0..5]   ->   new (ptr, len) view  ·  0 heap allocations'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.emerald} />
        </Rect>
      );
      yield* slicePill().opacity(1, 0.3, easeOutCubic);
    }

    // =========================================================================
    // BEAT 7: @cast vs @bit_cast ON RAW IEEE-754 BITS (12 kinetic cues)
    // =========================================================================
    {
      const b = beats[7];
      yield* waitUntil(b.start);
      yield* clearStage(0.24);
      yield* showChapterTitle('@cast vs. @bit_cast', 0.35);

      const castBox = createRef<Rect>();
      const narrowBox = createRef<Rect>();
      const ieeeWrap = createRef<Rect>();
      const signRef = createRef<Rect>();
      const expRef = createRef<Rect>();
      const mantRef = createRef<Rect>();
      const viewTagRef = createRef<Txt>();
      const u32ResultRef = createRef<Rect>();

      stageRef().add(
        <Rect ref={castBox} x={0} y={-90} opacity={0} width={1160} padding={[28, 36]} radius={18} fill={CARD_BG} stroke={THEME.cyan} lineWidth={2} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
          <Txt text={'@cast(f64, 7) / 2.0'} fontFamily={THEME.fontMono} fontSize={36} fontWeight={800} fill={THEME.cyan} />
          <Txt text={'7 -> 7.0 -> 3.5  (converts value)'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={700} fill={THEME.text} />
        </Rect>
      );
      stageRef().add(
        <Rect ref={narrowBox} x={0} y={60} opacity={0} width={1160} padding={[24, 36]} radius={18} fill={CARD_BG} stroke={THEME.amber} lineWidth={2} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
          <Txt text={'@cast(i32, 3.9)'} fontFamily={THEME.fontMono} fontSize={34} fontWeight={800} fill={THEME.amberBright} />
          <Txt text={'3.9 -> 3  (truncates decimal)'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={700} fill={THEME.textSoft} />
        </Rect>
      );

      yield* waitUntil(wordTime(b, /converts/i, 0.14, 5));
      yield* castBox().opacity(1, 0.35, easeOutCubic);

      yield* waitUntil(wordTime(b, /narrowing/i, 0.32, 13));
      yield* narrowBox().opacity(1, 0.35, easeOutCubic);

      // Cue: "bit cast" -> clear @cast, build 32-bit IEEE-754 register piece-by-piece!
      yield* waitUntil(wordTime(b, /completely/i, 0.48, 20));
      yield* all(castBox().opacity(0, 0.25), narrowBox().opacity(0, 0.25));

      stageRef().add(
        <Rect ref={ieeeWrap} x={0} y={-10} opacity={0} width={1440} padding={[34, 40]} radius={22} fill={CARD_BG} stroke={THEME.amberBright} lineWidth={2.5} direction={'column'} gap={24} layout>
          <Layout direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
            <Txt text={'32 RAW BITS IN RAM  (IEEE-754)'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} letterSpacing={1.4} fill={THEME.amberBright} />
            <Txt ref={viewTagRef} text={'interpreted as:  f32  =  1.0'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={800} fill={THEME.emerald} />
          </Layout>
          <Layout direction={'row'} gap={14} layout>
            <Rect ref={signRef} opacity={0} width={140} height={116} radius={14} fill={'rgba(244, 63, 94, 0.22)'} stroke={THEME.rose} lineWidth={2} direction={'column'} alignItems={'center'} justifyContent={'center'} gap={8} layout>
              <Txt text={'0'} fontFamily={THEME.fontMono} fontSize={42} fontWeight={800} fill={THEME.rose} />
              <Txt text={'SIGN (1)'} fontFamily={THEME.fontMono} fontSize={16} fontWeight={700} fill={THEME.rose} />
            </Rect>
            <Rect ref={expRef} opacity={0} width={370} height={116} radius={14} fill={'rgba(56, 189, 248, 0.20)'} stroke={THEME.cyan} lineWidth={2} direction={'column'} alignItems={'center'} justifyContent={'center'} gap={8} layout>
              <Txt text={'01111111'} fontFamily={THEME.fontMono} fontSize={40} fontWeight={800} fill={THEME.cyan} />
              <Txt text={'EXPONENT (8 bits = 127)'} fontFamily={THEME.fontMono} fontSize={16} fontWeight={700} fill={THEME.cyan} />
            </Rect>
            <Rect ref={mantRef} opacity={0} grow={1} height={116} radius={14} fill={'rgba(16, 185, 129, 0.16)'} stroke={THEME.emerald} lineWidth={2} direction={'column'} alignItems={'center'} justifyContent={'center'} gap={8} layout>
              <Txt text={'00000000000000000000000'} fontFamily={THEME.fontMono} fontSize={32} fontWeight={800} fill={THEME.emerald} />
              <Txt text={'MANTISSA (23 bits = 0)'} fontFamily={THEME.fontMono} fontSize={16} fontWeight={700} fill={THEME.emerald} />
            </Rect>
          </Layout>
          <Rect ref={u32ResultRef} opacity={0} padding={[20, 30]} radius={14} fill={'rgba(245, 158, 11, 0.16)'} stroke={THEME.amberBright} lineWidth={2} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
            <Txt text={'@bit_cast(u32, @cast(f32, 1.0))'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={700} fill={THEME.amberBright} />
            <Txt text={'1,065,353,216'} fontFamily={THEME.fontMono} fontSize={44} fontWeight={800} fill={THEME.text} />
          </Rect>
        </Rect>
      );

      yield* ieeeWrap().opacity(1, 0.3, easeOutCubic);

      yield* waitUntil(wordTime(b, /sign/i, 0.65));
      yield* signRef().opacity(1, 0.25, easeOutCubic);

      yield* waitUntil(wordTime(b, /exponent/i, 0.70));
      yield* expRef().opacity(1, 0.25, easeOutCubic);

      yield* waitUntil(wordTime(b, /mantissa/i, 0.75));
      yield* mantRef().opacity(1, 0.25, easeOutCubic);

      yield* waitUntil(wordTime(b, /reinterpret|billion/i, 0.82));
      viewTagRef().text('reinterpreted as:  u32');
      viewTagRef().fill(THEME.amberBright);
      yield* u32ResultRef().opacity(1, 0.35, easeOutBack);

      // Cue: "Same bytes" -> prove with real verbatim 03_sizes_and_casts.tnc terminal!
      yield* waitUntil(wordTime(b, /bytes|ram/i, 0.91, 42));
      yield* all(ieeeWrap().y(-175, 0.35, easeInOutCubic), ieeeWrap().scale(0.74, 0.35, easeInOutCubic));
      const castTermRef = createRef<Rect>();
      stageRef().add(createTermCard('TINOC RUN · 03_sizes_and_casts.tnc', b.terminal || '', 'ok', { width: 1060, fontSize: 19, y: 230, cardRef: castTermRef }));
      yield* castTermRef().opacity(1, 0.35, easeOutCubic);
    }

    // =========================================================================
    // BEAT 8: 0.1 + 0.2 MONEY TRAP & SEQUEL TEASER (10 kinetic cues)
    // =========================================================================
    {
      const b = beats[8];
      yield* waitUntil(b.start);
      yield* clearStage(0.24);
      yield* showChapterTitle('0.1 + 0.2 != 0.3', 0.3);

      const fCodeCard = createRef<Rect>();
      const fTermCard = createRef<Rect>();
      stageRef().add(createCodeCard(b.filename, b.code, { width: 820, fontSize: 22, x: -435, y: 10, cardRef: fCodeCard }));
      stageRef().add(createTermCard('TINOC RUN', b.terminal || '', 'ok', { width: 780, fontSize: 20, x: 435, y: 10, cardRef: fTermCard }));

      yield* fCodeCard().opacity(1, 0.35, easeOutCubic);

      yield* waitUntil(wordTime(b, /false/i, 0.24));
      yield* fTermCard().opacity(1, 0.35, easeOutCubic);

      // Cue: "money" / "cents" -> float vs integer cents cards pop
      yield* waitUntil(wordTime(b, /money|cents/i, 0.38));
      yield* all(fCodeCard().opacity(0, 0.25), fTermCard().opacity(0, 0.25));

      const badMoney = createRef<Rect>();
      const goodMoney = createRef<Rect>();
      stageRef().add(
        <Rect ref={badMoney} x={-380} y={0} opacity={0} width={640} padding={[32, 36]} radius={20} fill={'rgba(244, 63, 94, 0.12)'} stroke={THEME.rose} lineWidth={2.5} direction={'column'} gap={14} layout>
          <Txt text={'AVOID FOR MONEY'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} fill={THEME.rose} />
          <Txt text={'0.1 + 0.2 == 0.3  ->  false'} fontFamily={THEME.fontMono} fontSize={32} fontWeight={800} fill={THEME.text} />
        </Rect>
      );
      stageRef().add(
        <Rect ref={goodMoney} x={380} y={0} opacity={0} width={640} padding={[32, 36]} radius={20} fill={'rgba(16, 185, 129, 0.12)'} stroke={THEME.emerald} lineWidth={2.5} direction={'column'} gap={14} layout>
          <Txt text={'STORE INTEGER CENTS'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} fill={THEME.emerald} />
          <Txt text={'let price_cents: i64 = 1999;'} fontFamily={THEME.fontMono} fontSize={30} fontWeight={800} fill={THEME.text} />
        </Rect>
      );
      yield* badMoney().opacity(1, 0.3, easeOutCubic);
      yield* goodMoney().opacity(1, 0.35, easeOutCubic);

      // Cue: "free" / "book" -> book link card
      yield* waitUntil(wordTime(b, /exercises|book|free/i, 0.56));
      yield* all(badMoney().opacity(0, 0.25), goodMoney().opacity(0, 0.25), titleRef().opacity(0, 0.25));

      const bookCard = createRef<Rect>();
      stageRef().add(
        <Rect ref={bookCard} x={0} y={-20} opacity={0} padding={[38, 60]} radius={22} fill={CARD_BG} stroke={THEME.amberBright} lineWidth={2} direction={'column'} alignItems={'center'} gap={16} layout>
          <Txt text={'THE TINOC PROGRAMMING BOOK — FREE'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} letterSpacing={1.5} fill={THEME.amberBright} />
          <Txt text={'tinoc-book.vercel.app'} fontFamily={THEME.fontMono} fontSize={48} fontWeight={800} fill={THEME.text} />
          <Txt text={'Read online + Free PDF download in description'} fontFamily={THEME.fontSans} fontSize={24} fill={THEME.textSoft} />
        </Rect>
      );
      yield* bookCard().opacity(1, 0.35, easeOutCubic);

      // Cue: "head-to-head" / "Zig" -> Sequel Cliffhanger: Tinoc vs C vs Zig!
      yield* waitUntil(wordTime(b, /next|zig/i, 0.76, 22));
      yield* bookCard().opacity(0, 0.25);

      const seqWrap = createRef<Layout>();
      const tagRow = createRef<Layout>();
      stageRef().add(
        <Layout ref={seqWrap} x={0} y={0} opacity={0} direction={'column'} alignItems={'center'} gap={32} layout>
          <Txt text={'UP NEXT ON THIS CHANNEL'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} letterSpacing={2} fill={THEME.amberBright} />
          <Layout direction={'row'} alignItems={'center'} gap={32} layout>
            <Rect width={280} height={130} radius={20} fill={'rgba(245, 158, 11, 0.16)'} stroke={THEME.amberBright} lineWidth={2.5} alignItems={'center'} justifyContent={'center'} layout>
              <Txt text={'Tinoc'} fontFamily={THEME.fontSans} fontSize={54} fontWeight={800} fill={THEME.amberBright} />
            </Rect>
            <Txt text={'vs'} fontFamily={THEME.fontSans} fontSize={36} fontWeight={700} fill={THEME.textMuted} />
            <Rect width={240} height={130} radius={20} fill={'rgba(56, 189, 248, 0.14)'} stroke={THEME.cyan} lineWidth={2.5} alignItems={'center'} justifyContent={'center'} layout>
              <Txt text={'C'} fontFamily={THEME.fontSans} fontSize={54} fontWeight={800} fill={THEME.cyan} />
            </Rect>
            <Txt text={'vs'} fontFamily={THEME.fontSans} fontSize={36} fontWeight={700} fill={THEME.textMuted} />
            <Rect width={260} height={130} radius={20} fill={'rgba(16, 185, 129, 0.14)'} stroke={THEME.emerald} lineWidth={2.5} alignItems={'center'} justifyContent={'center'} layout>
              <Txt text={'Zig'} fontFamily={THEME.fontSans} fontSize={54} fontWeight={800} fill={THEME.emerald} />
            </Rect>
          </Layout>
          <Layout ref={tagRow} opacity={0} direction={'row'} gap={18} layout>
            <Rect padding={[12, 24]} radius={12} fill={CARD_BG} stroke={CARD_BORDER} lineWidth={1.5} layout>
              <Txt text={'Real Code'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.textSoft} />
            </Rect>
            <Rect padding={[12, 24]} radius={12} fill={CARD_BG} stroke={CARD_BORDER} lineWidth={1.5} layout>
              <Txt text={'Compile Speed'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.textSoft} />
            </Rect>
            <Rect padding={[12, 24]} radius={12} fill={CARD_BG} stroke={CARD_BORDER} lineWidth={1.5} layout>
              <Txt text={'Memory Ergonomics'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.textSoft} />
            </Rect>
          </Layout>
        </Layout>
      );
      yield* seqWrap().opacity(1, 0.35, easeOutCubic);
      yield* waitUntil(wordTime(b, /compile|subscribe/i, 0.88));
      yield* tagRow().opacity(1, 0.35, easeOutCubic);
    }

    yield* waitUntil(data.totalDuration);
  }

  yield;

  yield* all(
    progressRef().width(1920, data.totalDuration, linear),
    runFilm()
  );
});
