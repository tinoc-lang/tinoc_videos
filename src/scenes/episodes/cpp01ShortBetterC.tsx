import { Code, Layout, Rect, Txt, lines } from '@revideo/2d';
import {
  all,
  createRef,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
} from '@revideo/core';
import { THEME } from '../../shared/theme';
import {
  MINIMAL_CODE_BG,
  MINIMAL_MUTED,
  MINIMAL_TEXT,
  waitUntil,
  wordTime,
} from '../../shared/components';
import { cppHighlighter } from '../../shared/cppHighlighter';
import type { EpisodeBeat, RenderData } from '../../shared/types';

/**
 * 30-second vertical YouTube Short promo for cpp01 ("Why C++ Failed to Become a 'Better C'").
 * Pure @awesome.rats159 minimal style:
 * - Flat neutral matte dark canvas (#141416) — zero blue-gray chroma shift, zero shadowBlur
 * - Single living code window (#2E2E30 + #232326 filename bar, zero traffic lights)
 * - Continuous in-place codeRef().code() morphing + codeRef().selection() focus dimming
 * - Safe-area positioned above YouTube's bottom-left Related Video button & right-side UI
 */
export function* runCpp01ShortBetterC(
  data: RenderData,
  stageRef: ReturnType<typeof createRef<Layout>>
) {
  const beats: EpisodeBeat[] = data.beats;

  const winBox = createRef<Rect>();
  const fileText = createRef<Txt>();
  const codeRef = createRef<Code>();

  // =========================================================================
  // BEAT 0: 1-SECOND HOOK — `main.c` (`a = b;`)
  // =========================================================================
  {
    const b = beats[0];
    yield* waitUntil(b.start);

    stageRef().add(
      <Rect
        ref={winBox}
        x={0}
        y={-110}
        width={880}
        opacity={0}
        radius={22}
        fill={MINIMAL_CODE_BG}
        stroke={'#3A3A3E'}
        lineWidth={1}
        direction={'column'}
        clip
        layout
      >
        <Rect
          width={'100%'}
          height={54}
          fill={'#232326'}
          alignItems={'center'}
          justifyContent={'center'}
          layout
        >
          <Txt
            ref={fileText}
            text={'main.c'}
            fontFamily={THEME.fontSans}
            fontSize={24}
            fontWeight={600}
            fill={'#E4E4E7'}
          />
        </Rect>
        <Layout
          width={'100%'}
          padding={[34, 38]}
          alignItems={'start'}
          justifyContent={'start'}
          layout
        >
          <Code
            ref={codeRef}
            highlighter={cppHighlighter}
            fontFamily={THEME.fontMono}
            fontSize={36}
            lineHeight={54}
            code={
              'int main(void) {\n    a = b;\n    // what does this do?\n    // ^^^^^^\n}'
            }
          />
        </Layout>
      </Rect>
    );

    yield* winBox().opacity(1, 0.22, easeOutCubic);

    // On "copy / bytes" -> morph comment in place + focus-dim onto `a = b;`
    yield* waitUntil(wordTime(b, /\bcopy\b|\bbytes\b|\bfew\b/i, 0.42));
    yield* all(
      codeRef().fontSize(31, 0.28, easeInOutCubic),
      codeRef().lineHeight(46, 0.28, easeInOutCubic),
      codeRef().code(
        'int main(void) {\n    a = b;\n    // copies a few bytes from b to a\n}',
        0.34,
        easeInOutCubic
      )
    );
    yield* codeRef().selection(lines(1, 2), 0.22, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bzero\b|\bsurprises\b/i, 0.8));
    yield* codeRef().selection(lines(0, 3), 0.2, easeOutCubic);
  }

  // =========================================================================
  // BEAT 1: THE TWIST — `main.c` -> `main.cpp` (Continuous Upward Expansion)
  // =========================================================================
  {
    const b = beats[1];
    yield* waitUntil(b.start);

    // Flip filename main.c -> main.cpp with subtle warm highlight
    fileText().text('main.cpp');
    yield* all(
      fileText().fill('#C98468', 0.16, easeOutCubic),
      winBox().width(930, 0.34, easeInOutCubic),
      codeRef().fontSize(26, 0.32, easeInOutCubic),
      codeRef().lineHeight(40, 0.32, easeInOutCubic),
      codeRef().code(
        'void operator=(const T& b) {\n    malloc(size);   // heap alloc\n    mtx.lock();     // locks a mutex\n    run_logic();    // hidden logic\n    throw err;      // throws error\n}\n\nint main(void) {\n    a = b;\n}',
        0.42,
        easeInOutCubic
      )
    );
    yield* fileText().fill('#E4E4E7', 0.2, easeOutCubic);

    // Word-synced focus dimming (exact rats159 screenshot technique)
    yield* waitUntil(wordTime(b, /\ballocate\b|\bmemory\b|\bheap\b/i, 0.34));
    yield* codeRef().selection(lines(1), 0.2, easeOutCubic);

    yield* waitUntil(wordTime(b, /\block\b|\bmutex\b/i, 0.52));
    yield* codeRef().selection(lines(2), 0.2, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bhidden\b|\blogic\b|\brun\b/i, 0.68));
    yield* codeRef().selection(lines(3), 0.2, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bthrow\b|\bexception\b/i, 0.82));
    yield* codeRef().selection(lines(4), 0.2, easeOutCubic);

    // Brief snap back to `a = b;` right at end of Beat 1
    yield* waitUntil(b.start + b.speech_duration * 0.94);
    yield* codeRef().selection(lines(8), 0.18, easeOutCubic);
  }

  // =========================================================================
  // BEAT 2: THE 2 OTHER TRAPS — Headers & Broken ABI (Same Living Code Box)
  // =========================================================================
  {
    const b = beats[2];
    yield* waitUntil(b.start);

    // Morph smoothly into #include <vector>
    yield* all(
      codeRef().selection(lines(0, 3), 0.16, easeOutCubic),
      winBox().width(900, 0.32, easeInOutCubic),
      codeRef().fontSize(32, 0.32, easeInOutCubic),
      codeRef().lineHeight(48, 0.32, easeInOutCubic),
      codeRef().code(
        '#include <vector>\n\n// pastes 40,000+ lines\n// into EVERY .cpp file',
        0.36,
        easeInOutCubic
      )
    );

    yield* waitUntil(wordTime(b, /\bthousands\b|\blines\b|\bevery\b/i, 0.26));
    yield* codeRef().selection(lines(2, 3), 0.2, easeOutCubic);

    // Morph smoothly into ABI / _Z3addii inside the SAME code window
    yield* waitUntil(wordTime(b, /\bbroken\b|\bABI\b|\bmangles\b/i, 0.56));
    yield* all(
      codeRef().selection(lines(0, 3), 0.16, easeOutCubic),
      codeRef().fontSize(30, 0.28, easeInOutCubic),
      codeRef().lineHeight(46, 0.28, easeInOutCubic),
      codeRef().code(
        'int add(int a, int b);\n\n// compiled as: _Z3addii\n// no stable ABI across compilers',
        0.36,
        easeInOutCubic
      )
    );

    yield* waitUntil(wordTime(b, /\bmangles\b|\bfunction\b|\bnames\b/i, 0.78));
    yield* codeRef().selection(lines(2), 0.2, easeOutCubic);
  }

  // =========================================================================
  // BEAT 3: PUNCHLINE + TAP BUTTON BELOW CHANNEL NAME CTA
  // =========================================================================
  {
    const b = beats[3];
    yield* waitUntil(b.start);

    // Fade out code window smoothly
    yield* winBox().opacity(0, 0.24, easeInCubic);

    const namesTxt = createRef<Txt>();
    const plainCTxt = createRef<Txt>();
    const ctaWrap = createRef<Layout>();
    const arrowTxt = createRef<Txt>();

    stageRef().add(
      <Layout
        x={0}
        y={-150}
        width={920}
        direction={'column'}
        alignItems={'center'}
        gap={34}
        layout
      >
        <Txt
          ref={namesTxt}
          text={'Linux. Git.\nSQLite. Python.'}
          textAlign={'center'}
          opacity={0}
          y={16}
          fontFamily={THEME.fontSans}
          fontSize={68}
          lineHeight={86}
          fontWeight={700}
          fill={MINIMAL_TEXT}
        />
        <Txt
          ref={plainCTxt}
          text={'Still choose plain C.'}
          textAlign={'center'}
          opacity={0}
          y={16}
          fontFamily={THEME.fontSans}
          fontSize={46}
          fontWeight={600}
          fill={'#C98468'}
        />
      </Layout>
    );

    stageRef().add(
      <Layout
        ref={ctaWrap}
        x={0}
        y={210}
        width={880}
        opacity={0}
        direction={'column'}
        alignItems={'center'}
        gap={14}
        layout
      >
        <Txt
          text={'Full breakdown video'}
          textAlign={'center'}
          fontFamily={THEME.fontSans}
          fontSize={40}
          fontWeight={700}
          fill={MINIMAL_TEXT}
        />
        <Txt
          text={'Tap the button below my channel name'}
          textAlign={'center'}
          fontFamily={THEME.fontSans}
          fontSize={28}
          fontWeight={500}
          fill={MINIMAL_MUTED}
        />
        <Txt
          ref={arrowTxt}
          text={'↓'}
          textAlign={'center'}
          fontFamily={THEME.fontSans}
          fontSize={48}
          fontWeight={700}
          fill={'#C98468'}
          y={0}
        />
      </Layout>
    );

    yield* all(
      namesTxt().opacity(1, 0.3, easeOutCubic),
      namesTxt().y(0, 0.3, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /\bplain\b|\bchoose\b|\bC\b/i, 0.28));
    yield* all(
      plainCTxt().opacity(1, 0.28, easeOutCubic),
      plainCTxt().y(0, 0.28, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /\bfull\b|\bvideo\b|\bmade\b/i, 0.52));
    yield* ctaWrap().opacity(1, 0.32, easeOutCubic);

    // Subtle, clean downward glide pulse toward YouTube's bottom-left Related Video pill
    yield* arrowTxt().y(14, 0.38, easeInOutCubic);
    yield* arrowTxt().y(0, 0.38, easeInOutCubic);
    yield* arrowTxt().y(14, 0.38, easeInOutCubic);
    yield* arrowTxt().y(0, 0.38, easeInOutCubic);
  }
}
