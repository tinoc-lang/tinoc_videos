import { Code, Layout, Rect, Txt, lines } from '@revideo/2d';
import {
  all,
  chain,
  createRef,
  easeInCubic,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  waitFor,
} from '@revideo/core';
import { THEME } from '../../shared/theme';
import {
  CARD_BG,
  CARD_BORDER,
  createCodeCard,
  createTermCard,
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
 * Video #1: "Why C++ Failed to Become a 'Better C'"
 * <= 4 minutes · 1080p60 · Zero-fluff mechanical & visual breakdown.
 */
export function* runCpp01WhyCppFailed(data: RenderData, hooks: SceneHooks) {
  const { stageRef, showChapterTitle, clearStage } = hooks;
  const beats: EpisodeBeat[] = data.beats;

  // =========================================================================
  // BEAT 0: THE HOOK — `a = b;` (1 MOV in C vs Hidden Explosion in C++)
  // =========================================================================
  {
    const b = beats[0];
    yield* waitUntil(b.start);

    const heroCard = createRef<Rect>();
    const cPanel = createRef<Rect>();
    const cppPanel = createRef<Rect>();
    const boom1 = createRef<Rect>();
    const boom2 = createRef<Rect>();
    const boom3 = createRef<Rect>();
    const verdictBar = createRef<Rect>();

    stageRef().add(
      createCodeCard('assign.c / assign.cpp', 'a = b;', {
        lang: 'cpp',
        width: 560,
        fontSize: 52,
        x: 0,
        y: -250,
        opacity: 0,
        cardRef: heroCard,
      })
    );

    stageRef().add(
      <Rect
        ref={cPanel}
        x={-430}
        y={90}
        width={760}
        opacity={0}
        padding={[28, 32]}
        radius={18}
        fill={'rgba(16, 185, 129, 0.09)'}
        stroke={THEME.emerald}
        lineWidth={2}
        direction={'column'}
        gap={16}
        layout
      >
        <Txt
          text={'IN C  ·  WHAT YOU SEE IS WHAT RUNS'}
          fontFamily={THEME.fontMono}
          fontSize={18}
          fontWeight={800}
          letterSpacing={1.4}
          fill={THEME.emerald}
        />
        <Txt
          text={'mov  rax, QWORD PTR [rbp-16]\nmov  QWORD PTR [rbp-8], rax'}
          fontFamily={THEME.fontMono}
          fontSize={24}
          fontWeight={700}
          fill={THEME.text}
        />
        <Txt
          text={'Zero allocations · Zero exceptions · 2 CPU instructions'}
          fontFamily={THEME.fontSans}
          fontSize={20}
          fill={THEME.textSoft}
        />
      </Rect>
    );

    stageRef().add(
      <Rect
        ref={cppPanel}
        x={430}
        y={90}
        width={760}
        opacity={0}
        padding={[28, 32]}
        radius={18}
        fill={'rgba(244, 63, 94, 0.10)'}
        stroke={THEME.rose}
        lineWidth={2}
        direction={'column'}
        gap={14}
        layout
      >
        <Txt
          text={'IN C++  ·  HIDDEN EXECUTION'}
          fontFamily={THEME.fontMono}
          fontSize={18}
          fontWeight={800}
          letterSpacing={1.4}
          fill={THEME.rose}
        />
        <Rect ref={boom1} opacity={0} padding={[10, 18]} radius={10} fill={'#1B141A'} stroke={THEME.rose} lineWidth={1.5} layout>
          <Txt text={'1. operator=(const T&) -> heap malloc()'} fontFamily={THEME.fontMono} fontSize={21} fontWeight={700} fill={THEME.text} />
        </Rect>
        <Rect ref={boom2} opacity={0} padding={[10, 18]} radius={10} fill={'#1B141A'} stroke={THEME.amberBright} lineWidth={1.5} layout>
          <Txt text={'2. std::bad_alloc -> throw + stack unwind'} fontFamily={THEME.fontMono} fontSize={21} fontWeight={700} fill={THEME.amberBright} />
        </Rect>
        <Rect ref={boom3} opacity={0} padding={[10, 18]} radius={10} fill={'#1B141A'} stroke={THEME.violet} lineWidth={1.5} layout>
          <Txt text={'3. ~Temp() destructor + deep copy loop'} fontFamily={THEME.fontMono} fontSize={21} fontWeight={700} fill={THEME.violet} />
        </Rect>
      </Rect>
    );

    stageRef().add(
      <Rect
        ref={verdictBar}
        x={0}
        y={355}
        opacity={0}
        padding={[14, 34]}
        radius={14}
        fill={CARD_BG}
        stroke={THEME.amberBright}
        lineWidth={2}
        layout
      >
        <Txt
          text={'Same 6 characters. Completely different universe.'}
          fontFamily={THEME.fontSans}
          fontSize={28}
          fontWeight={800}
          fill={THEME.amberBright}
        />
      </Rect>
    );

    // Cue 1: `a = b;` snaps center-top
    yield* all(heroCard().opacity(1, 0.35, easeOutCubic), heroCard().y(-280, 0.35, easeOutCubic));

    // Cue 2: "In C" -> green C panel enters
    yield* waitUntil(wordTime(b, /\bbytes\b|\bcpu\b|\bC\b/i, 0.16));
    yield* cPanel().opacity(1, 0.35, easeOutCubic);

    // Cue 3: "C++" -> red panel enters + 3 hidden explosions pop in sync
    yield* waitUntil(wordTime(b, /C\+\+|plus|allocate|heap/i, 0.38));
    yield* cppPanel().opacity(1, 0.3, easeOutCubic);
    yield* boom1().opacity(1, 0.25, easeOutBack);

    yield* waitUntil(wordTime(b, /throw|exception|crash/i, 0.56));
    yield* boom2().opacity(1, 0.25, easeOutBack);

    yield* waitUntil(wordTime(b, /hint|syntax|destructor|copy/i, 0.72));
    yield* boom3().opacity(1, 0.25, easeOutBack);

    yield* waitUntil(wordTime(b, /better|failed|three/i, 0.85));
    yield* verdictBar().opacity(1, 0.3, easeOutCubic);
  }

  // =========================================================================
  // BEAT 1: REASON 1 — HIDDEN CONTROL FLOW (Invisible Code Between Braces)
  // =========================================================================
  {
    const b = beats[1];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('1. Hidden Control Flow', 0.35);

    const codeCardRef = createRef<Rect>();
    const codeRef = createRef<Code>();
    const xrayCard = createRef<Rect>();
    const xrayRows = [createRef<Rect>(), createRef<Rect>(), createRef<Rect>(), createRef<Rect>()];

    stageRef().add(
      createCodeCard('process.cpp', b.code, {
        lang: 'cpp',
        width: 780,
        fontSize: 25,
        x: -440,
        y: 20,
        cardRef: codeCardRef,
        codeRef,
      })
    );

    const hiddenItems = [
      { line: 'Line 2', call: 'std::string::string(const char*)  // heap alloc', color: THEME.amberBright },
      { line: 'Line 3', call: 'Buffer::operator=(const Buffer&)  // deep copy', color: THEME.rose },
      { line: 'Line 4', call: 'Implicit User(int) constructor    // hidden cast', color: THEME.violet },
      { line: 'Line 5 }', call: '~Buffer(), ~string(), unwind      // invisible calls', color: THEME.cyan },
    ];

    stageRef().add(
      <Rect
        ref={xrayCard}
        x={440}
        y={20}
        width={780}
        opacity={0}
        padding={[26, 28]}
        radius={18}
        fill={'#12141B'}
        stroke={THEME.rose}
        lineWidth={2}
        direction={'column'}
        gap={16}
        layout
      >
        <Txt
          text={'WHAT THE COMPILER ACTUALLY INJECTS'}
          fontFamily={THEME.fontMono}
          fontSize={16}
          fontWeight={800}
          letterSpacing={1.4}
          fill={THEME.rose}
        />
        {hiddenItems.map((it, idx) => (
          <Rect
            ref={xrayRows[idx]}
            opacity={0}
            padding={[14, 18]}
            radius={12}
            fill={CARD_BG}
            stroke={it.color}
            lineWidth={1.5}
            direction={'column'}
            gap={4}
            layout
          >
            <Txt text={it.line} fontFamily={THEME.fontMono} fontSize={15} fontWeight={800} fill={it.color} />
            <Txt text={it.call} fontFamily={THEME.fontMono} fontSize={19} fontWeight={600} fill={THEME.text} />
          </Rect>
        ))}
      </Rect>
    );

    yield* codeCardRef().opacity(1, 0.35, easeOutCubic);

    yield* waitUntil(wordTime(b, /invisible|compiler|constructor|alloc/i, 0.22));
    yield* xrayCard().opacity(1, 0.3, easeOutCubic);
    yield* all(codeRef().selection(lines(1), 0.25), xrayRows[0]().opacity(1, 0.28, easeOutCubic));

    yield* waitUntil(wordTime(b, /operator|overload|copy/i, 0.42));
    yield* all(codeRef().selection(lines(2), 0.25), xrayRows[1]().opacity(1, 0.28, easeOutCubic));

    yield* waitUntil(wordTime(b, /implicit|convert|cast/i, 0.60));
    yield* all(codeRef().selection(lines(3), 0.25), xrayRows[2]().opacity(1, 0.28, easeOutCubic));

    yield* waitUntil(wordTime(b, /brace|destructor|closing|raii/i, 0.78));
    yield* all(codeRef().selection(lines(4), 0.25), xrayRows[3]().opacity(1, 0.28, easeOutCubic));
  }

  // =========================================================================
  // BEAT 2: REASON 2 — `#include` COPY-PASTE & COMPILE TIME EXPLOSION
  // =========================================================================
  {
    const b = beats[2];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('2. The #include Tax', 0.35);

    const tinyFile = createRef<Rect>();
    const arrowTxt = createRef<Txt>();
    const giantBlock = createRef<Rect>();
    const counterTxt = createRef<Txt>();
    const tuRow = createRef<Layout>();
    const tuBoxes = Array.from({ length: 5 }, () => createRef<Rect>());
    const totalPill = createRef<Rect>();

    stageRef().add(
      createCodeCard('main.cpp (6 lines)', b.code, {
        lang: 'cpp',
        width: 560,
        fontSize: 23,
        x: -510,
        y: -90,
        cardRef: tinyFile,
      })
    );

    stageRef().add(
      <Txt
        ref={arrowTxt}
        x={-165}
        y={-90}
        opacity={0}
        text={'preprocessor\n───────▶'}
        textAlign={'center'}
        fontFamily={THEME.fontMono}
        fontSize={20}
        fontWeight={700}
        fill={THEME.amberBright}
      />
    );

    stageRef().add(
      <Rect
        ref={giantBlock}
        x={340}
        y={-90}
        width={820}
        opacity={0}
        padding={[28, 34]}
        radius={18}
        fill={'rgba(244, 63, 94, 0.11)'}
        stroke={THEME.rose}
        lineWidth={2}
        direction={'column'}
        gap={12}
        layout
      >
        <Txt
          text={'AFTER PREPROCESSING (1 SINGLE .cpp FILE)'}
          fontFamily={THEME.fontMono}
          fontSize={16}
          fontWeight={800}
          letterSpacing={1.3}
          fill={THEME.rose}
        />
        <Txt
          ref={counterTxt}
          text={'42,000+ lines of template headers'}
          fontFamily={THEME.fontMono}
          fontSize={36}
          fontWeight={800}
          fill={THEME.text}
        />
        <Txt
          text={'<vector> + <iostream> + <algorithm> literally pasted as raw text'}
          fontFamily={THEME.fontSans}
          fontSize={21}
          fill={THEME.textSoft}
        />
      </Rect>
    );

    stageRef().add(
      <Layout ref={tuRow} x={0} y={185} opacity={0} direction={'row'} gap={20} layout>
        {['a.cpp', 'b.cpp', 'c.cpp', 'd.cpp', '... 50 files'].map((name, i) => (
          <Rect
            ref={tuBoxes[i]}
            opacity={0}
            width={280}
            padding={[18, 20]}
            radius={14}
            fill={CARD_BG}
            stroke={i === 4 ? THEME.amberBright : CARD_BORDER}
            lineWidth={1.8}
            direction={'column'}
            alignItems={'center'}
            gap={6}
            layout
          >
            <Txt text={name} fontFamily={THEME.fontMono} fontSize={22} fontWeight={800} fill={THEME.text} />
            <Txt text={'re-parses 42K lines'} fontFamily={THEME.fontMono} fontSize={17} fill={THEME.rose} />
          </Rect>
        ))}
      </Layout>
    );

    stageRef().add(
      <Rect
        ref={totalPill}
        x={0}
        y={340}
        opacity={0}
        padding={[14, 34]}
        radius={14}
        fill={'rgba(245, 158, 11, 0.14)'}
        stroke={THEME.amberBright}
        lineWidth={2}
        layout
      >
        <Txt
          text={'50 files × 42,000 lines  =  2,100,000 lines parsed every build'}
          fontFamily={THEME.fontMono}
          fontSize={25}
          fontWeight={800}
          fill={THEME.amberBright}
        />
      </Rect>
    );

    yield* tinyFile().opacity(1, 0.35, easeOutCubic);

    yield* waitUntil(wordTime(b, /copy|paste|thousand|vector|forty/i, 0.25));
    yield* all(arrowTxt().opacity(1, 0.25), giantBlock().opacity(1, 0.35, easeOutBack));

    yield* waitUntil(wordTime(b, /fifty|translation|every|file/i, 0.52));
    yield* tuRow().opacity(1, 0.15);
    yield* all(
      ...tuBoxes.map((r, i) => chain(waitFor(i * 0.08), r().opacity(1, 0.22, easeOutCubic)))
    );

    yield* waitUntil(wordTime(b, /million|modules|build/i, 0.76));
    yield* totalPill().opacity(1, 0.32, easeOutCubic);
  }

  // =========================================================================
  // BEAT 3: REASON 3 — NAME MANGLING & THE BROKEN C ABI
  // =========================================================================
  {
    const b = beats[3];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('3. ABI & Name Mangling', 0.35);

    const srcCard = createRef<Rect>();
    const cSym = createRef<Rect>();
    const cppSym = createRef<Rect>();
    const ffiRow = createRef<Rect>();

    stageRef().add(
      createCodeCard('math.h', b.code, {
        lang: 'cpp',
        width: 860,
        fontSize: 28,
        x: 0,
        y: -200,
        cardRef: srcCard,
      })
    );

    stageRef().add(
      <Rect
        ref={cSym}
        x={-430}
        y={65}
        width={760}
        opacity={0}
        padding={[26, 30]}
        radius={18}
        fill={'rgba(16, 185, 129, 0.10)'}
        stroke={THEME.emerald}
        lineWidth={2}
        direction={'column'}
        gap={10}
        layout
      >
        <Txt text={'C OBJECT FILE (.o) SYMBOL'} fontFamily={THEME.fontMono} fontSize={17} fontWeight={800} fill={THEME.emerald} />
        <Txt text={'add'} fontFamily={THEME.fontMono} fontSize={48} fontWeight={800} fill={THEME.text} />
        <Txt text={'Universal lingua franca · Python, Rust, Zig, Go all call it'} fontFamily={THEME.fontSans} fontSize={20} fill={THEME.textSoft} />
      </Rect>
    );

    stageRef().add(
      <Rect
        ref={cppSym}
        x={430}
        y={65}
        width={760}
        opacity={0}
        padding={[26, 30]}
        radius={18}
        fill={'rgba(244, 63, 94, 0.10)'}
        stroke={THEME.rose}
        lineWidth={2}
        direction={'column'}
        gap={10}
        layout
      >
        <Txt text={'C++ OBJECT FILE (.o) SYMBOL'} fontFamily={THEME.fontMono} fontSize={17} fontWeight={800} fill={THEME.rose} />
        <Txt text={'_Z3addii'} fontFamily={THEME.fontMono} fontSize={48} fontWeight={800} fill={THEME.rose} />
        <Txt text={'Mangled per compiler · Breaks across GCC / Clang / MSVC'} fontFamily={THEME.fontSans} fontSize={20} fill={THEME.textSoft} />
      </Rect>
    );

    stageRef().add(
      createTermCard('THE IRONIC ESCAPE HATCH', b.terminal || 'extern "C" int add(int a, int b);  // drop back to C!', 'info', {
        width: 1120,
        fontSize: 24,
        x: 0,
        y: 300,
        cardRef: ffiRow,
      })
    );

    yield* srcCard().opacity(1, 0.35, easeOutCubic);

    yield* waitUntil(wordTime(b, /symbol|mangle|overload/i, 0.22));
    yield* cSym().opacity(1, 0.32, easeOutCubic);

    yield* waitUntil(wordTime(b, /_Z|underscore|compiler|breaks/i, 0.48));
    yield* cppSym().opacity(1, 0.35, easeOutBack);

    yield* waitUntil(wordTime(b, /extern|python|rust|escape/i, 0.74));
    yield* ffiRow().opacity(1, 0.35, easeOutCubic);
  }

  // =========================================================================
  // BEAT 4: THE 2026 SUBSET TRAP (4 Incompatible Subsets vs 1 C Core)
  // =========================================================================
  {
    const b = beats[4];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('The "Just Use a Subset" Trap', 0.35);

    const cards = [
      { title: 'Google C++', rule: 'No Exceptions · Strict style', color: THEME.cyan },
      { title: 'Game Engines', rule: 'No STL · Custom allocators', color: THEME.amberBright },
      { title: 'Embedded / Kernel', rule: 'No RTTI · No heap · No iostream', color: THEME.rose },
      { title: 'Modern C++26', rule: 'Reflection · Contracts · Ranges', color: THEME.violet },
    ];
    const qRefs = cards.map(() => createRef<Rect>());
    const punchRef = createRef<Rect>();

    stageRef().add(
      <Layout x={0} y={-40} direction={'column'} gap={24} layout>
        <Layout direction={'row'} gap={28} layout>
          {[0, 1].map((i) => (
            <Rect
              ref={qRefs[i]}
              opacity={0}
              width={660}
              padding={[28, 32]}
              radius={18}
              fill={CARD_BG}
              stroke={cards[i].color}
              lineWidth={2}
              direction={'column'}
              gap={10}
              layout
            >
              <Txt text={cards[i].title} fontFamily={THEME.fontMono} fontSize={30} fontWeight={800} fill={cards[i].color} />
              <Txt text={cards[i].rule} fontFamily={THEME.fontSans} fontSize={23} fill={THEME.textSoft} />
            </Rect>
          ))}
        </Layout>
        <Layout direction={'row'} gap={28} layout>
          {[2, 3].map((i) => (
            <Rect
              ref={qRefs[i]}
              opacity={0}
              width={660}
              padding={[28, 32]}
              radius={18}
              fill={CARD_BG}
              stroke={cards[i].color}
              lineWidth={2}
              direction={'column'}
              gap={10}
              layout
            >
              <Txt text={cards[i].title} fontFamily={THEME.fontMono} fontSize={30} fontWeight={800} fill={cards[i].color} />
              <Txt text={cards[i].rule} fontFamily={THEME.fontSans} fontSize={23} fill={THEME.textSoft} />
            </Rect>
          ))}
        </Layout>
      </Layout>
    );

    stageRef().add(
      <Rect
        ref={punchRef}
        x={0}
        y={285}
        opacity={0}
        padding={[18, 38]}
        radius={16}
        fill={'rgba(16, 185, 129, 0.12)'}
        stroke={THEME.emerald}
        lineWidth={2}
        layout
      >
        <Txt
          text={'Everyone picks a different 20% of C++. Every C dev shares the same 100%.'}
          fontFamily={THEME.fontSans}
          fontSize={26}
          fontWeight={800}
          fill={THEME.emerald}
        />
      </Rect>
    );

    yield* waitUntil(wordTime(b, /google|exception/i, 0.12));
    yield* qRefs[0]().opacity(1, 0.25, easeOutCubic);

    yield* waitUntil(wordTime(b, /game|stl/i, 0.28));
    yield* qRefs[1]().opacity(1, 0.25, easeOutCubic);

    yield* waitUntil(wordTime(b, /embedded|rtti/i, 0.44));
    yield* qRefs[2]().opacity(1, 0.25, easeOutCubic);

    yield* waitUntil(wordTime(b, /twenty-six|26|reflection|contract/i, 0.60));
    yield* qRefs[3]().opacity(1, 0.25, easeOutCubic);

    yield* waitUntil(wordTime(b, /different|subset|hundred/i, 0.78));
    yield* punchRef().opacity(1, 0.32, easeOutBack);
  }

  // =========================================================================
  // BEAT 5: STEELMAN VERDICT + YOUTUBE END-SCREEN BRIDGE (Pre-Aligned Zones!)
  // =========================================================================
  {
    const b = beats[5];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);

    const verdictCard = createRef<Rect>();
    const endWrap = createRef<Layout>();

    stageRef().add(
      <Rect
        ref={verdictCard}
        x={0}
        y={0}
        opacity={0}
        width={1320}
        padding={[40, 52]}
        radius={22}
        fill={CARD_BG}
        stroke={THEME.amberBright}
        lineWidth={2.5}
        direction={'column'}
        alignItems={'center'}
        gap={18}
        layout
      >
        <Txt
          text={'THE REAL VERDICT'}
          fontFamily={THEME.fontMono}
          fontSize={20}
          fontWeight={800}
          letterSpacing={2}
          fill={THEME.amberBright}
        />
        <Txt
          text={'C++ didn\'t fail as a language.'}
          fontFamily={THEME.fontSans}
          fontSize={56}
          fontWeight={800}
          fill={THEME.text}
        />
        <Txt
          text={'It just stopped being a "Better C" — and became its own universe.'}
          fontFamily={THEME.fontSans}
          fontSize={30}
          fill={THEME.textSoft}
        />
      </Rect>
    );

    yield* verdictCard().opacity(1, 0.35, easeOutCubic);

    // Bridge to Video #2 with exact YouTube End-Screen safe footprints
    // Left video card: 615x345 centered at x=-360, y=60
    // Right subscribe circle: 294x294 centered at x=+460, y=60
    yield* waitUntil(wordTime(b, /python|regex|next|watch/i, 0.56));
    yield* all(
      verdictCard().y(-335, 0.42, easeInOutCubic),
      verdictCard().scale(0.62, 0.42, easeInOutCubic)
    );

    stageRef().add(
      <Layout ref={endWrap} x={0} y={85} opacity={0} direction={'row'} alignItems={'center'} gap={160} layout>
        <Rect
          width={620}
          height={350}
          radius={20}
          fill={'rgba(244, 63, 94, 0.08)'}
          stroke={THEME.rose}
          lineWidth={2.5}
          direction={'column'}
          alignItems={'center'}
          justifyContent={'center'}
          gap={14}
          layout
        >
          <Txt text={'UP NEXT · WATCH THIS'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={800} letterSpacing={1.8} fill={THEME.rose} />
          <Txt text={'Why C++ std::regex Is Slower\nThan Spawning Python'} textAlign={'center'} fontFamily={THEME.fontSans} fontSize={30} fontWeight={800} fill={THEME.text} />
          <Txt text={'(Place YouTube Video End-Screen Card Here)'} fontFamily={THEME.fontMono} fontSize={15} fill={THEME.textMuted} />
        </Rect>
        <Rect
          width={296}
          height={296}
          radius={148}
          fill={'rgba(245, 158, 11, 0.08)'}
          stroke={THEME.amberBright}
          lineWidth={2.5}
          direction={'column'}
          alignItems={'center'}
          justifyContent={'center'}
          gap={8}
          layout
        >
          <Txt text={'SUBSCRIBE'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={800} fill={THEME.amberBright} />
          <Txt text={'4-min C/C++'} fontFamily={THEME.fontSans} fontSize={18} fill={THEME.textSoft} />
        </Rect>
      </Layout>
    );

    yield* endWrap().opacity(1, 0.35, easeOutCubic);
  }

  yield* waitUntil(data.totalDuration);
}
