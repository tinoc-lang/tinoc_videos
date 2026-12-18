import { Circle, Code, Layout, Rect, Txt, lines } from '@revideo/2d';
import {
  all,
  createRef,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  tween,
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
  titleRef: ReturnType<typeof createRef<Txt>>;
  showChapterTitle: (text: string, holdSec?: number) => Generator<any, void, any>;
  clearStage: (fadeDur?: number) => Generator<any, void, any>;
}

/**
 * Video #1: "Why C++ Failed to Become a 'Better C'"
 * QA-verified pure rats159 minimal style:
 * - Matte charcoal canvas (#16161A), borderless #2E2E30 code blocks, crisp white typography
 * - Imperative .text() counters (zero blank signals), <Layout> timeline ticks/years, synced lineHeight
 * - Every wordTime() regex verified against actual spoken word order
 */
export function* runCpp01WhyCppFailed(data: RenderData, hooks: SceneHooks) {
  const { stageRef, showChapterTitle, clearStage } = hooks;
  const beats: EpisodeBeat[] = data.beats;

  // =========================================================================
  // BEAT 0: COLD OPEN — `a = b;` -> Inline C vs C++ -> Plain C statement
  // =========================================================================
  {
    const b = beats[0];
    yield* waitUntil(b.start);

    const codeBox = createRef<Rect>();
    const codeRef = createRef<Code>();

    // Start bold & phone-readable (460px, 72pt) for `a = b;`, then smoothly expand on morph
    stageRef().add(
      createMinimalCodeBox('a = b;', {
        lang: 'cpp',
        width: 460,
        fontSize: 72,
        x: 0,
        y: 0,
        opacity: 0,
        boxRef: codeBox,
        codeRef,
      })
    );

    yield* codeBox().opacity(1, 0.28, easeOutCubic);

    // On "C" -> expand width cleanly + update BOTH fontSize AND lineHeight together (zero double-spacing!)
    yield* waitUntil(wordTime(b, /\bC\b|\bCPU\b|\bbytes\b/i, 0.08));
    yield* all(
      codeBox().width(780, 0.38, easeInOutCubic),
      codeRef().fontSize(30, 0.35, easeInOutCubic),
      codeRef().lineHeight(Math.round(30 * 1.48), 0.35, easeInOutCubic),
      codeRef().code(
        '// In C:\n// copy a few bytes from b into a\na = b;',
        0.4,
        easeInOutCubic
      )
    );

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

    // Anchored /\bclue\b|\bsyntax\b/ so it never fires early on "single" at 0.1s!
    yield* waitUntil(wordTime(b, /\bclue\b|\bsyntax\b|\bwarns\b/i, 0.58));
    yield* codeRef().selection(lines(5), 0.3, easeOutCubic);

    // Anchored /\blinux\b|\bforty\b/ so `a = b;` stays on screen through "pitched as a better C"
    yield* waitUntil(wordTime(b, /\blinux\b|\bforty\b/i, 0.72));
    yield* codeBox().opacity(0, 0.28, easeInCubic);

    const stmt1 = createRef<Txt>();
    const stmt2 = createRef<Txt>();
    stageRef().add(
      <Layout x={0} y={-20} direction={'column'} alignItems={'center'} gap={40} layout>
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
    yield* waitUntil(wordTime(b, /\bthree\b|\barchitectural\b|\breplace\b/i, 0.88));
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

    // Update BOTH fontSize AND lineHeight together
    yield* waitUntil(wordTime(b, /\bcopy\b|\bconstructor\b|\bvalue\b/i, 0.2));
    yield* all(
      codeRef().fontSize(24, 0.28, easeInOutCubic),
      codeRef().lineHeight(Math.round(24 * 1.48), 0.28, easeInOutCubic),
      codeRef().code(
        '// copy constructor + possible heap alloc\nvoid process(Buffer a, Buffer b) {\n  Buffer c = a + b;\n  send(c);\n}',
        0.35,
        easeInOutCubic
      )
    );

    yield* waitUntil(wordTime(b, /\bplus\b|\boperator\b|\boverload\b/i, 0.34));
    yield* codeRef().code(
      '// copy constructor + possible heap alloc\nvoid process(Buffer a, Buffer b) {\n  // operator+() can allocate a new buffer\n  Buffer c = a + b;\n  send(c);\n}',
      0.35,
      easeInOutCubic
    );

    yield* waitUntil(wordTime(b, /\bmismatched\b|\bconverts\b|\bexplicit\b/i, 0.48));
    yield* codeRef().code(
      '// copy constructor + possible heap alloc\nvoid process(Buffer a, Buffer b) {\n  // operator+() can allocate a new buffer\n  Buffer c = a + b;\n  // implicit conversion if types differ\n  send(c);\n}',
      0.35,
      easeInOutCubic
    );

    yield* waitUntil(wordTime(b, /\bclosing\b|\bbrace\b|\bdestructor\b|\bRAII\b/i, 0.6));
    yield* codeRef().code(
      '// copy constructor + possible heap alloc\nvoid process(Buffer a, Buffer b) {\n  // operator+() can allocate a new buffer\n  Buffer c = a + b;\n  // implicit conversion if types differ\n  send(c);\n} // RAII: ~c(), ~b(), ~a() run here',
      0.35,
      easeInOutCubic
    );

    const leftCol = createRef<Layout>();
    const rightCol = createRef<Layout>();

    yield* waitUntil(wordTime(b, /\bapplication\b|\bawesome\b|\bleaks\b/i, 0.72));
    yield* codeBox().y(-115, 0.4, easeInOutCubic);

    stageRef().add(
      <Layout x={0} y={240} width={1440} direction={'row'} justifyContent={'space-between'} layout>
        <Layout ref={leftCol} opacity={0} direction={'column'} alignItems={'start'} gap={12} layout>
          <Txt text={'Great for apps'} marginBottom={6} fontFamily={THEME.fontSans} fontSize={38} fontWeight={700} fill={MINIMAL_TEXT} />
          <Txt text={'•  Automatic cleanup (RAII)'} fontFamily={THEME.fontSans} fontSize={28} fill={MINIMAL_SUBTEXT} />
          <Txt text={'•  Prevents whole classes of leaks'} fontFamily={THEME.fontSans} fontSize={28} fill={MINIMAL_SUBTEXT} />
        </Layout>
        <Layout ref={rightCol} opacity={0} direction={'column'} alignItems={'end'} gap={12} layout>
          <Txt text={'Problem for systems'} marginBottom={6} fontFamily={THEME.fontSans} fontSize={38} fontWeight={700} fill={MINIMAL_TEXT} />
          <Txt text={'OS kernels, drivers, hard real-time  •'} fontFamily={THEME.fontSans} fontSize={28} fill={MINIMAL_SUBTEXT} />
          <Txt text={'Cannot read a line and know its cost  •'} fontFamily={THEME.fontSans} fontSize={28} fill={MINIMAL_SUBTEXT} />
        </Layout>
      </Layout>
    );

    yield* leftCol().opacity(1, 0.3, easeOutCubic);
    yield* waitUntil(wordTime(b, /\bkernel\b|\bdriver\b|real-time/i, 0.84));
    yield* rightCol().opacity(1, 0.3, easeOutCubic);
  }

  // =========================================================================
  // BEAT 2: 2. THE HEADER COPY-PASTE TAX (Imperative Live White Counter)
  // =========================================================================
  {
    const b = beats[2];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);
    yield* showChapterTitle('2. The Header Copy-Paste Tax', 0.3);

    const codeBox = createRef<Rect>();
    const countTxt = createRef<Txt>();
    const subTxt = createRef<Txt>();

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
      <Layout x={0} y={145} direction={'column'} alignItems={'center'} gap={18} layout>
        <Txt
          ref={countTxt}
          text={'3 lines'}
          opacity={0}
          fontFamily={THEME.fontSans}
          fontSize={74}
          fontWeight={700}
          fill={MINIMAL_TEXT}
        />
        <Txt
          ref={subTxt}
          text={'pasted into a single file before compilation starts'}
          opacity={0}
          fontFamily={THEME.fontSans}
          fontSize={29}
          fill={MINIMAL_MUTED}
        />
      </Layout>
    );

    yield* codeBox().opacity(1, 0.3, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bpastes\b|\bthousands\b|\bvector\b/i, 0.16));
    yield* all(
      countTxt().opacity(1, 0.25, easeOutCubic),
      subTxt().opacity(1, 0.25, easeOutCubic)
    );
    yield* tween(1.0, (t) => {
      const val = Math.round(3 + (38420 - 3) * easeOutCubic(t));
      countTxt().text(`${val.toLocaleString()} lines`);
    });

    yield* waitUntil(wordTime(b, /\bfifty\b|\.cpp|\bmultiply\b/i, 0.38));
    subTxt().text('× 50 .cpp files  (re-parsed from scratch in every unit)');
    yield* tween(1.2, (t) => {
      const val = Math.round(38420 + (1921000 - 38420) * easeInOutCubic(t));
      countTxt().text(`${val.toLocaleString()}+ lines`);
    });

    yield* waitUntil(wordTime(b, /C\+\+20|\bModules\b|\btwenty\b/i, 0.72));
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
      <Layout x={0} y={-70} width={920} direction={'column'} alignItems={'start'} gap={18} layout>
        <Txt ref={modHead} text={'C++20 Modules:'} marginBottom={8} opacity={0} fontFamily={THEME.fontSans} fontSize={44} fontWeight={700} fill={MINIMAL_TEXT} />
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
    // Word-boundary \bbuild\b so it NEVER fires early on "rebuilds"!
    yield* waitUntil(wordTime(b, /\bbuild\b|\blibraries\b|\blag\b/i, 0.86));
    yield* mb2().opacity(1, 0.28, easeOutCubic);
  }

  // =========================================================================
  // BEAT 3: 3. NO STABLE ABI (Synced Morph + Minimal FFI Statement)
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

    // Mid-beat micro-progression so `int add(int a, int b);` never sits frozen for 9s
    yield* waitUntil(wordTime(b, /overload|template|mangle/i, 0.14));
    yield* codeRef().code(
      'int add(int a, int b);\n// What symbol name does the compiler emit?',
      0.32,
      easeInOutCubic
    );

    // Wait for "add" / "_Z3addii" / "GCC" (not early "mangled") + update lineHeight with fontSize
    yield* waitUntil(wordTime(b, /\badd\b|_Z3addii|\bGCC\b/i, 0.28));
    yield* all(
      codeRef().fontSize(26, 0.28, easeInOutCubic),
      codeRef().lineHeight(Math.round(26 * 1.48), 0.28, easeInOutCubic),
      codeRef().code(
        'int add(int a, int b);\n\n// GCC / Clang symbol:\n_Z3addii',
        0.35,
        easeInOutCubic
      )
    );

    yield* waitUntil(wordTime(b, /\bMSVC\b|\bdifferent\b/i, 0.38));
    yield* codeRef().code(
      'int add(int a, int b);\n\n// GCC / Clang symbol:\n_Z3addii\n\n// MSVC symbol:\n?add@@YAHHH@Z',
      0.35,
      easeInOutCubic
    );

    const abiNote = createRef<Txt>();
    stageRef().add(
      <Txt
        ref={abiNote}
        text={'Change compiler, stdlib, or flags -> binaries stop talking.'}
        x={0}
        y={245}
        opacity={0}
        fontFamily={THEME.fontSans}
        fontSize={32}
        fontWeight={600}
        fill={MINIMAL_SUBTEXT}
      />
    );
    yield* waitUntil(wordTime(b, /\bstop\b|\btalking\b|\bbinaries\b/i, 0.5));
    yield* abiNote().opacity(1, 0.3, easeOutCubic);

    // Never match "standard library" — wait for "Python" / "Rust" / "Zig" / "call"!
    yield* waitUntil(wordTime(b, /\bPython\b|\bRust\b|\bZig\b|\bcall\b/i, 0.65));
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

    const bridgeNote = createRef<Txt>();
    stageRef().add(
      <Txt
        ref={bridgeNote}
        text={'C stays the universal bridge between languages.'}
        x={0}
        y={255}
        opacity={0}
        fontFamily={THEME.fontSans}
        fontSize={30}
        fontWeight={500}
        fill={MINIMAL_MUTED}
      />
    );

    yield* langStmt().opacity(1, 0.3, easeOutCubic);
    yield* waitUntil(wordTime(b, /\bextern\b|\bescape\b|\bbridge\b/i, 0.78));
    yield* extBox().opacity(1, 0.32, easeOutCubic);
    yield* waitUntil(wordTime(b, /\buniversal\b|\bstays\b|\bput\b/i, 0.9));
    yield* bridgeNote().opacity(1, 0.28, easeOutCubic);
  }

  // =========================================================================
  // BEAT 4: A LANGUAGE OF SUBSETS + FIXED rats159 BOTTOM TIMELINE (<Layout>)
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

    stageRef().add(
      <Layout x={0} y={-85} width={1040} direction={'column'} alignItems={'start'} gap={20} layout>
        <Txt text={'Nobody writes all of C++:'} marginBottom={8} fontFamily={THEME.fontSans} fontSize={44} fontWeight={700} fill={MINIMAL_TEXT} />
        <Txt ref={b1} text={'•  Google bans exceptions  (-fno-exceptions)'} opacity={0} fontFamily={THEME.fontSans} fontSize={32} fill={MINIMAL_SUBTEXT} />
        <Txt ref={b2} text={'•  Game studios replace the standard library'} opacity={0} fontFamily={THEME.fontSans} fontSize={32} fill={MINIMAL_SUBTEXT} />
        <Txt ref={b3} text={'•  Embedded teams disable exceptions and RTTI'} opacity={0} fontFamily={THEME.fontSans} fontSize={32} fill={MINIMAL_SUBTEXT} />
        <Txt ref={b4} text={'•  C++26 adds reflection and contracts on top of 2,000+ pages'} opacity={0} fontFamily={THEME.fontSans} fontSize={32} fill={MINIMAL_SUBTEXT} />
      </Layout>
    );

    // Authentic rats159 bottom timeline: <Layout> per year (NEVER JSX Fragment <>...</> in Revideo!)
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
      <Layout ref={timelineWrap} x={0} y={365} opacity={0}>
        <Rect x={0} y={0} width={1640} height={5} fill={MINIMAL_TEXT} />
        {years.map((yr) => (
          <Layout x={yr.x} y={0}>
            <Rect x={0} y={0} width={4} height={28} fill={MINIMAL_TEXT} />
            <Txt
              text={yr.y}
              x={0}
              y={yr.top ? -40 : 40}
              fontFamily={THEME.fontMono}
              fontSize={26}
              fontWeight={700}
              fill={MINIMAL_TEXT}
            />
          </Layout>
        ))}
        <Circle ref={blueDot} x={-640} y={0} size={26} fill={MINIMAL_BLUE} />
      </Layout>
    );

    stageRef().add(
      <Txt
        ref={pagesTxt}
        text={'ISO C++ spec: ~776 pages'}
        x={0}
        y={235}
        opacity={0}
        fontFamily={THEME.fontMono}
        fontSize={30}
        fontWeight={600}
        fill={MINIMAL_MUTED}
      />
    );

    yield* waitUntil(wordTime(b, /\bGoogle\b|\bexceptions\b/i, 0.14));
    yield* b1().opacity(1, 0.25, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bGame\b|\bstandard\b/i, 0.28));
    yield* b2().opacity(1, 0.25, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bEmbedded\b|\bRTTI\b/i, 0.42));
    yield* b3().opacity(1, 0.25, easeOutCubic);

    yield* waitUntil(wordTime(b, /C\+\+26|\btwenty-six\b|\breflection\b|\bcontracts\b|\bgrowing\b/i, 0.56));
    yield* all(
      b4().opacity(1, 0.28, easeOutCubic),
      timelineWrap().opacity(1, 0.3, easeOutCubic),
      pagesTxt().opacity(1, 0.3, easeOutCubic)
    );
    yield* all(
      blueDot().x(640, 1.3, easeInOutCubic),
      tween(1.3, (t) => {
        const p = Math.round(776 + (2100 - 776) * easeInOutCubic(t));
        pagesTxt().text(`ISO C++ spec: ~${p.toLocaleString()} pages`);
      })
    );
  }

  // =========================================================================
  // BEAT 5: FAIR STEELMAN + CLEAN END-SCREEN BRIDGE (Zero Overlap With YT Card)
  // =========================================================================
  {
    const b = beats[5];
    yield* waitUntil(b.start);
    yield* clearStage(0.24);

    const closingLine1 = createRef<Txt>();
    const closingLine2 = createRef<Txt>();
    const nextCode = createRef<Rect>();
    const footnote = createRef<Txt>();

    stageRef().add(
      <Layout x={0} y={-20} direction={'column'} alignItems={'center'} gap={24} layout>
        <Txt
          ref={closingLine1}
          text={'C++ still powers browsers, game engines, and trading systems.'}
          textAlign={'center'}
          opacity={0}
          y={12}
          fontFamily={THEME.fontSans}
          fontSize={42}
          fontWeight={700}
          fill={MINIMAL_TEXT}
        />
        <Txt
          ref={closingLine2}
          text={'It just stopped being a "better C" a long time ago.'}
          textAlign={'center'}
          opacity={0}
          y={12}
          fontFamily={THEME.fontSans}
          fontSize={40}
          fontWeight={600}
          fill={MINIMAL_SUBTEXT}
        />
      </Layout>
    );

    yield* all(
      closingLine1().opacity(1, 0.32, easeOutCubic),
      closingLine1().y(0, 0.32, easeOutCubic)
    );
    yield* waitUntil(wordTime(b, /\bstopped\b|\bbetter\b|\blong\b/i, 0.28));
    yield* all(
      closingLine2().opacity(1, 0.32, easeOutCubic),
      closingLine2().y(0, 0.32, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /\bNext\b|\bPython\b|\bregex\b|\bwatch\b/i, 0.52));
    yield* all(
      closingLine1().opacity(0, 0.24, easeInCubic),
      closingLine2().opacity(0, 0.24, easeInCubic)
    );

    // Put Python teaser box on the RIGHT so YouTube's left end-screen card never covers it!
    stageRef().add(
      createMinimalCodeBox(
        "# Up next: 12 characters that freeze a server\nre.match(r'(a+)+$', 'a' * 30 + '!')",
        {
          lang: 'cpp',
          width: 720,
          fontSize: 25,
          x: 340,
          y: -10,
          opacity: 0,
          boxRef: nextCode,
        }
      )
    );
    // Point left toward the YouTube end-screen video card slot on the left
    stageRef().add(
      <Txt
        ref={footnote}
        text={'← Watch next'}
        x={-360}
        y={250}
        opacity={0}
        fontFamily={THEME.fontSans}
        fontSize={30}
        fontWeight={600}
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
