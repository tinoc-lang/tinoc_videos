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
 * Perfected vertical YouTube Short promo for cpp01 ("Why C++ Failed to Become a 'Better C'").
 * QA-audited against 48 frames (v6):
 * - Frame 0 opens immediately with `main.c` visible (no blank black first frame)
 * - Resets `codeRef().selection(lines(0, 9))` on Beat 1 expansion (fixes stale dim on lines 4-9)
 * - Safe-area positioned (`x: -28`, max width 880px) cleanly inside mobile Shorts rail
 * - Split Beat 3 (Punchline) + Beat 4 (CTA) with bottom-left `↙` pointer & Like/Subscribe motion
 *   so there are zero frozen frames at the end
 * - Flat neutral matte dark canvas (#141416), zero shadowBlur, BT.709 polished in render.mjs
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
  // BEAT 0: 1-SECOND HOOK — `main.c` (`a = b;`) — Visible immediately on frame 0
  // =========================================================================
  {
    const b = beats[0];
    yield* waitUntil(b.start);

    stageRef().add(
      <Rect
        ref={winBox}
        x={-28}
        y={-110}
        width={850}
        opacity={1}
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
          padding={[34, 36]}
          alignItems={'start'}
          justifyContent={'start'}
          layout
        >
          <Code
            ref={codeRef}
            highlighter={cppHighlighter}
            fontFamily={THEME.fontMono}
            fontSize={35}
            lineHeight={52}
            code={
              'int main(void) {\n    a = b;\n    // what does this do?\n    // ^^^^^^\n}'
            }
          />
        </Layout>
      </Rect>
    );

    // On "copies / bytes" -> morph comment in place + focus-dim onto `a = b;`
    yield* waitUntil(wordTime(b, /\bcopies\b|\bcopy\b|\bbytes\b|\bfew\b/i, 0.44));
    yield* all(
      codeRef().fontSize(30, 0.3, easeInOutCubic),
      codeRef().lineHeight(46, 0.3, easeInOutCubic),
      codeRef().code(
        'int main(void) {\n    a = b;\n    // copies a few bytes from b to a\n}',
        0.36,
        easeInOutCubic
      )
    );
    yield* codeRef().selection(lines(1, 2), 0.24, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bsimple\b|\bno\b|\bsurprises\b/i, 0.78));
    yield* codeRef().selection(lines(0, 3), 0.22, easeOutCubic);
  }

  // =========================================================================
  // BEAT 1: THE TWIST — `main.c` -> `main.cpp` (Full 10-line reset + spotlight)
  // =========================================================================
  {
    const b = beats[1];
    yield* waitUntil(b.start);

    // Flip filename main.c -> main.cpp AND reset selection to all 10 lines (0..9)!
    fileText().text('main.cpp');
    yield* all(
      codeRef().selection(lines(0, 9), 0.2, easeOutCubic),
      fileText().fill('#C98468', 0.18, easeOutCubic),
      winBox().width(880, 0.36, easeInOutCubic),
      codeRef().fontSize(25, 0.34, easeInOutCubic),
      codeRef().lineHeight(39, 0.34, easeInOutCubic),
      codeRef().code(
        'void operator=(const T& b) {\n    malloc(size);   // heap alloc\n    mtx.lock();     // locks a mutex\n    run_logic();    // hidden logic\n    throw err;      // throws error\n}\n\nint main(void) {\n    a = b;\n}',
        0.44,
        easeInOutCubic
      )
    );
    yield* fileText().fill('#E4E4E7', 0.22, easeOutCubic);

    // Word-synced focus dimming (exact rats159 screenshot technique)
    yield* waitUntil(wordTime(b, /\ballocate\b|\bmemory\b|\bheap\b/i, 0.32));
    yield* codeRef().selection(lines(1), 0.22, easeOutCubic);

    yield* waitUntil(wordTime(b, /\block\b|\bmutex\b/i, 0.50));
    yield* codeRef().selection(lines(2), 0.22, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bhidden\b|\bcode\b|\blogic\b|\brun\b/i, 0.66));
    yield* codeRef().selection(lines(3), 0.22, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bthrow\b|\berror\b|\bexception\b/i, 0.80));
    yield* codeRef().selection(lines(4), 0.22, easeOutCubic);

    // Snap spotlight back down to `a = b;` at the bottom
    yield* waitUntil(b.start + b.speech_duration * 0.93);
    yield* codeRef().selection(lines(8), 0.2, easeOutCubic);
  }

  // =========================================================================
  // BEAT 2: THE 2 OTHER TRAPS — Headers & Broken ABI (Same Living Code Box)
  // =========================================================================
  {
    const b = beats[2];
    yield* waitUntil(b.start);

    yield* all(
      codeRef().selection(lines(0, 3), 0.18, easeOutCubic),
      winBox().width(850, 0.34, easeInOutCubic),
      codeRef().fontSize(31, 0.34, easeInOutCubic),
      codeRef().lineHeight(47, 0.34, easeInOutCubic),
      codeRef().code(
        '#include <vector>\n\n// pastes 40,000+ lines\n// into EVERY .cpp file',
        0.38,
        easeInOutCubic
      )
    );

    yield* waitUntil(wordTime(b, /\bthousands\b|\blines\b|\bevery\b/i, 0.26));
    yield* codeRef().selection(lines(2, 3), 0.22, easeOutCubic);

    // Morph smoothly into ABI / _Z3addii inside the SAME code window
    yield* waitUntil(wordTime(b, /\bbroken\b|\bABI\b|\bchanges\b|\bmangles\b/i, 0.56));
    yield* all(
      codeRef().selection(lines(0, 3), 0.18, easeOutCubic),
      codeRef().fontSize(29, 0.3, easeInOutCubic),
      codeRef().lineHeight(45, 0.3, easeInOutCubic),
      codeRef().code(
        'int add(int a, int b);\n\n// compiled as: _Z3addii\n// no stable ABI across compilers',
        0.38,
        easeInOutCubic
      )
    );

    yield* waitUntil(wordTime(b, /\bmangles\b|\bchanges\b|\bfunction\b|\bnames\b/i, 0.78));
    yield* codeRef().selection(lines(2), 0.22, easeOutCubic);
  }

  // =========================================================================
  // BEAT 3: PUNCHLINE — Linux, Git, SQLite, Python still choose plain C
  // =========================================================================
  const namesTxt = createRef<Txt>();
  const plainCTxt = createRef<Txt>();
  const punchWrap = createRef<Layout>();
  {
    const b = beats[3];
    yield* waitUntil(b.start);

    yield* winBox().opacity(0, 0.24, easeInCubic);

    stageRef().add(
      <Layout
        ref={punchWrap}
        x={-20}
        y={-120}
        width={880}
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
          y={18}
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
          y={18}
          fontFamily={THEME.fontSans}
          fontSize={46}
          fontWeight={600}
          fill={'#C98468'}
        />
      </Layout>
    );

    yield* all(
      namesTxt().opacity(1, 0.32, easeOutCubic),
      namesTxt().y(0, 0.32, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /\bplain\b|\bchoose\b|\bC\b/i, 0.56));
    yield* all(
      plainCTxt().opacity(1, 0.3, easeOutCubic),
      plainCTxt().y(0, 0.3, easeOutCubic)
    );
  }

  // =========================================================================
  // BEAT 4: CTA — Full Video (Bottom-Left `↙` Pointer) + Like & Subscribe
  // =========================================================================
  {
    const b = beats[4];
    yield* waitUntil(b.start);

    // Glide punchline gently upward to make room for the CTA
    yield* punchWrap().y(-220, 0.34, easeInOutCubic);

    const ctaWrap = createRef<Layout>();
    const arrowTxt = createRef<Txt>();
    const subTxt = createRef<Txt>();

    stageRef().add(
      <Layout
        ref={ctaWrap}
        x={-20}
        y={150}
        width={860}
        opacity={0}
        direction={'column'}
        alignItems={'center'}
        gap={16}
        layout
      >
        <Txt
          text={'Full breakdown video'}
          textAlign={'center'}
          fontFamily={THEME.fontSans}
          fontSize={42}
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
          text={'↙'}
          textAlign={'center'}
          fontFamily={THEME.fontSans}
          fontSize={56}
          fontWeight={700}
          fill={'#C98468'}
          x={-40}
          y={0}
        />
        <Txt
          ref={subTxt}
          text={'Like & Subscribe for more'}
          textAlign={'center'}
          opacity={0}
          y={12}
          fontFamily={THEME.fontSans}
          fontSize={30}
          fontWeight={600}
          fill={'#D6D6DC'}
        />
      </Layout>
    );

    yield* ctaWrap().opacity(1, 0.32, easeOutCubic);

    // Gentle diagonal pulse toward YouTube's bottom-left Related Video pill
    yield* all(
      arrowTxt().x(-54, 0.42, easeInOutCubic),
      arrowTxt().y(14, 0.42, easeInOutCubic)
    );
    yield* all(
      arrowTxt().x(-40, 0.42, easeInOutCubic),
      arrowTxt().y(0, 0.42, easeInOutCubic)
    );

    // Reveal "Like & Subscribe for more" right when spoken
    yield* waitUntil(wordTime(b, /\blike\b|\bsubscribe\b/i, 0.68));
    yield* all(
      subTxt().opacity(1, 0.28, easeOutCubic),
      subTxt().y(0, 0.28, easeOutCubic),
      arrowTxt().x(-54, 0.42, easeInOutCubic),
      arrowTxt().y(14, 0.42, easeInOutCubic)
    );
    yield* all(
      arrowTxt().x(-40, 0.42, easeInOutCubic),
      arrowTxt().y(0, 0.42, easeInOutCubic)
    );
    yield* all(
      arrowTxt().x(-54, 0.42, easeInOutCubic),
      arrowTxt().y(14, 0.42, easeInOutCubic)
    );
  }
}
