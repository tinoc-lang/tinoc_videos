import { Code, Layout, Rect, Txt, lines } from '@revideo/2d';
import {
  all,
  createRef,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  waitFor,
} from '@revideo/core';
import { THEME } from '../../shared/theme';
import {
  MINIMAL_MUTED,
  MINIMAL_TEXT,
  waitUntil,
  wordTime,
} from '../../shared/components';
import { cppHighlighter } from '../../shared/cppHighlighter';
import type { EpisodeBeat, RenderData } from '../../shared/types';

/**
 * Perfected vertical YouTube Short promo for cpp01 ("Why C++ Failed to Become a 'Better C'").
 * QA-audited against 50 frames across 3 parallel subagents (v7):
 * - Frame 0 opens immediately with `main.c` visible (no blank black first frame)
 * - Clean 4-line Beat 0 -> 4-line morph (no misaligned carets, no vertical height jump)
 * - Valid C++ member `T& operator=(const T& b)` inside `struct T` with synchronized `main.cpp` flip
 * - Exact `cpp01` figures: 3 headers (~38,420 lines) + GCC/Clang `_Z3addii` & MSVC `?add@@YAHHH@Z`
 * - Deeper matte `#222225` code interior so unselected dimmed lines stay legible on mobile
 * - Word-synced staggered punchline (`Linux.` `Git.` / `SQLite.` `Python.`) with true center `x={0}`
 * - Clean centered CTA with spaced `↙` pulse returning cleanly to rest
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
        x={0}
        y={-110}
        width={900}
        opacity={1}
        radius={22}
        fill={'#222225'}
        stroke={'#3A3A3E'}
        lineWidth={1}
        direction={'column'}
        clip
        layout
      >
        <Rect
          width={'100%'}
          height={54}
          fill={'#1B1B1E'}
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
            fontSize={35}
            lineHeight={52}
            code={
              'int main(void) {\n    a = b;\n    // what does this do?\n}'
            }
          />
        </Layout>
      </Rect>
    );

    // On "copies / bytes" -> morph comment in place (same 4 lines, zero window jump)
    yield* waitUntil(wordTime(b, /\bcopies\b|\bcopy\b|\bbytes\b|\bfew\b/i, 0.42));
    yield* all(
      codeRef().fontSize(31, 0.3, easeInOutCubic),
      codeRef().lineHeight(48, 0.3, easeInOutCubic),
      codeRef().code(
        'int main(void) {\n    a = b;\n    // copies a few bytes from b to a\n}',
        0.36,
        easeInOutCubic
      )
    );
    yield* codeRef().selection(lines(1, 2), 0.24, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bsimple\b|\bno\b|\bsurprises\b/i, 0.76));
    yield* codeRef().selection(lines(0, 3), 0.22, easeOutCubic);
  }

  // =========================================================================
  // BEAT 1: THE TWIST — `main.c` -> `main.cpp` (Valid C++ `struct T` + synced flip)
  // =========================================================================
  {
    const b = beats[1];
    yield* waitUntil(b.start);

    // Flip filename IN SYNC with the code morph (no premature main.cpp on old C code)
    yield* all(
      codeRef().selection(lines(0, 11), 0.18, easeOutCubic),
      winBox().width(920, 0.36, easeInOutCubic),
      codeRef().fontSize(27, 0.34, easeInOutCubic),
      codeRef().lineHeight(42, 0.34, easeInOutCubic),
      codeRef().code(
        'struct T {\n  T& operator=(const T& b) {\n    malloc(size);  // heap alloc\n    mtx.lock();    // locks a mutex\n    run_logic();   // hidden logic\n    throw err;     // throws exception\n  }\n};\n\nint main(void) {\n  a = b;\n}',
        0.44,
        easeInOutCubic
      ),
      (function* () {
        yield* waitFor(0.14);
        yield* fileText().opacity(0, 0.08, easeInCubic);
        fileText().text('main.cpp');
        yield* all(
          fileText().opacity(1, 0.14, easeOutCubic),
          fileText().fill('#C98468', 0.16, easeOutCubic)
        );
      })()
    );
    yield* fileText().fill('#E4E4E7', 0.22, easeOutCubic);

    // Word-synced focus dimming (exact shifted line indices inside struct T)
    yield* waitUntil(wordTime(b, /\ballocate\b|\bmemory\b|\bheap\b/i, 0.32));
    yield* codeRef().selection(lines(2), 0.22, easeOutCubic);

    yield* waitUntil(wordTime(b, /\block\b|\bmutex\b/i, 0.50));
    yield* codeRef().selection(lines(3), 0.22, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bhidden\b|\blogic\b|\bcode\b|\brun\b/i, 0.66));
    yield* codeRef().selection(lines(4), 0.22, easeOutCubic);

    yield* waitUntil(wordTime(b, /\bthrow\b|\bexception\b|\berror\b/i, 0.80));
    yield* codeRef().selection(lines(5), 0.22, easeOutCubic);

    // Snap spotlight back down to `a = b;` at the bottom
    yield* waitUntil(b.start + b.speech_duration * 0.93);
    yield* codeRef().selection(lines(10), 0.2, easeOutCubic);
  }

  // =========================================================================
  // BEAT 2: THE 2 OTHER TRAPS — 3 Headers (~38,420 lines) & No Stable ABI
  // =========================================================================
  {
    const b = beats[2];
    yield* waitUntil(b.start);

    yield* all(
      codeRef().selection(lines(0, 5), 0.18, easeOutCubic),
      winBox().width(900, 0.34, easeInOutCubic),
      codeRef().fontSize(31, 0.34, easeInOutCubic),
      codeRef().lineHeight(48, 0.34, easeInOutCubic),
      codeRef().code(
        '#include <vector>\n#include <string>\n#include <iostream>\n\n// ~38,420 lines pasted\n// into EVERY .cpp file',
        0.38,
        easeInOutCubic
      )
    );

    yield* waitUntil(wordTime(b, /\btens\b|\bthousands\b|\blines\b|\bevery\b/i, 0.26));
    yield* codeRef().selection(lines(4, 5), 0.22, easeOutCubic);

    // Morph smoothly into GCC/Clang & MSVC ABI symbols inside the SAME window
    yield* waitUntil(wordTime(b, /\bstable\b|\bABI\b|\bcompiler\b|\bmangles\b/i, 0.54));
    yield* all(
      codeRef().selection(lines(0, 4), 0.18, easeOutCubic),
      codeRef().fontSize(28, 0.3, easeInOutCubic),
      codeRef().lineHeight(44, 0.3, easeInOutCubic),
      codeRef().code(
        'int add(int a, int b);\n\n// GCC / Clang: _Z3addii\n// MSVC:        ?add@@YAHHH@Z\n// no stable ABI across compilers',
        0.38,
        easeInOutCubic
      )
    );

    yield* waitUntil(wordTime(b, /\bmangles\b|\bfunction\b|\bnames\b|\bdifferently\b/i, 0.76));
    yield* codeRef().selection(lines(2, 3), 0.22, easeOutCubic);
  }

  // =========================================================================
  // BEAT 3: PUNCHLINE — Word-Synced Staggered Names + True Center `x={0}`
  // =========================================================================
  const punchWrap = createRef<Layout>();
  const linuxTxt = createRef<Txt>();
  const gitTxt = createRef<Txt>();
  const sqliteTxt = createRef<Txt>();
  const pythonTxt = createRef<Txt>();
  const plainCTxt = createRef<Txt>();
  {
    const b = beats[3];
    yield* waitUntil(b.start);

    yield* winBox().opacity(0, 0.24, easeInCubic);

    stageRef().add(
      <Layout
        ref={punchWrap}
        x={0}
        y={-120}
        width={900}
        direction={'column'}
        alignItems={'center'}
        gap={24}
        layout
      >
        <Layout direction={'row'} alignItems={'center'} justifyContent={'center'} gap={26} layout>
          <Txt
            ref={linuxTxt}
            text={'Linux.'}
            opacity={0}
            y={14}
            fontFamily={THEME.fontSans}
            fontSize={68}
            fontWeight={700}
            fill={MINIMAL_TEXT}
          />
          <Txt
            ref={gitTxt}
            text={'Git.'}
            opacity={0}
            y={14}
            fontFamily={THEME.fontSans}
            fontSize={68}
            fontWeight={700}
            fill={MINIMAL_TEXT}
          />
        </Layout>
        <Layout direction={'row'} alignItems={'center'} justifyContent={'center'} gap={26} layout>
          <Txt
            ref={sqliteTxt}
            text={'SQLite.'}
            opacity={0}
            y={14}
            fontFamily={THEME.fontSans}
            fontSize={68}
            fontWeight={700}
            fill={MINIMAL_TEXT}
          />
          <Txt
            ref={pythonTxt}
            text={'Python.'}
            opacity={0}
            y={14}
            fontFamily={THEME.fontSans}
            fontSize={68}
            fontWeight={700}
            fill={MINIMAL_TEXT}
          />
        </Layout>
        <Txt
          ref={plainCTxt}
          text={'Still choose plain C.'}
          textAlign={'center'}
          marginTop={14}
          opacity={0}
          y={16}
          fontFamily={THEME.fontSans}
          fontSize={46}
          fontWeight={600}
          fill={'#C98468'}
        />
      </Layout>
    );

    // Pop each project name right as spoken (zero frozen hold)
    yield* waitUntil(wordTime(b, /\blinux\b/i, 0.14));
    yield* all(
      linuxTxt().opacity(1, 0.22, easeOutCubic),
      linuxTxt().y(0, 0.22, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /\bgit\b|\bget\b/i, 0.28));
    yield* all(
      gitTxt().opacity(1, 0.22, easeOutCubic),
      gitTxt().y(0, 0.22, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /\bsqlite\b|\blite\b/i, 0.40));
    yield* all(
      sqliteTxt().opacity(1, 0.22, easeOutCubic),
      sqliteTxt().y(0, 0.22, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /\bpython\b/i, 0.54));
    yield* all(
      pythonTxt().opacity(1, 0.22, easeOutCubic),
      pythonTxt().y(0, 0.22, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /\bstill\b|\bchoose\b|\bplain\b|\bC\b/i, 0.70));
    yield* all(
      plainCTxt().opacity(1, 0.28, easeOutCubic),
      plainCTxt().y(0, 0.28, easeOutCubic)
    );
  }

  // =========================================================================
  // BEAT 4: CTA — Centered Stack + Spaced `↙` Pointer + Clean Rest State
  // =========================================================================
  {
    const b = beats[4];
    yield* waitUntil(b.start);

    // Glide punchline gently upward to make room for the CTA
    yield* punchWrap().y(-240, 0.34, easeInOutCubic);

    const ctaWrap = createRef<Layout>();
    const arrowTxt = createRef<Txt>();
    const subTxt = createRef<Txt>();

    stageRef().add(
      <Layout
        ref={ctaWrap}
        x={0}
        y={155}
        width={880}
        opacity={0}
        direction={'column'}
        alignItems={'center'}
        gap={18}
        layout
      >
        <Txt
          text={'Full breakdown video'}
          textAlign={'center'}
          fontFamily={THEME.fontSans}
          fontSize={44}
          fontWeight={700}
          fill={MINIMAL_TEXT}
        />
        <Txt
          text={'Tap the button below my channel name'}
          textAlign={'center'}
          fontFamily={THEME.fontSans}
          fontSize={29}
          fontWeight={500}
          fill={MINIMAL_MUTED}
        />
        <Txt
          ref={arrowTxt}
          text={'↙'}
          textAlign={'center'}
          marginTop={4}
          marginBottom={18}
          fontFamily={THEME.fontSans}
          fontSize={58}
          fontWeight={700}
          fill={'#C98468'}
          x={0}
          y={0}
        />
        <Txt
          ref={subTxt}
          text={'Like & Subscribe for more'}
          textAlign={'center'}
          opacity={0}
          y={12}
          fontFamily={THEME.fontSans}
          fontSize={31}
          fontWeight={600}
          fill={'#D6D6DC'}
        />
      </Layout>
    );

    yield* ctaWrap().opacity(1, 0.32, easeOutCubic);

    // Gentle diagonal pulse toward YouTube's bottom-left Related Video pill
    yield* all(
      arrowTxt().x(-14, 0.44, easeInOutCubic),
      arrowTxt().y(12, 0.44, easeInOutCubic)
    );
    yield* all(
      arrowTxt().x(0, 0.44, easeInOutCubic),
      arrowTxt().y(0, 0.44, easeInOutCubic)
    );

    // Reveal "Like & Subscribe for more" right when spoken
    yield* waitUntil(wordTime(b, /\blike\b|\bsubscribe\b/i, 0.68));
    yield* all(
      subTxt().opacity(1, 0.28, easeOutCubic),
      subTxt().y(0, 0.28, easeOutCubic),
      arrowTxt().x(-14, 0.44, easeInOutCubic),
      arrowTxt().y(12, 0.44, easeInOutCubic)
    );
    // Return cleanly to rest so the final frame never freezes mid-pulse
    yield* all(
      arrowTxt().x(0, 0.44, easeInOutCubic),
      arrowTxt().y(0, 0.44, easeInOutCubic)
    );
  }
}
