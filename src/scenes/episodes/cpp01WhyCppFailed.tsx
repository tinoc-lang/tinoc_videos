import { Circle, Code, Layout, Rect, Txt, lines } from '@revideo/2d';
import {
  all,
  createRef,
  createSignal,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  tween,
  waitFor,
} from '@revideo/core';
import { THEME } from '../../shared/theme';
import {
  MINIMAL_BLUE,
  MINIMAL_MUTED,
  MINIMAL_SUBTEXT,
  MINIMAL_TEXT,
  createMinimalCodeBox,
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
 * Pure rats159-style minimal aesthetic:
 * - Matte charcoal canvas (#16161A)
 * - Crisp white typography directly on canvas (zero fancy boxes, badges, or neon borders)
 * - Borderless matte gray code blocks (#2E2E30) with smooth in-place code morphing
 * - Smooth word-synced bullet reveals & clean white/blue timeline
 */
export function* runCpp01WhyCppFailed(data: RenderData, hooks: SceneHooks) {
  const { stageRef, showChapterTitle, clearStage } = hooks;
  const beats: EpisodeBeat[] = data.beats;

  // =========================================================================
  // BEAT 0: COLD OPEN — `a = b;` -> Clean 2-column C vs C++ -> Plain C statement
  // =========================================================================
  {
    const b = beats[0];
    yield* waitUntil(b.start);

    const codeBox = createRef<Rect>();
    const codeRef = createRef<Code>();

    stageRef().add(
      createMinimalCodeBox('a = b;', {
        lang: 'cpp',
        width: 780,
        fontSize: 54,
        x: 0,
        y: 0,
        opacity: 0,
        boxRef: codeBox,
        codeRef,
      })
    );

    // Cold open: `a = b;` appears dead-center cleanly
    yield* codeBox().opacity(1, 0.28, easeOutCubic);

    // On "C" -> smooth in-place morph showing what C does via muted inline comment
    yield* waitUntil(wordTime(b, /\bC\b|\bCPU\b|\bbytes\b/i, 0.08));
    yield* all(
      codeRef().fontSize(30, 0.35, easeInOutCubic),
      codeRef().code(
        '// In C:\n// copy a few bytes from b into a\na = b;',
        0.4,
        easeInOutCubic
      )
    );

    // On "C++" / "allocate" -> code morphs into C++ hidden calls comment-by-comment
    yield* waitUntil(wordTime(b, /C\+\+|allocate|heap/i, 0.27));
    yield* codeRef().code(
      '// In C++:\n// 1. allocate heap memory\na = b;',
      0.32,
      easeInOutCubic
    );

    yield* waitUntil(wordTime(b, /mutex|lock/i, 0.35));
    yield* codeRef().code(
      '// In C++:\n// 1. allocate heap memory\n// 2. lock a mutex\na = b;',
      0.3,
      easeInOutCubic
    );

    yield* waitUntil(wordTime(b, /hundred|hidden|logic/i, 0.42));
    yield* codeRef().code(
      '// In C++:\n// 1. allocate heap memory\n// 2. lock a mutex\n// 3. run 100+ lines of hidden logic\na = b;',
      0.3,
      easeInOutCubic
    );

    yield* waitUntil(wordTime(b, /throw|exception|crash/i, 0.49));
    yield* codeRef().code(
      '// In C++:\n// 1. allocate heap memory\n// 2. lock a mutex\n// 3. run 100+ lines of hidden logic\n// 4. throw an exception\na = b;',
      0.3,
      easeInOutCubic
    );

    // On "clue" / "syntax" -> highlight the innocent `a = b;` line itself
    yield* waitUntil(wordTime(b, /clue|syntax|single/i, 0.58));
    yield* codeRef().selection(lines(5), 0.3, easeOutCubic);

    // On "Linux" / "pitched" -> clean fade into rats159 two-column + bold centered statement
    yield* waitUntil(wordTime(b, /linux|forty|pitched/i, 0.7));
    yield* codeBox().opacity(0, 0.28, easeInCubic);

    const stmt1 = createRef<Txt>();
    const stmt2 = createRef<Txt>();
    stageRef().add(
      <Layout x={0} y={-20} direction={'column'} alignItems={'center'} gap={44} layout>
        <Txt
          ref={stmt1}
          text={'Linux, Git, SQLite, and Python\nstill choose plain C.'}
          textAlign={'center'}
          opacity={0}
          y={16}
          fontFamily={THEME.fontSans}
          fontSize={52}
          lineHeight={68}
          fontWeight={700}
          fill={MINIMAL_TEXT}
        />
        <Txt
          ref={stmt2}
          text={'Why C++ could never replace C'}
          textAlign={'center'}
          opacity={0}
          y={16}
          fontFamily={THEME.fontSans}
          fontSize={36}
          fontWeight={500}
          fill={MINIMAL_MUTED}
        />
      </Layout>
    );

    yield* all(
      stmt1().opacity(1, 0.35, easeOutCubic),
      stmt1().y(0, 0.35, easeOutCubic)
    );
    yield* waitUntil(wordTime(b, /three|architectural|replace/i, 0.88));
    yield* all(
      stmt2().opacity(1, 0.32, easeOutCubic),
      stmt2().y(0, 0.32, easeOutCubic)
    );
  }

  // =========================================================================
  // BEAT 1: 1. HIDDEN CONTROL FLOW (Single Clean Code Box + Inline Morphing)
  // =========================================================================
  {
    const b = beats[1];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('1. Hidden Control Flow', 0.3);

    const codeBox = createRef<Rect>();
    const codeRef = createRef<Code>();

    stageRef().add(
      createMinimalCodeBox(
        'void process(Buffer a, Buffer b) {\n  Buffer c = a + b;\n  send(c);\n}',
        {
          lang: 'cpp',
          width: 960,
          fontSize: 28,
          x: 0,
          y: -10,
          opacity: 0,
          boxRef: codeBox,
          codeRef,
        }
      )
    );

    yield* codeBox().opacity(1, 0.32, easeOutCubic);

    // Word-synced inline comments morph smoothly into the code (just like rats159!)
    yield* waitUntil(wordTime(b, /copy|constructor|value/i, 0.2));
    yield* all(
      codeRef().fontSize(24, 0.28, easeInOutCubic),
      codeRef().code(
        '// copy constructor + possible heap alloc\nvoid process(Buffer a, Buffer b) {\n  Buffer c = a + b;\n  send(c);\n}',
        0.35,
        easeInOutCubic
      )
    );

    yield* waitUntil(wordTime(b, /plus|operator|overload/i, 0.34));
    yield* codeRef().code(
      '// copy constructor + possible heap alloc\nvoid process(Buffer a, Buffer b) {\n  // operator+() can allocate a new buffer\n  Buffer c = a + b;\n  send(c);\n}',
      0.35,
      easeInOutCubic
    );

    yield* waitUntil(wordTime(b, /mismatched|converts|explicit/i, 0.48));
    yield* codeRef().code(
      '// copy constructor + possible heap alloc\nvoid process(Buffer a, Buffer b) {\n  // operator+() can allocate a new buffer\n  Buffer c = a + b;\n  // implicit conversion if types differ\n  send(c);\n}',
      0.35,
      easeInOutCubic
    );

    yield* waitUntil(wordTime(b, /closing|brace|destructor|raii/i, 0.6));
    yield* codeRef().code(
      '// copy constructor + possible heap alloc\nvoid process(Buffer a, Buffer b) {\n  // operator+() can allocate a new buffer\n  Buffer c = a + b;\n  // implicit conversion if types differ\n  send(c);\n} // RAII: ~c(), ~b(), ~a() run here',
      0.35,
      easeInOutCubic
    );

    // Clean 2-column trade-off below (exact rats159 style from screenshot 4!)
    const leftCol = createRef<Layout>();
    const rightCol = createRef<Layout>();

    yield* waitUntil(wordTime(b, /application|awesome|leaks/i, 0.72));
    yield* codeBox().y(-115, 0.4, easeInOutCubic);

    stageRef().add(
      <Layout x={0} y={240} width={1440} direction={'row'} justifyContent={'space-between'} layout>
        <Layout ref={leftCol} opacity={0} direction={'column'} alignItems={'start'} gap={12} layout>
          <Txt text={'Great for apps'} fontFamily={THEME.fontSans} fontSize={38} fontWeight={700} fill={MINIMAL_TEXT} />
          <Txt text={'•  Automatic cleanup (RAII)'} fontFamily={THEME.fontSans} fontSize={28} fill={MINIMAL_SUBTEXT} />
          <Txt text={'•  Prevents whole classes of leaks'} fontFamily={THEME.fontSans} fontSize={28} fill={MINIMAL_SUBTEXT} />
        </Layout>
        <Layout ref={rightCol} opacity={0} direction={'column'} alignItems={'end'} gap={12} layout>
          <Txt text={'Problem for systems'} fontFamily={THEME.fontSans} fontSize={38} fontWeight={700} fill={MINIMAL_TEXT} />
          <Txt text={'OS kernels, drivers, hard real-time  •'} fontFamily={THEME.fontSans} fontSize={28} fill={MINIMAL_SUBTEXT} />
          <Txt text={'Cannot read a line and know its cost  •'} fontFamily={THEME.fontSans} fontSize={28} fill={MINIMAL_SUBTEXT} />
        </Layout>
      </Layout>
    );

    yield* leftCol().opacity(1, 0.3, easeOutCubic);
    yield* waitUntil(wordTime(b, /kernel|driver|real-time/i, 0.84));
    yield* rightCol().opacity(1, 0.3, easeOutCubic);
  }

  // =========================================================================
  // BEAT 2: 2. THE HEADER COPY-PASTE TAX (Clean Code + Plain White Counter)
  // =========================================================================
  {
    const b = beats[2];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('2. The Header Copy-Paste Tax', 0.3);

    const codeBox = createRef<Rect>();
    const countTxt = createRef<Txt>();
    const subTxt = createRef<Txt>();
    const lineCount = createSignal(3);

    stageRef().add(
      createMinimalCodeBox('#include <vector>\n#include <string>\n#include <iostream>', {
        lang: 'cpp',
        width: 660,
        fontSize: 30,
        x: 0,
        y: -110,
        opacity: 0,
        boxRef: codeBox,
      })
    );

    stageRef().add(
      <Layout x={0} y={145} direction={'column'} alignItems={'center'} gap={16} layout>
        <Txt
          ref={countTxt}
          text={() => `${Math.round(lineCount()).toLocaleString()} lines`}
          opacity={0}
          fontFamily={THEME.fontSans}
          fontSize={72}
          fontWeight={700}
          fill={MINIMAL_TEXT}
        />
        <Txt
          ref={subTxt}
          text={'pasted into a single file before compilation starts'}
          opacity={0}
          fontFamily={THEME.fontSans}
          fontSize={28}
          fill={MINIMAL_MUTED}
        />
      </Layout>
    );

    yield* codeBox().opacity(1, 0.3, easeOutCubic);

    yield* waitUntil(wordTime(b, /pastes|thousands|vector/i, 0.16));
    yield* all(
      countTxt().opacity(1, 0.25, easeOutCubic),
      subTxt().opacity(1, 0.25, easeOutCubic)
    );
    yield* tween(1.0, (t) => {
      lineCount(3 + (38420 - 3) * easeOutCubic(t));
    });

    // Multiply by 50 .cpp files -> smooth counter climbs to 1,921,000+ lines
    yield* waitUntil(wordTime(b, /fifty|cpp|multiply/i, 0.38));
    subTxt().text('× 50 .cpp files  (re-parsed from scratch in every unit)');
    yield* tween(1.2, (t) => {
      lineCount(38420 + (1921000 - 38420) * easeInOutCubic(t));
    });

    // Clean rats159 bullet reveal for C++20 Modules
    yield* waitUntil(wordTime(b, /modules|twenty|20/i, 0.72));
    yield* all(
      codeBox().opacity(0, 0.26),
      countTxt().opacity(0, 0.26),
      subTxt().opacity(0, 0.26)
    );

    const modHead = createRef<Txt>();
    const mb1 = createRef<Txt>();
    const mb2 = createRef<Txt>();
    const modCode = createRef<Rect>();

    stageRef().add(
      <Layout x={0} y={-70} width={920} direction={'column'} alignItems={'start'} gap={16} layout>
        <Txt ref={modHead} text={'C++20 Modules:'} opacity={0} fontFamily={THEME.fontSans} fontSize={44} fontWeight={700} fill={MINIMAL_TEXT} />
        <Txt ref={mb1} text={'•  Designed to finally replace text-pasted headers'} opacity={0} fontFamily={THEME.fontSans} fontSize={30} fill={MINIMAL_SUBTEXT} />
        <Txt ref={mb2} text={'•  Years later, build systems and libraries still lag behind'} opacity={0} fontFamily={THEME.fontSans} fontSize={30} fill={MINIMAL_SUBTEXT} />
      </Layout>
    );
    stageRef().add(
      createMinimalCodeBox('// Ideal world:\nimport std;', {
        lang: 'cpp',
        width: 520,
        fontSize: 28,
        x: 0,
        y: 165,
        opacity: 0,
        boxRef: modCode,
      })
    );

    yield* all(
      modHead().opacity(1, 0.26, easeOutCubic),
      mb1().opacity(1, 0.3, easeOutCubic),
      modCode().opacity(1, 0.34, easeOutCubic)
    );
    yield* waitUntil(wordTime(b, /build|aligned|shipping|libraries/i, 0.86));
    yield* mb2().opacity(1, 0.28, easeOutCubic);
  }

  // =========================================================================
  // BEAT 3: 3. NO STABLE ABI (Clean Code Morph + Minimal FFI Statement)
  // =========================================================================
  {
    const b = beats[3];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('3. No Stable ABI', 0.3);

    const codeBox = createRef<Rect>();
    const codeRef = createRef<Code>();

    stageRef().add(
      createMinimalCodeBox('int add(int a, int b);', {
        lang: 'cpp',
        width: 860,
        fontSize: 32,
        x: 0,
        y: -20,
        opacity: 0,
        boxRef: codeBox,
        codeRef,
      })
    );

    yield* codeBox().opacity(1, 0.3, easeOutCubic);

    yield* waitUntil(wordTime(b, /mangled|add|_Z3addii|GCC/i, 0.22));
    yield* all(
      codeRef().fontSize(26, 0.28, easeInOutCubic),
      codeRef().code(
        'int add(int a, int b);\n\n// GCC / Clang symbol:\n// _Z3addii',
        0.35,
        easeInOutCubic
      )
    );

    yield* waitUntil(wordTime(b, /MSVC|different/i, 0.36));
    yield* codeRef().code(
      'int add(int a, int b);\n\n// GCC / Clang symbol:\n// _Z3addii\n\n// MSVC symbol:\n// ?add@@YAHHH@Z',
      0.35,
      easeInOutCubic
    );

    const abiNote = createRef<Txt>();
    stageRef().add(
      <Txt
        ref={abiNote}
        text={'Change compiler, stdlib, or flags -> binaries stop talking.'}
        x={0}
        y={235}
        opacity={0}
        fontFamily={THEME.fontSans}
        fontSize={32}
        fontWeight={600}
        fill={MINIMAL_SUBTEXT}
      />
    );
    yield* waitUntil(wordTime(b, /stop|talking|binaries|flag/i, 0.5));
    yield* abiNote().opacity(1, 0.3, easeOutCubic);

    // Clean transition to Python, Rust, Zig, Go + extern "C" (like screenshot 4 bottom!)
    yield* waitUntil(wordTime(b, /python|call|library/i, 0.65));
    yield* all(codeBox().opacity(0, 0.25), abiNote().opacity(0, 0.25));

    const langStmt = createRef<Txt>();
    const extBox = createRef<Rect>();
    stageRef().add(
      <Txt
        ref={langStmt}
        text={'Python, Rust, Zig, Go, and more\nall have to talk through C.'}
        textAlign={'center'}
        x={0}
        y={-120}
        opacity={0}
        fontFamily={THEME.fontSans}
        fontSize={46}
        lineHeight={62}
        fontWeight={700}
        fill={MINIMAL_TEXT}
      />
    );
    stageRef().add(
      createMinimalCodeBox('// Escape C++ ABI to talk to other languages\nextern "C" int add(int a, int b);', {
        lang: 'cpp',
        width: 840,
        fontSize: 28,
        x: 0,
        y: 120,
        opacity: 0,
        boxRef: extBox,
      })
    );

    yield* langStmt().opacity(1, 0.3, easeOutCubic);
    yield* waitUntil(wordTime(b, /extern|escape|bridge/i, 0.8));
    yield* extBox().opacity(1, 0.32, easeOutCubic);
  }

  // =========================================================================
  // BEAT 4: A LANGUAGE OF SUBSETS + AUTHENTIC rats159 BOTTOM TIMELINE
  // =========================================================================
  {
    const b = beats[4];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('A Language of Subsets', 0.3);

    const b1 = createRef<Txt>();
    const b2 = createRef<Txt>();
    const b3 = createRef<Txt>();
    const b4 = createRef<Txt>();
    const pagesTxt = createRef<Txt>();
    const pages = createSignal(776);

    stageRef().add(
      <Layout x={0} y={-75} width={1040} direction={'column'} alignItems={'start'} gap={20} layout>
        <Txt text={'Nobody writes all of C++:'} fontFamily={THEME.fontSans} fontSize={44} fontWeight={700} fill={MINIMAL_TEXT} />
        <Txt ref={b1} text={'•  Google bans exceptions  (-fno-exceptions)'} opacity={0} fontFamily={THEME.fontSans} fontSize={32} fill={MINIMAL_SUBTEXT} />
        <Txt ref={b2} text={'•  Game studios replace the standard library'} opacity={0} fontFamily={THEME.fontSans} fontSize={32} fill={MINIMAL_SUBTEXT} />
        <Txt ref={b3} text={'•  Embedded teams disable exceptions and RTTI'} opacity={0} fontFamily={THEME.fontSans} fontSize={32} fill={MINIMAL_SUBTEXT} />
        <Txt ref={b4} text={'•  C++26 adds reflection and contracts on top of 2,000+ pages'} opacity={0} fontFamily={THEME.fontSans} fontSize={32} fill={MINIMAL_SUBTEXT} />
      </Layout>
    );

    // Authentic rats159 bottom white timeline with ticks & sliding flat blue dot (#5B8DEF)
    const timelineWrap = createRef<Layout>();
    const blueDot = createRef<Circle>();
    const years = [
      { y: '1983', x: -640, top: true },
      { y: '1998', x: -320, top: false },
      { y: '2011', x: 0, top: true },
      { y: '2020', x: 320, top: false },
      { y: '2026', x: 640, top: true },
    ];

    stageRef().add(
      <Layout ref={timelineWrap} x={0} y={355} opacity={0}>
        <Rect x={0} y={0} width={1640} height={5} fill={MINIMAL_TEXT} />
        {years.map((yr) => (
          <>
            <Rect x={yr.x} y={0} width={4} height={26} fill={MINIMAL_TEXT} />
            <Txt
              text={yr.y}
              x={yr.x}
              y={yr.top ? -38 : 38}
              fontFamily={THEME.fontMono}
              fontSize={24}
              fontWeight={600}
              fill={MINIMAL_TEXT}
            />
          </>
        ))}
        <Circle ref={blueDot} x={-640} y={0} size={26} fill={MINIMAL_BLUE} />
      </Layout>
    );

    stageRef().add(
      <Txt
        ref={pagesTxt}
        text={() => `ISO C++ spec: ~${Math.round(pages()).toLocaleString()} pages`}
        x={0}
        y={235}
        opacity={0}
        fontFamily={THEME.fontMono}
        fontSize={28}
        fontWeight={600}
        fill={MINIMAL_MUTED}
      />
    );

    yield* waitUntil(wordTime(b, /google|exceptions/i, 0.14));
    yield* b1().opacity(1, 0.25, easeOutCubic);

    yield* waitUntil(wordTime(b, /game|standard/i, 0.28));
    yield* b2().opacity(1, 0.25, easeOutCubic);

    yield* waitUntil(wordTime(b, /embedded|rtti/i, 0.42));
    yield* b3().opacity(1, 0.25, easeOutCubic);

    yield* waitUntil(wordTime(b, /26|twenty-six|reflection|contracts|growing/i, 0.56));
    yield* all(
      b4().opacity(1, 0.28, easeOutCubic),
      timelineWrap().opacity(1, 0.3, easeOutCubic),
      pagesTxt().opacity(1, 0.3, easeOutCubic)
    );
    yield* all(
      blueDot().x(640, 1.3, easeInOutCubic),
      tween(1.3, (t) => {
        pages(776 + (2100 - 776) * easeInOutCubic(t));
      })
    );
  }

  // =========================================================================
  // BEAT 5: FAIR STEELMAN + CLEAN END-SCREEN BRIDGE
  // =========================================================================
  {
    const b = beats[5];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);

    const closingTxt = createRef<Txt>();
    const nextCode = createRef<Rect>();
    const footnote = createRef<Txt>();

    stageRef().add(
      <Txt
        ref={closingTxt}
        text={'C++ still powers browsers, game engines, and trading systems.\nIt just stopped being a "better C" a long time ago.'}
        textAlign={'center'}
        x={0}
        y={-20}
        opacity={0}
        fontFamily={THEME.fontSans}
        fontSize={42}
        lineHeight={60}
        fontWeight={700}
        fill={MINIMAL_TEXT}
      />
    );

    yield* closingTxt().opacity(1, 0.32, easeOutCubic);

    yield* waitUntil(wordTime(b, /next|python|regex|watch/i, 0.52));
    yield* closingTxt().opacity(0, 0.24, easeInCubic);

    // Clean matte code teaser aligned to YouTube left end-screen safe zone
    stageRef().add(
      createMinimalCodeBox(
        "# Up next: 12 characters that freeze a server\nre.match(r'(a+)+$', 'a' * 30 + '!')",
        {
          lang: 'cpp',
          width: 720,
          fontSize: 25,
          x: -330,
          y: -10,
          opacity: 0,
          boxRef: nextCode,
        }
      )
    );
    stageRef().add(
      <Txt
        ref={footnote}
        text={'Watch next on the left ->'}
        x={640}
        y={485}
        opacity={0}
        fontFamily={THEME.fontSans}
        fontSize={22}
        fill={MINIMAL_MUTED}
      />
    );

    yield* all(
      nextCode().opacity(1, 0.32, easeOutCubic),
      footnote().opacity(1, 0.32, easeOutCubic)
    );
  }

  yield* waitUntil(data.totalDuration);
}
