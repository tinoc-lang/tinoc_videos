import { Circle, Code, Layout, Line, Rect, Txt, lines } from '@revideo/2d';
import {
  all,
  chain,
  createRef,
  createSignal,
  easeInCubic,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  linear,
  spawn,
  tween,
  waitFor,
} from '@revideo/core';
import { THEME } from '../../shared/theme';
import {
  CARD_BG,
  CARD_BORDER,
  createCodeCard,
  waitUntil,
  wordTime,
} from '../../shared/components';
import type { EpisodeBeat, RenderData } from '../../shared/types';

export interface SceneHooks {
  stageRef: ReturnType<typeof createRef<Layout>>;
  showChapterTitle: (text: string, holdSec?: number) => Generator<any, void, any>;
  clearStage: (fadeDur?: number) => Generator<any, void, any>;
}

/**
 * Helper: spawns a live word-by-word kinetic subtitle ticker along the bottom edge
 * so viewers get constant, smooth word-synced motion throughout every beat.
 */
function* runKineticTicker(
  beats: EpisodeBeat[],
  container: Layout
) {
  const pillRef = createRef<Rect>();
  const leftTxt = createRef<Txt>();
  const activeTxt = createRef<Txt>();
  const rightTxt = createRef<Txt>();

  container.add(
    <Rect
      ref={pillRef}
      x={0}
      y={482}
      opacity={0}
      padding={[10, 26]}
      radius={999}
      fill={'rgba(22, 25, 34, 0.88)'}
      stroke={'rgba(255, 255, 255, 0.08)'}
      lineWidth={1.5}
      direction={'row'}
      alignItems={'center'}
      gap={10}
      layout
    >
      <Txt ref={leftTxt} text={''} fontFamily={THEME.fontSans} fontSize={24} fontWeight={500} fill={THEME.textMuted} />
      <Txt ref={activeTxt} text={''} fontFamily={THEME.fontSans} fontSize={26} fontWeight={800} fill={THEME.amberBright} />
      <Txt ref={rightTxt} text={''} fontFamily={THEME.fontSans} fontSize={24} fontWeight={500} fill={THEME.textSoft} />
    </Rect>
  );

  const allWords = beats.flatMap((b) => b.words || []);
  if (allWords.length === 0) return;

  yield* waitUntil(Math.max(0, allWords[0].start - 0.05));
  yield* pillRef().opacity(1, 0.25, easeOutCubic);

  for (let i = 0; i < allWords.length; i++) {
    const w = allWords[i];
    yield* waitUntil(w.start);

    const prevSlice = allWords
      .slice(Math.max(0, i - 3), i)
      .map((x) => x.word)
      .join(' ');
    const nextSlice = allWords
      .slice(i + 1, Math.min(allWords.length, i + 4))
      .map((x) => x.word)
      .join(' ');

    leftTxt().text(prevSlice);
    activeTxt().text(w.word);
    rightTxt().text(nextSlice);
    activeTxt().scale(1.1);
    yield* activeTxt().scale(1, 0.09, easeOutCubic);
  }

  yield* waitFor(0.35);
  yield* pillRef().opacity(0, 0.3, easeInCubic);
}

/**
 * Video #1: "Why C++ Failed to Become a 'Better C'"
 * Pure kinetic motion design (zero static slides) · 1080p60 · Word-by-word synced.
 */
export function* runCpp01WhyCppFailed(data: RenderData, hooks: SceneHooks) {
  const { stageRef, showChapterTitle, clearStage } = hooks;
  const beats: EpisodeBeat[] = data.beats;

  // Persistent overlay for word-by-word kinetic caption ticker (never cleared by clearStage)
  const tickerLayer = createRef<Layout>();
  stageRef().parent()?.add(<Layout ref={tickerLayer} x={0} y={0} />);
  spawn(() => runKineticTicker(beats, tickerLayer()));

  // =========================================================================
  // BEAT 0: COLD OPEN — `a = b;` (Live CPU Register Move vs C++ Call-Stack Explosion)
  // =========================================================================
  {
    const b = beats[0];
    yield* waitUntil(b.start);

    const heroCard = createRef<Rect>();
    const scanLine = createRef<Rect>();
    const divider = createRef<Rect>();
    const cGroup = createRef<Layout>();
    const packet = createRef<Rect>();
    const dstVal = createRef<Txt>();
    const cppGroup = createRef<Layout>();
    const stack1 = createRef<Rect>();
    const stack2 = createRef<Rect>();
    const stack3 = createRef<Rect>();
    const stack4 = createRef<Rect>();
    const clueBadge = createRef<Rect>();

    // Hero `a = b;` code card starts dead-center, huge, spring-pops at 0:00
    stageRef().add(
      createCodeCard('assign.c / assign.cpp', 'a = b;', {
        lang: 'cpp',
        width: 580,
        fontSize: 64,
        x: 0,
        y: 0,
        opacity: 0,
        cardRef: heroCard,
      })
    );
    heroCard().scale(0.82);

    yield* all(
      heroCard().opacity(1, 0.24, easeOutCubic),
      heroCard().scale(1, 0.34, easeOutBack)
    );

    // On "C" -> hero glides up, vertical divider draws down, live CPU register copy animates on left
    yield* waitUntil(wordTime(b, /\bC\b|\bCPU\b|\bbytes\b/i, 0.08));

    stageRef().add(
      <Rect ref={divider} x={0} y={80} width={2} height={0} fill={CARD_BORDER} />
    );

    stageRef().add(
      <Layout ref={cGroup} x={-450} y={85} opacity={0} direction={'column'} alignItems={'center'} gap={24} layout>
        <Rect padding={[8, 22]} radius={999} fill={'rgba(16, 185, 129, 0.16)'} stroke={THEME.emerald} lineWidth={2} layout>
          <Txt text={'C  ·  1 CPU INSTRUCTION'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={800} fill={THEME.emerald} />
        </Rect>
        <Rect width={680} padding={[28, 32]} radius={18} fill={CARD_BG} stroke={THEME.emerald} lineWidth={2} direction={'column'} alignItems={'center'} gap={22} layout>
          <Txt text={'mov  eax, ebx'} fontFamily={THEME.fontMono} fontSize={40} fontWeight={800} fill={THEME.emerald} />
          <Layout direction={'row'} alignItems={'center'} gap={60} layout>
            <Rect width={210} height={74} radius={12} fill={'#12161F'} stroke={THEME.cyan} lineWidth={2} alignItems={'center'} justifyContent={'center'} layout>
              <Txt text={'b: 0x002A'} fontFamily={THEME.fontMono} fontSize={26} fontWeight={700} fill={THEME.cyan} />
            </Rect>
            <Txt text={'==>'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={800} fill={THEME.emerald} />
            <Rect width={210} height={74} radius={12} fill={'#12161F'} stroke={THEME.emerald} lineWidth={2} alignItems={'center'} justifyContent={'center'} layout>
              <Txt ref={dstVal} text={'a: 0x0000'} fontFamily={THEME.fontMono} fontSize={26} fontWeight={700} fill={THEME.textMuted} />
            </Rect>
          </Layout>
          <Txt text={'Predictable · Zero allocations · Zero surprises'} fontFamily={THEME.fontSans} fontSize={22} fontWeight={600} fill={THEME.textSoft} />
        </Rect>
      </Layout>
    );

    // Floating byte packet that physically flies from `b` to `a`
    stageRef().add(
      <Rect ref={packet} x={-595} y={138} width={110} height={38} radius={8} opacity={0} fill={THEME.emerald} alignItems={'center'} justifyContent={'center'} layout>
        <Txt text={'0x002A'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={800} fill={'#0B0E14'} />
      </Rect>
    );

    yield* all(
      heroCard().y(-285, 0.42, easeInOutCubic),
      heroCard().scale(0.84, 0.42, easeInOutCubic),
      divider().height(480, 0.42, easeOutCubic),
      cGroup().opacity(1, 0.32, easeOutCubic),
      cGroup().y(65, 0.36, easeOutCubic)
    );

    // Byte packet zooms across into `a`!
    yield* all(
      packet().opacity(1, 0.1),
      packet().x(-305, 0.42, easeInOutCubic)
    );
    dstVal().text('a: 0x002A');
    dstVal().fill(THEME.emerald);
    yield* packet().opacity(0, 0.14);

    // On "C++" / "allocate" -> Right side explodes one call-stack frame per spoken phrase!
    yield* waitUntil(wordTime(b, /C\+\+|allocate|heap/i, 0.27));

    stageRef().add(
      <Layout ref={cppGroup} x={450} y={65} opacity={0} direction={'column'} alignItems={'center'} gap={16} layout>
        <Rect padding={[8, 22]} radius={999} fill={'rgba(244, 63, 94, 0.16)'} stroke={THEME.rose} lineWidth={2} layout>
          <Txt text={'C++  ·  HIDDEN CALL STACK'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={800} fill={THEME.rose} />
        </Rect>
        <Rect ref={stack1} opacity={0} width={680} padding={[16, 24]} radius={14} fill={CARD_BG} stroke={THEME.amber} lineWidth={2} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
          <Txt text={'1. operator=(b) -> malloc()'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={700} fill={THEME.amberBright} />
          <Txt text={'HEAP ALLOC'} fontFamily={THEME.fontMono} fontSize={16} fontWeight={800} fill={THEME.amber} />
        </Rect>
        <Rect ref={stack2} opacity={0} width={680} padding={[16, 24]} radius={14} fill={CARD_BG} stroke={THEME.orange} lineWidth={2} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
          <Txt text={'2. std::mutex::lock()'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={700} fill={THEME.orange} />
          <Txt text={'BLOCKING'} fontFamily={THEME.fontMono} fontSize={16} fontWeight={800} fill={THEME.orange} />
        </Rect>
        <Rect ref={stack3} opacity={0} width={680} padding={[16, 24]} radius={14} fill={CARD_BG} stroke={THEME.violet} lineWidth={2} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
          <Txt text={'3. 100+ lines of hidden logic'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={700} fill={THEME.violet} />
          <Txt text={'INVISIBLE'} fontFamily={THEME.fontMono} fontSize={16} fontWeight={800} fill={THEME.violet} />
        </Rect>
        <Rect ref={stack4} opacity={0} width={680} padding={[18, 24]} radius={14} fill={'rgba(244, 63, 94, 0.20)'} stroke={THEME.rose} lineWidth={2.5} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
          <Txt text={'4. throw std::bad_alloc()'} fontFamily={THEME.fontMono} fontSize={25} fontWeight={800} fill={THEME.rose} />
          <Txt text={'CRASH!'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={800} fill={THEME.rose} />
        </Rect>
      </Layout>
    );

    yield* all(
      cppGroup().opacity(1, 0.22, easeOutCubic),
      stack1().opacity(1, 0.28, easeOutBack)
    );

    yield* waitUntil(wordTime(b, /mutex|lock/i, 0.35));
    yield* stack2().opacity(1, 0.26, easeOutBack);

    yield* waitUntil(wordTime(b, /hundred|hidden|logic/i, 0.42));
    yield* stack3().opacity(1, 0.26, easeOutBack);

    yield* waitUntil(wordTime(b, /throw|exception|crash/i, 0.49));
    yield* all(
      stack4().opacity(1, 0.22, easeOutBack),
      chain(
        cppGroup().x(466, 0.05),
        cppGroup().x(434, 0.05),
        cppGroup().x(458, 0.05),
        cppGroup().x(450, 0.05)
      )
    );

    // On "clue" / "syntax" -> red scan beam sweeps across `a = b;`
    yield* waitUntil(wordTime(b, /clue|syntax|single/i, 0.58));
    stageRef().add(
      <Rect ref={scanLine} x={-220} y={-275} width={6} height={115} opacity={0} fill={THEME.rose} />
    );
    stageRef().add(
      <Rect ref={clueBadge} x={0} y={355} opacity={0} padding={[12, 30]} radius={12} fill={'rgba(244, 63, 94, 0.14)'} stroke={THEME.rose} lineWidth={2} layout>
        <Txt text={'ZERO SYNTAX CLUES AT THE CALL SITE'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={800} fill={THEME.rose} />
      </Rect>
    );
    yield* all(
      scanLine().opacity(0.9, 0.08),
      scanLine().x(220, 0.45, easeInOutCubic),
      clueBadge().opacity(1, 0.3, easeOutCubic)
    );
    yield* scanLine().opacity(0, 0.15);

    // On "Linux" -> Kinetic camera sweep left! 4 real-world pillars slam onto "PLAIN C" base
    yield* waitUntil(wordTime(b, /linux|forty|pitched/i, 0.72));
    yield* all(
      heroCard().x(-1500, 0.38, easeInCubic),
      cGroup().x(-1800, 0.38, easeInCubic),
      cppGroup().x(1800, 0.38, easeInCubic),
      divider().opacity(0, 0.24),
      clueBadge().opacity(0, 0.24)
    );

    const pillars = [
      { name: 'Linux', sub: 'OS Kernel', rx: /linux/i, col: THEME.amberBright },
      { name: 'Git', sub: 'Version Control', rx: /\bgit\b/i, col: THEME.orange },
      { name: 'SQLite', sub: 'Database', rx: /sqlite/i, col: THEME.cyan },
      { name: 'CPython', sub: 'Runtime', rx: /python/i, col: THEME.emerald },
    ];
    const pRefs = pillars.map(() => createRef<Rect>());
    const baseBar = createRef<Rect>();
    const thesisTxt = createRef<Txt>();

    stageRef().add(
      <Layout x={0} y={-90} direction={'row'} gap={28} layout>
        {pillars.map((p, i) => (
          <Rect
            ref={pRefs[i]}
            width={310}
            height={170}
            opacity={0}
            scale={0.78}
            radius={18}
            fill={CARD_BG}
            stroke={p.col}
            lineWidth={2.5}
            direction={'column'}
            alignItems={'center'}
            justifyContent={'center'}
            gap={10}
            layout
          >
            <Txt text={p.name} fontFamily={THEME.fontSans} fontSize={44} fontWeight={800} fill={p.col} />
            <Txt text={p.sub} fontFamily={THEME.fontMono} fontSize={20} fontWeight={600} fill={THEME.textSoft} />
          </Rect>
        ))}
      </Layout>
    );
    stageRef().add(
      <Rect ref={baseBar} x={0} y={85} width={0} height={66} radius={14} fill={'rgba(16, 185, 129, 0.16)'} stroke={THEME.emerald} lineWidth={2.5} alignItems={'center'} justifyContent={'center'} clip layout>
        <Txt text={'ALL BUILT ON PLAIN C'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={800} letterSpacing={3} fill={THEME.emerald} />
      </Rect>
    );
    stageRef().add(
      <Txt ref={thesisTxt} text={'3 ARCHITECTURAL DECISIONS'} x={0} y={235} opacity={0} scale={0.88} fontFamily={THEME.fontSans} fontSize={54} fontWeight={800} fill={THEME.text} />
    );

    for (let i = 0; i < pillars.length; i++) {
      yield* waitUntil(wordTime(b, pillars[i].rx, 0.76 + i * 0.04));
      yield* all(
        pRefs[i]().opacity(1, 0.2, easeOutCubic),
        pRefs[i]().scale(1, 0.26, easeOutBack)
      );
    }
    yield* baseBar().width(1324, 0.36, easeOutCubic);

    yield* waitUntil(wordTime(b, /three|architectural|replace/i, 0.9));
    yield* all(
      thesisTxt().opacity(1, 0.3, easeOutCubic),
      thesisTxt().scale(1, 0.32, easeOutBack)
    );
  }

  // =========================================================================
  // BEAT 1: REASON 1 — HIDDEN CONTROL FLOW (Live Compiler-Injection Beams)
  // =========================================================================
  {
    const b = beats[1];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('1. Hidden Control Flow', 0.28);

    const codeCard = createRef<Rect>();
    const codeRef = createRef<Code>();
    const codeStr = `void process(Buffer a, Buffer b) {\n  Buffer c = a + b;\n  send(c);\n}`;

    stageRef().add(
      createCodeCard('hidden.cpp', codeStr, {
        lang: 'cpp',
        width: 780,
        fontSize: 28,
        x: -440,
        y: -20,
        opacity: 0,
        cardRef: codeCard,
        codeRef,
      })
    );

    const injData = [
      { line: 0, y: -155, label: 'Buffer::Buffer(const Buffer&) ×2', tag: 'HEAP COPY', col: THEME.cyan, rx: /copy|constructor|value/i },
      { line: 1, y: -45, label: 'operator+(a, b) -> new Buffer()', tag: 'OVERLOAD', col: THEME.amberBright, rx: /plus|operator|overload/i },
      { line: 2, y: 65, label: 'implicit Packet(c) conversion', tag: 'SILENT CAST', col: THEME.violet, rx: /mismatched|converts|explicit/i },
      { line: 3, y: 175, label: '~c();  ~b();  ~a();  (RAII)', tag: 'DESTRUCTORS', col: THEME.rose, rx: /closing|brace|destructor|raii/i },
    ];

    const beamRefs = injData.map(() => createRef<Rect>());
    const boxRefs = injData.map(() => createRef<Rect>());

    injData.forEach((item, idx) => {
      stageRef().add(
        <Rect ref={beamRefs[idx]} x={-50} y={item.y} width={0} height={3} offsetX={-1} fill={item.col} />
      );
      stageRef().add(
        <Rect
          ref={boxRefs[idx]}
          x={475}
          y={item.y}
          width={680}
          opacity={0}
          padding={[16, 24]}
          radius={14}
          fill={CARD_BG}
          stroke={item.col}
          lineWidth={2}
          direction={'row'}
          justifyContent={'space-between'}
          alignItems={'center'}
          layout
        >
          <Txt text={item.label} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.text} />
          <Txt text={item.tag} fontFamily={THEME.fontMono} fontSize={15} fontWeight={800} fill={item.col} />
        </Rect>
      );
    });

    yield* all(
      codeCard().opacity(1, 0.35, easeOutCubic),
      codeCard().x(-420, 0.35, easeOutCubic)
    );

    for (let i = 0; i < injData.length; i++) {
      const item = injData[i];
      yield* waitUntil(wordTime(b, item.rx, 0.18 + i * 0.14));
      yield* all(
        codeRef().selection(lines(item.line), 0.24, easeOutCubic),
        beamRefs[i]().width(185, 0.28, easeOutCubic),
        boxRefs[i]().opacity(1, 0.28, easeOutCubic),
        boxRefs[i]().x(460, 0.3, easeOutBack)
      );
    }

    // Trade-off flip: Apps (Emerald) -> Kernels / Drivers / Real-time (Rose spike)
    const tradePill = createRef<Rect>();
    const tradeTitle = createRef<Txt>();
    const tradeBar = createRef<Rect>();

    stageRef().add(
      <Rect
        ref={tradePill}
        x={0}
        y={325}
        width={1360}
        opacity={0}
        padding={[18, 32]}
        radius={16}
        fill={'rgba(16, 185, 129, 0.14)'}
        stroke={THEME.emerald}
        lineWidth={2}
        direction={'row'}
        justifyContent={'space-between'}
        alignItems={'center'}
        layout
      >
        <Txt ref={tradeTitle} text={'APP CODE: Automatic cleanup prevents memory leaks'} fontFamily={THEME.fontSans} fontSize={26} fontWeight={700} fill={THEME.emerald} />
        <Rect width={260} height={18} radius={9} fill={'#12151E'} layout alignItems={'center'}>
          <Rect ref={tradeBar} width={60} height={18} radius={9} fill={THEME.emerald} />
        </Rect>
      </Rect>
    );

    yield* waitUntil(wordTime(b, /application|awesome|leaks/i, 0.68));
    yield* all(
      codeRef().selection(lines(0, 3), 0.25),
      tradePill().opacity(1, 0.3, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /kernel|driver|real-time/i, 0.82));
    tradeTitle().text('KERNELS · DRIVERS · REAL-TIME: Invisible latency spikes');
    tradeTitle().fill(THEME.rose);
    yield* all(
      tradePill().fill('rgba(244, 63, 94, 0.16)', 0.3),
      tradePill().stroke(THEME.rose, 0.3),
      tradeBar().width(250, 0.35, easeOutBack),
      tradeBar().fill(THEME.rose, 0.3)
    );
  }

  // =========================================================================
  // BEAT 2: REASON 2 — HEADER COPY-PASTE TAX (Live Counter + 50-File Grid)
  // =========================================================================
  {
    const b = beats[2];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('2. The Header Copy-Paste Tax', 0.28);

    const incCard = createRef<Rect>();
    const counterBox = createRef<Rect>();
    const lineCount = createSignal(3);
    const totalCount = createSignal(38420);
    const gridWrap = createRef<Layout>();
    const tileRefs: ReturnType<typeof createRef<Rect>>[] = [];

    stageRef().add(
      createCodeCard('main.cpp', '#include <vector>\n#include <string>\n#include <iostream>', {
        lang: 'cpp',
        width: 600,
        fontSize: 30,
        x: 0,
        y: -155,
        opacity: 0,
        cardRef: incCard,
      })
    );

    stageRef().add(
      <Rect
        ref={counterBox}
        x={0}
        y={105}
        width={820}
        opacity={0}
        padding={[28, 42]}
        radius={18}
        fill={CARD_BG}
        stroke={THEME.amberBright}
        lineWidth={2.5}
        direction={'column'}
        alignItems={'center'}
        gap={10}
        layout
      >
        <Txt text={'PREPROCESSED LINES PASTED INTO 1 FILE'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={700} letterSpacing={2} fill={THEME.textSoft} />
        <Txt
          text={() => `${Math.round(lineCount()).toLocaleString()} lines`}
          fontFamily={THEME.fontMono}
          fontSize={74}
          fontWeight={800}
          fill={THEME.amberBright}
        />
      </Rect>
    );

    yield* incCard().opacity(1, 0.3, easeOutCubic);

    // On "pastes" / "thousands" -> counter shoots from 3 -> 38,420 live!
    yield* waitUntil(wordTime(b, /pastes|thousands|vector/i, 0.15));
    yield* counterBox().opacity(1, 0.25, easeOutCubic);
    yield* tween(1.1, (t) => {
      lineCount(3 + (38420 - 3) * easeOutCubic(t));
    });

    // On "fifty" -> Slide top left, spawn 5x10 grid of 50 .cpp files + 1.9M live counter!
    yield* waitUntil(wordTime(b, /fifty|cpp|multiply/i, 0.35));
    yield* all(
      incCard().opacity(0, 0.25),
      counterBox().opacity(0, 0.25)
    );

    const totalBox = createRef<Rect>();
    stageRef().add(
      <Layout ref={gridWrap} x={0} y={-80} opacity={0} direction={'column'} gap={12} layout>
        {Array.from({ length: 5 }).map((_, row) => (
          <Layout direction={'row'} gap={12} layout>
            {Array.from({ length: 10 }).map((__, col) => {
              const r = createRef<Rect>();
              tileRefs.push(r);
              return (
                <Rect
                  ref={r}
                  width={118}
                  height={56}
                  radius={10}
                  fill={CARD_BG}
                  stroke={CARD_BORDER}
                  lineWidth={1.5}
                  alignItems={'center'}
                  justifyContent={'center'}
                  layout
                >
                  <Txt text={`f${row * 10 + col + 1}.cpp`} fontFamily={THEME.fontMono} fontSize={17} fontWeight={600} fill={THEME.textSoft} />
                </Rect>
              );
            })}
          </Layout>
        ))}
      </Layout>
    );

    stageRef().add(
      <Rect
        ref={totalBox}
        x={0}
        y={235}
        opacity={0}
        padding={[22, 48]}
        radius={16}
        fill={'rgba(244, 63, 94, 0.14)'}
        stroke={THEME.rose}
        lineWidth={2.5}
        direction={'row'}
        alignItems={'center'}
        gap={24}
        layout
      >
        <Txt text={'50 TRANSLATION UNITS  ='} fontFamily={THEME.fontMono} fontSize={24} fontWeight={700} fill={THEME.textSoft} />
        <Txt
          text={() => `${Math.round(totalCount()).toLocaleString()}+ lines`}
          fontFamily={THEME.fontMono}
          fontSize={44}
          fontWeight={800}
          fill={THEME.rose}
        />
      </Rect>
    );

    yield* all(
      gridWrap().opacity(1, 0.3, easeOutCubic),
      totalBox().opacity(1, 0.3, easeOutCubic)
    );

    // Wave-flash every .cpp file tile in amber/rose while total ticks to 1,921,000!
    yield* all(
      tween(1.4, (t) => {
        totalCount(38420 + (1921000 - 38420) * easeInOutCubic(t));
      }),
      ...tileRefs.map((r, idx) =>
        chain(
          waitFor(idx * 0.022),
          all(
            r().fill('rgba(244, 63, 94, 0.24)', 0.12),
            r().stroke(THEME.rose, 0.12)
          )
        )
      )
    );

    // On "Modules" -> Compress grid out, show C++20 `import std;` vs fragmented build tools
    yield* waitUntil(wordTime(b, /modules|twenty|20/i, 0.72));
    yield* all(
      gridWrap().opacity(0, 0.28),
      totalBox().opacity(0, 0.28)
    );

    const modCard = createRef<Rect>();
    const toolsRow = createRef<Layout>();
    const t1 = createRef<Rect>();
    const t2 = createRef<Rect>();
    const t3 = createRef<Rect>();

    stageRef().add(
      <Rect ref={modCard} x={0} y={-95} opacity={0} padding={[24, 54]} radius={18} fill={'rgba(16, 185, 129, 0.14)'} stroke={THEME.emerald} lineWidth={2.5} direction={'column'} alignItems={'center'} gap={8} layout>
        <Txt text={'C++20 MODULES'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={800} letterSpacing={2} fill={THEME.emerald} />
        <Txt text={'import std;'} fontFamily={THEME.fontMono} fontSize={48} fontWeight={800} fill={THEME.text} />
      </Rect>
    );

    stageRef().add(
      <Layout ref={toolsRow} x={0} y={135} opacity={0} direction={'row'} gap={44} layout>
        <Rect ref={t1} width={280} height={96} radius={16} fill={CARD_BG} stroke={THEME.rose} lineWidth={2} alignItems={'center'} justifyContent={'center'} layout>
          <Txt text={'CMake'} fontFamily={THEME.fontMono} fontSize={30} fontWeight={700} fill={THEME.rose} />
        </Rect>
        <Rect ref={t2} width={280} height={96} radius={16} fill={CARD_BG} stroke={THEME.amber} lineWidth={2} alignItems={'center'} justifyContent={'center'} layout>
          <Txt text={'Bazel / Make'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={700} fill={THEME.amberBright} />
        </Rect>
        <Rect ref={t3} width={280} height={96} radius={16} fill={CARD_BG} stroke={THEME.violet} lineWidth={2} alignItems={'center'} justifyContent={'center'} layout>
          <Txt text={'3rd-Party Libs'} fontFamily={THEME.fontMono} fontSize={26} fontWeight={700} fill={THEME.violet} />
        </Rect>
      </Layout>
    );

    yield* modCard().opacity(1, 0.3, easeOutBack);
    yield* waitUntil(wordTime(b, /build|aligned|shipping|libraries/i, 0.85));
    yield* all(
      toolsRow().opacity(1, 0.3, easeOutCubic),
      t1().rotation(-4, 0.35, easeOutCubic),
      t2().y(18, 0.35, easeOutCubic),
      t3().rotation(4, 0.35, easeOutCubic)
    );
  }

  // =========================================================================
  // BEAT 3: REASON 3 — NO STABLE ABI (Mangled Collision + extern "C" Bridge)
  // =========================================================================
  {
    const b = beats[3];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('3. No Stable ABI', 0.28);

    const fnPill = createRef<Rect>();
    const gccBox = createRef<Rect>();
    const msvcBox = createRef<Rect>();
    const clashBadge = createRef<Rect>();

    stageRef().add(
      <Rect ref={fnPill} x={0} y={-205} opacity={0} padding={[18, 44]} radius={16} fill={CARD_BG} stroke={CARD_BORDER} lineWidth={2} layout>
        <Txt text={'int add(int a, int b);'} fontFamily={THEME.fontMono} fontSize={38} fontWeight={700} fill={THEME.text} />
      </Rect>
    );

    stageRef().add(
      <Rect ref={gccBox} x={-480} y={20} width={540} opacity={0} padding={[24, 30]} radius={18} fill={CARD_BG} stroke={THEME.cyan} lineWidth={2.5} direction={'column'} alignItems={'center'} gap={10} layout>
        <Txt text={'GCC / Clang (Itanium ABI)'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={700} fill={THEME.cyan} />
        <Txt text={'_Z3addii'} fontFamily={THEME.fontMono} fontSize={44} fontWeight={800} fill={THEME.text} />
      </Rect>
    );

    stageRef().add(
      <Rect ref={msvcBox} x={480} y={20} width={540} opacity={0} padding={[24, 30]} radius={18} fill={CARD_BG} stroke={THEME.violet} lineWidth={2.5} direction={'column'} alignItems={'center'} gap={10} layout>
        <Txt text={'MSVC (Windows ABI)'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={700} fill={THEME.violet} />
        <Txt text={'?add@@YAHHH@Z'} fontFamily={THEME.fontMono} fontSize={40} fontWeight={800} fill={THEME.text} />
      </Rect>
    );

    stageRef().add(
      <Rect ref={clashBadge} x={0} y={20} opacity={0} scale={0.7} padding={[16, 28]} radius={14} fill={THEME.rose} layout>
        <Txt text={'ABI MISMATCH'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={800} fill={'#FFFFFF'} />
      </Rect>
    );

    yield* fnPill().opacity(1, 0.28, easeOutCubic);

    // On "mangled" / "_Z3addii" -> both compiler mangled outputs snap in
    yield* waitUntil(wordTime(b, /mangled|add|_Z3addii|GCC/i, 0.22));
    yield* all(
      gccBox().opacity(1, 0.3, easeOutBack),
      gccBox().x(-370, 0.34, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /MSVC|different/i, 0.36));
    yield* all(
      msvcBox().opacity(1, 0.3, easeOutBack),
      msvcBox().x(370, 0.34, easeOutCubic)
    );

    // On "stop" / "talking" -> They physically collide & recoil with ABI MISMATCH!
    yield* waitUntil(wordTime(b, /stop|talking|binaries|flag/i, 0.48));
    yield* all(
      gccBox().x(-245, 0.18, easeInCubic),
      msvcBox().x(245, 0.18, easeInCubic)
    );
    yield* all(
      clashBadge().opacity(1, 0.12),
      clashBadge().scale(1, 0.2, easeOutBack),
      gccBox().x(-420, 0.28, easeOutCubic),
      msvcBox().x(420, 0.28, easeOutCubic)
    );

    // On "Python" -> Sweep collision up/out, spawn 4 language nodes + emerald extern "C" bridge!
    yield* waitUntil(wordTime(b, /python|call|library/i, 0.62));
    yield* all(
      fnPill().opacity(0, 0.24),
      gccBox().opacity(0, 0.24),
      msvcBox().opacity(0, 0.24),
      clashBadge().opacity(0, 0.24)
    );

    const langs = [
      { name: 'Python', col: THEME.amberBright, rx: /python/i },
      { name: 'Rust', col: THEME.orange, rx: /rust/i },
      { name: 'Zig', col: THEME.cyan, rx: /zig/i },
      { name: 'Go', col: THEME.emerald, rx: /\bgo\b/i },
    ];
    const lRefs = langs.map(() => createRef<Rect>());
    const bridgeBar = createRef<Rect>();

    stageRef().add(
      <Layout x={0} y={-110} direction={'row'} gap={32} layout>
        {langs.map((lg, idx) => (
          <Rect ref={lRefs[idx]} width={260} height={116} opacity={0} scale={0.75} radius={16} fill={CARD_BG} stroke={lg.col} lineWidth={2.5} alignItems={'center'} justifyContent={'center'} layout>
            <Txt text={lg.name} fontFamily={THEME.fontSans} fontSize={36} fontWeight={800} fill={lg.col} />
          </Rect>
        ))}
      </Layout>
    );

    stageRef().add(
      <Rect ref={bridgeBar} x={0} y={115} width={0} height={106} radius={18} fill={'rgba(16, 185, 129, 0.16)'} stroke={THEME.emerald} lineWidth={3} direction={'column'} alignItems={'center'} justifyContent={'center'} gap={4} clip layout>
        <Txt text={'extern "C"'} fontFamily={THEME.fontMono} fontSize={44} fontWeight={800} fill={THEME.emerald} />
        <Txt text={'THE UNIVERSAL BRIDGE OF COMPUTING'} fontFamily={THEME.fontMono} fontSize={17} fontWeight={700} letterSpacing={2} fill={THEME.textSoft} />
      </Rect>
    );

    for (let i = 0; i < langs.length; i++) {
      yield* waitUntil(wordTime(b, langs[i].rx, 0.65 + i * 0.04));
      yield* all(
        lRefs[i]().opacity(1, 0.18, easeOutCubic),
        lRefs[i]().scale(1, 0.22, easeOutBack)
      );
    }

    yield* waitUntil(wordTime(b, /extern|escape|bridge/i, 0.8));
    yield* bridgeBar().width(1140, 0.45, easeOutCubic);
  }

  // =========================================================================
  // BEAT 4: THE RESULT — LANGUAGE OF SUBSETS + GROWING C++26 SPEC BAR
  // =========================================================================
  {
    const b = beats[4];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('A Language of Subsets', 0.28);

    const teams = [
      { org: 'Google', ban: '-fno-exceptions', sub: 'Exceptions OFF', col: THEME.cyan, rx: /google|exceptions/i },
      { org: 'Game Studios', ban: 'Custom STL', sub: 'No std::vector / iostream', col: THEME.amberBright, rx: /game|standard/i },
      { org: 'Embedded', ban: '-fno-rtti', sub: 'No Exceptions · No RTTI', col: THEME.rose, rx: /embedded|rtti/i },
    ];
    const tRefs = teams.map(() => createRef<Rect>());
    const specBar = createRef<Rect>();
    const specPages = createSignal(776);
    const specWrap = createRef<Layout>();
    const cPill = createRef<Rect>();

    stageRef().add(
      <Layout x={0} y={-145} direction={'row'} gap={32} layout>
        {teams.map((tm, idx) => (
          <Rect
            ref={tRefs[idx]}
            width={430}
            height={195}
            opacity={0}
            y={30}
            radius={18}
            fill={CARD_BG}
            stroke={tm.col}
            lineWidth={2.5}
            direction={'column'}
            alignItems={'center'}
            justifyContent={'center'}
            gap={12}
            layout
          >
            <Txt text={tm.org} fontFamily={THEME.fontSans} fontSize={36} fontWeight={800} fill={THEME.text} />
            <Rect padding={[8, 18]} radius={10} fill={'rgba(244, 63, 94, 0.16)'} stroke={THEME.rose} lineWidth={1.5} layout>
              <Txt text={tm.ban} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.rose} />
            </Rect>
            <Txt text={tm.sub} fontFamily={THEME.fontMono} fontSize={18} fill={THEME.textSoft} />
          </Rect>
        ))}
      </Layout>
    );

    stageRef().add(
      <Layout ref={specWrap} x={0} y={115} width={1350} opacity={0} direction={'column'} gap={14} layout>
        <Layout direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
          <Txt text={'ISO C++ SPECIFICATION  (C++98 -> C++26: Reflection · Contracts)'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.amberBright} />
          <Txt
            text={() => `${Math.round(specPages()).toLocaleString()}+ pages`}
            fontFamily={THEME.fontMono}
            fontSize={30}
            fontWeight={800}
            fill={THEME.rose}
          />
        </Layout>
        <Rect width={1350} height={40} radius={12} fill={'#1B1F2A'} layout alignItems={'center'}>
          <Rect ref={specBar} width={450} height={40} radius={12} fill={THEME.amber} />
        </Rect>
      </Layout>
    );

    stageRef().add(
      <Rect ref={cPill} x={0} y={265} opacity={0} padding={[16, 36]} radius={14} fill={'rgba(16, 185, 129, 0.15)'} stroke={THEME.emerald} lineWidth={2} layout>
        <Txt text={'Plain C:  1 small language you can hold in your head'} fontFamily={THEME.fontSans} fontSize={28} fontWeight={700} fill={THEME.emerald} />
      </Rect>
    );

    for (let i = 0; i < teams.length; i++) {
      yield* waitUntil(wordTime(b, teams[i].rx, 0.14 + i * 0.14));
      yield* all(
        tRefs[i]().opacity(1, 0.28, easeOutCubic),
        tRefs[i]().y(0, 0.3, easeOutBack)
      );
    }

    yield* waitUntil(wordTime(b, /26|twenty-six|reflection|contracts|growing/i, 0.56));
    yield* specWrap().opacity(1, 0.28, easeOutCubic);
    yield* all(
      specBar().width(1350, 1.0, easeInOutCubic),
      specBar().fill(THEME.rose, 1.0),
      tween(1.0, (t) => {
        specPages(776 + (2100 - 776) * easeInOutCubic(t));
      })
    );

    yield* waitUntil(wordTime(b, /small|head|dialect/i, 0.82));
    yield* cPill().opacity(1, 0.32, easeOutBack);
  }

  // =========================================================================
  // BEAT 5: FAIR STEELMAN + END-SCREEN KINETIC BRIDGE (YouTube Safe Zones)
  // =========================================================================
  {
    const b = beats[5];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);

    const steelWrap = createRef<Layout>();
    stageRef().add(
      <Layout ref={steelWrap} x={0} y={0} opacity={0} direction={'column'} alignItems={'center'} gap={28} layout>
        <Txt text={'C++ STILL DOMINATES WHERE IT MATTERS'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} letterSpacing={2} fill={THEME.emerald} />
        <Layout direction={'row'} gap={28} layout>
          {['Browsers', 'Game Engines', 'Trading Systems'].map((label) => (
            <Rect padding={[18, 34]} radius={16} fill={CARD_BG} stroke={THEME.emerald} lineWidth={2} layout>
              <Txt text={label} fontFamily={THEME.fontSans} fontSize={32} fontWeight={800} fill={THEME.text} />
            </Rect>
          ))}
        </Layout>
        <Txt text={'...it just stopped being a "better C" a long time ago.'} fontFamily={THEME.fontSans} fontSize={32} fontWeight={600} fill={THEME.textSoft} />
      </Layout>
    );

    yield* steelWrap().opacity(1, 0.32, easeOutCubic);

    // On "Next" / "Python" / "regex" -> Transition to YouTube End-Screen Safe-Zone Kinetic Teaser
    yield* waitUntil(wordTime(b, /next|python|regex|watch/i, 0.52));
    yield* steelWrap().opacity(0, 0.25, easeInCubic);

    const nextCard = createRef<Rect>();
    const cpuFill = createRef<Rect>();
    const cpuLabel = createRef<Txt>();
    const subRing = createRef<Circle>();

    // Left: 620x350 YouTube Video End-Screen Safe Zone
    stageRef().add(
      <Rect
        ref={nextCard}
        x={-360}
        y={-20}
        width={620}
        height={350}
        opacity={0}
        radius={22}
        fill={CARD_BG}
        stroke={THEME.rose}
        lineWidth={3}
        direction={'column'}
        alignItems={'center'}
        justifyContent={'center'}
        gap={22}
        padding={[24, 32]}
        layout
      >
        <Txt text={'WATCH NEXT  ·  PYTHON ReDoS'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={800} letterSpacing={2} fill={THEME.amberBright} />
        <Txt text={"re.match(r'(a+)+$', 'a'*30+'!')"} fontFamily={THEME.fontMono} fontSize={26} fontWeight={700} fill={THEME.text} />
        <Layout width={520} direction={'column'} gap={8} layout>
          <Layout direction={'row'} justifyContent={'space-between'} layout>
            <Txt text={'SERVER CPU'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={700} fill={THEME.textSoft} />
            <Txt ref={cpuLabel} text={'12%'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={800} fill={THEME.emerald} />
          </Layout>
          <Rect width={520} height={24} radius={12} fill={'#12151E'} layout alignItems={'center'}>
            <Rect ref={cpuFill} width={62} height={24} radius={12} fill={THEME.emerald} />
          </Rect>
        </Layout>
      </Rect>
    );

    // Right: 296x296 YouTube Subscribe Circle Safe Zone
    stageRef().add(
      <Circle
        ref={subRing}
        x={440}
        y={-20}
        size={296}
        opacity={0}
        fill={'rgba(245, 158, 11, 0.08)'}
        stroke={THEME.amberBright}
        lineWidth={3}
        lineDash={[12, 10]}
      />
    );

    yield* all(
      nextCard().opacity(1, 0.32, easeOutBack),
      subRing().opacity(1, 0.32, easeOutCubic)
    );

    // CPU redlines to 100% and jolts!
    cpuLabel().text('100% FROZEN');
    cpuLabel().fill(THEME.rose);
    yield* all(
      cpuFill().width(520, 0.55, easeInCubic),
      cpuFill().fill(THEME.rose, 0.45),
      subRing().rotation(360, Math.max(2, data.totalDuration - b.start - 1.5), linear)
    );
  }

  yield* waitUntil(data.totalDuration);
}
