import { Audio, Code, Latex, Layout, Rect, Spline, Txt, lines } from '@revideo/2d';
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
  MINIMAL_MUTED,
  MINIMAL_TEXT,
  waitUntil,
  wordTime,
} from '../../shared/components';
import {
  createCurveSpline,
  createIeee754Bar,
  createMathPlane,
  createMathTex,
  createSerifText,
  sampleFunctionPoints,
} from '../../shared/mathComponents';
import { cppHighlighter } from '../../shared/cppHighlighter';
import type { EpisodeBeat, RenderData } from '../../shared/types';

/**
 * Math + Programming Short #1: "0x5f3759df — The Bit Hack That Beat Calculus"
 * - Pure #000000 OLED black canvas, STIX Two Text serif + MathJax <Latex> + minimal #1E1E22 code box
 * - Frame 0 opens immediately with `q_rsqrt.c` visible (zero blank frames)
 * - Word-synced via faster-whisper timestamps (wordTime / waitUntil)
 * - Subtle royalty-free studio SFX from public/sfx/
 */
export function* runMath01FastInvSqrt(
  data: RenderData,
  stageRef: ReturnType<typeof createRef<Layout>>
) {
  const beats: EpisodeBeat[] = data.beats;

  const playSfx = (name: 'tick' | 'pop' | 'whoosh' | 'chime', volume = 0.28) => {
    stageRef().add(<Audio src={`/sfx/${name}.wav`} play={true} volume={volume} />);
  };

  // =========================================================================
  // BEAT 0: FRAME-0 HOOK — `q_rsqrt.c` (`0x5f3759df`) + `1 / sqrt(x)` tease
  // =========================================================================
  const hookWin = createRef<Rect>();
  const hookCode = createRef<Code>();
  const hookMath = createRef<Latex>();
  const hookLabel = createRef<Txt>();
  {
    const b = beats[0];
    yield* waitUntil(b.start);

    stageRef().add(
      <Rect
        ref={hookWin}
        x={0}
        y={-60}
        width={910}
        opacity={1}
        radius={22}
        fill={'#1E1E22'}
        stroke={'#34343A'}
        lineWidth={1}
        direction={'column'}
        clip
        layout
      >
        <Rect
          width={'100%'}
          height={52}
          fill={'#16161A'}
          alignItems={'center'}
          justifyContent={'center'}
          layout
        >
          <Txt
            text={'q_rsqrt.c · Quake III (1999)'}
            fontFamily={THEME.fontSans}
            fontSize={22}
            fontWeight={600}
            fill={MINIMAL_MUTED}
          />
        </Rect>
        <Layout
          width={'100%'}
          padding={[36, 36]}
          alignItems={'start'}
          justifyContent={'start'}
          layout
        >
          <Code
            ref={hookCode}
            highlighter={cppHighlighter}
            fontFamily={THEME.fontMono}
            fontSize={31}
            lineHeight={48}
            code={'i = 0x5f3759df - (i >> 1);\n// what the heck?'}
          />
        </Layout>
      </Rect>
    );

    // Highlight the magic hex line when spoken
    yield* waitUntil(wordTime(b, /\b0x5f3759df\b|\bzero\b|\bfive\b|\bmagic\b/i, 0.34));
    playSfx('tick', 0.24);
    yield* hookCode().selection(lines(0), 0.24, easeOutCubic);

    // On "beat calculus" -> glide code down slightly and reveal crisp LaTeX 1/sqrt(x)
    yield* waitUntil(wordTime(b, /\bbeat\b|\bcalculus\b/i, 0.72));
    stageRef().add(
      createMathTex('{{\\frac{1}{\\sqrt{x}}}}', {
        x: 0,
        y: -360,
        fontSize: 82,
        opacity: 0,
        texRef: hookMath,
      })
    );
    stageRef().add(
      createSerifText('Inverse Square Root', {
        x: 0,
        y: -235,
        fontSize: 34,
        fontStyle: 'italic',
        fill: MINIMAL_MUTED,
        opacity: 0,
        txtRef: hookLabel,
      })
    );
    playSfx('pop', 0.26);
    yield* all(
      hookCode().selection(lines(0, 1), 0.2, easeOutCubic),
      hookWin().y(55, 0.38, easeInOutCubic),
      hookMath().opacity(1, 0.34, easeOutCubic),
      hookLabel().opacity(1, 0.34, easeOutCubic)
    );
  }

  // =========================================================================
  // BEAT 1: THE PROBLEM — Live y = 1/sqrt(x) curve on pure black
  // =========================================================================
  const plane1Ref = createRef<Layout>();
  const trueCurve1 = createRef<Spline>();
  const slowTag = createRef<Txt>();
  {
    const b = beats[1];
    yield* waitUntil(b.start);
    playSfx('whoosh', 0.2);

    yield* all(
      hookWin().opacity(0, 0.24, easeInCubic),
      hookLabel().opacity(0, 0.22, easeInCubic),
      hookMath().y(-450, 0.4, easeInOutCubic),
      hookMath().fontSize(72, 0.4, easeInOutCubic)
    );
    hookWin().remove();
    hookLabel().remove();

    const { node: planeNode, toLocal } = createMathPlane({
      x: 0,
      y: 25,
      width: 820,
      height: 520,
      xMin: 0,
      xMax: 5.5,
      yMin: 0,
      yMax: 2.6,
      showGrid: true,
      xLabel: 'x',
      yLabel: 'y',
      opacity: 0,
      planeRef: plane1Ref,
    });

    const invSqrtPts = sampleFunctionPoints(
      (x) => 1 / Math.sqrt(x),
      0.18,
      5.2,
      70,
      toLocal
    );

    stageRef().add(planeNode);
    plane1Ref().add(
      createCurveSpline(invSqrtPts, {
        stroke: THEME.mathBlue,
        lineWidth: 5,
        end: 0,
        splineRef: trueCurve1,
      })
    );

    yield* plane1Ref().opacity(1, 0.28, easeOutCubic);
    yield* trueCurve1().end(1, 1.35, easeInOutCubic);

    yield* waitUntil(wordTime(b, /\bslow\b|\bpainfully\b|\bdivision\b|\bhardware\b/i, 0.62));
    stageRef().add(
      createSerifText('~70 CPU cycles per call on 1999 hardware', {
        x: 0,
        y: 365,
        fontSize: 34,
        fontStyle: 'italic',
        fill: THEME.mathWarm,
        opacity: 0,
        txtRef: slowTag,
      })
    );
    playSfx('pop', 0.22);
    yield* slowTag().opacity(1, 0.3, easeOutCubic);
  }

  // =========================================================================
  // BEAT 2: THE SECRET LOGARITHM — Type-pun float bits to int + IEEE-754 bar
  // =========================================================================
  const punWin = createRef<Rect>();
  const punCode = createRef<Code>();
  const bitBarRef = createRef<Layout>();
  const expBoxRef = createRef<Rect>();
  const expTxtRef = createRef<Txt>();
  const mantBoxRef = createRef<Rect>();
  const mantTxtRef = createRef<Txt>();
  const logEqRef = createRef<Latex>();
  {
    const b = beats[2];
    yield* waitUntil(b.start);
    playSfx('whoosh', 0.2);

    yield* all(
      plane1Ref().opacity(0, 0.24, easeInCubic),
      slowTag().opacity(0, 0.22, easeInCubic),
      hookMath().opacity(0, 0.22, easeInCubic)
    );
    plane1Ref().remove();
    slowTag().remove();
    hookMath().remove();

    stageRef().add(
      <Rect
        ref={punWin}
        x={0}
        y={-320}
        width={880}
        opacity={0}
        radius={20}
        fill={'#1E1E22'}
        stroke={'#34343A'}
        lineWidth={1}
        padding={[26, 34]}
        alignItems={'start'}
        justifyContent={'start'}
        layout
      >
        <Code
          ref={punCode}
          highlighter={cppHighlighter}
          fontFamily={THEME.fontMono}
          fontSize={31}
          lineHeight={46}
          code={'float y = x;\nlong  i = *(long*)&y; // raw bits as int'}
        />
      </Rect>
    );

    stageRef().add(
      createIeee754Bar({
        x: 0,
        y: -35,
        width: 880,
        opacity: 0,
        barRef: bitBarRef,
        expRef: expBoxRef,
        expTxtRef,
        mantRef: mantBoxRef,
        mantTxtRef,
      })
    );

    yield* all(
      punWin().opacity(1, 0.3, easeOutCubic),
      bitBarRef().opacity(1, 0.38, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /\binteger\b|\bbits\b|\braw\b/i, 0.35));
    playSfx('tick', 0.22);
    yield* punCode().selection(lines(1), 0.22, easeOutCubic);

    yield* waitUntil(wordTime(b, /\blogarithm\b|\bbase\b|\bsecretly\b/i, 0.68));
    stageRef().add(
      createMathTex('{{\\log_2(x)}} {{\\approx}} {{E}} {{+}} {{M}}', {
        x: 0,
        y: 205,
        fontSize: 60,
        opacity: 0,
        texRef: logEqRef,
      })
    );
    playSfx('pop', 0.25);
    yield* all(
      punCode().selection(lines(0, 1), 0.2, easeOutCubic),
      logEqRef().opacity(1, 0.34, easeOutCubic)
    );
  }

  // =========================================================================
  // BEAT 3: BIT SHIFT RIGHT (`i >> 1`) & MAGIC CONSTANT -> 96.6% ACCURATE
  // =========================================================================
  const plane2Ref = createRef<Layout>();
  const trueCurve2 = createRef<Spline>();
  const guessCurve = createRef<Spline>();
  const accTxt = createRef<Txt>();
  const magicEq = createRef<Latex>();
  {
    const b = beats[3];
    yield* waitUntil(b.start);

    // Morph log2(x) -> log2(x^-1/2) = -1/2 log2(x)
    yield* logEqRef().tex(
      '{{\\log_2(x^{-1/2})}} {{=}} {{-\\frac{1}{2}}} {{\\log_2(x)}}',
      0.45,
      easeInOutCubic
    );

    // On "Shifting" -> animate exponent bits shifting right by 1
    yield* waitUntil(wordTime(b, /\bshifting\b|\bshift\b|\bright\b|\bcycle\b/i, 0.30));
    playSfx('tick', 0.28);
    yield* all(
      punCode().code(
        'long i = *(long*)&y;\ni = 0x5f3759df - (i >> 1); // ÷2 in 1 cycle',
        0.34,
        easeInOutCubic
      ),
      expBoxRef().scale(1.06, 0.16, easeOutCubic).to(1, 0.2, easeInOutCubic)
    );
    expTxtRef().text('01000000');
    mantTxtRef().text('10000000000000000000000');

    // On "Subtract / magic / ninety-six" -> transition to live accuracy plot!
    yield* waitUntil(wordTime(b, /\bsubtract\b|\bmagic\b|\bconstant\b|\bninety\b/i, 0.62));
    playSfx('whoosh', 0.2);

    yield* all(
      punWin().opacity(0, 0.24, easeInCubic),
      bitBarRef().opacity(0, 0.24, easeInCubic),
      logEqRef().opacity(0, 0.24, easeInCubic)
    );
    punWin().remove();
    bitBarRef().remove();
    logEqRef().remove();

    stageRef().add(
      createMathTex('{{i}} {{=}} {{\\mathtt{0x5f3759df}}} {{-}} {{(i \\gg 1)}}', {
        x: 0,
        y: -455,
        fontSize: 48,
        opacity: 0,
        texRef: magicEq,
      })
    );

    const { node: planeNode, toLocal } = createMathPlane({
      x: 0,
      y: -15,
      width: 820,
      height: 500,
      xMin: 0,
      xMax: 5.5,
      yMin: 0,
      yMax: 2.6,
      showGrid: true,
      xLabel: 'x',
      yLabel: 'y',
      opacity: 0,
      planeRef: plane2Ref,
    });

    const truePts = sampleFunctionPoints(
      (x) => 1 / Math.sqrt(x),
      0.18,
      5.2,
      70,
      toLocal
    );
    // Authentic initial bit-hack approximation (~3.4% oscillating error)
    const guessPts = sampleFunctionPoints(
      (x) => (1 / Math.sqrt(x)) * (1 + 0.034 * Math.sin(Math.log2(x) * Math.PI * 2)),
      0.18,
      5.2,
      70,
      toLocal
    );

    stageRef().add(planeNode);
    plane2Ref().add(
      createCurveSpline(truePts, {
        stroke: THEME.mathBlue,
        lineWidth: 4.5,
        end: 1,
        opacity: 0.9,
        splineRef: trueCurve2,
      })
    );
    plane2Ref().add(
      createCurveSpline(guessPts, {
        stroke: THEME.mathWarm,
        lineWidth: 4.5,
        lineDash: [14, 10],
        end: 0,
        splineRef: guessCurve,
      })
    );

    stageRef().add(
      createSerifText('Accuracy: 0.0%', {
        x: 0,
        y: 335,
        fontSize: 52,
        fontWeight: 700,
        fill: THEME.mathWarm,
        opacity: 0,
        txtRef: accTxt,
      })
    );

    yield* all(
      magicEq().opacity(1, 0.28, easeOutCubic),
      plane2Ref().opacity(1, 0.28, easeOutCubic),
      accTxt().opacity(1, 0.28, easeOutCubic)
    );
    yield* all(
      guessCurve().end(1, 0.85, easeInOutCubic),
      tween(0.85, (v) => {
        accTxt().text(`Accuracy: ${(96.6 * easeOutCubic(v)).toFixed(1)}%`);
      })
    );
  }

  // =========================================================================
  // BEAT 4: ONE STEP OF NEWTON'S METHOD -> 99.8% EXACT SNAP
  // =========================================================================
  const newtonWin = createRef<Rect>();
  const newtonCode = createRef<Code>();
  {
    const b = beats[4];
    yield* waitUntil(b.start);

    // Morph top formula into Newton's iteration step
    yield* magicEq().tex(
      '{{y_1}} {{=}} {{y_0}} {{\\left(\\frac{3}{2} - \\frac{x}{2} y_0^2\\right)}}',
      0.42,
      easeInOutCubic
    );

    stageRef().add(
      <Rect
        ref={newtonWin}
        x={0}
        y={-325}
        width={880}
        opacity={0}
        radius={18}
        fill={'#1E1E22'}
        stroke={'#34343A'}
        lineWidth={1}
        padding={[20, 32]}
        alignItems={'center'}
        justifyContent={'center'}
        layout
      >
        <Code
          ref={newtonCode}
          highlighter={cppHighlighter}
          fontFamily={THEME.fontMono}
          fontSize={29}
          lineHeight={42}
          code={'y = y * (1.5f - x2 * y * y); // 1 Newton step'}
        />
      </Rect>
    );

    yield* all(
      magicEq().y(-475, 0.3, easeInOutCubic),
      newtonWin().opacity(1, 0.3, easeOutCubic),
      plane2Ref().y(45, 0.34, easeInOutCubic),
      accTxt().y(375, 0.34, easeInOutCubic)
    );

    // On "snapping / ninety-nine" -> snap guess curve directly onto exact 1/sqrt(x)!
    yield* waitUntil(wordTime(b, /\bsnapping\b|\bninety\b|\bexact\b|\beight\b/i, 0.56));
    playSfx('chime', 0.32);

    const exactPts = trueCurve2().points();
    yield* all(
      guessCurve().points(exactPts, 0.55, easeInOutCubic),
      guessCurve().stroke(THEME.mathSage, 0.45, easeOutCubic),
      guessCurve().lineDash([], 0.35, easeOutCubic),
      accTxt().fill(THEME.mathSage, 0.35, easeOutCubic),
      tween(0.55, (v) => {
        const pct = 96.6 + (99.8 - 96.6) * easeOutCubic(v);
        accTxt().text(`Accuracy: ${pct.toFixed(1)}%`);
      })
    );
  }

  // =========================================================================
  // BEAT 5: PUNCHLINE + CLEAN CTA
  // =========================================================================
  {
    const b = beats[5];
    yield* waitUntil(b.start);
    playSfx('whoosh', 0.18);

    yield* all(
      magicEq().opacity(0, 0.24, easeInCubic),
      newtonWin().opacity(0, 0.24, easeInCubic),
      plane2Ref().opacity(0, 0.24, easeInCubic),
      accTxt().opacity(0, 0.24, easeInCubic)
    );
    magicEq().remove();
    newtonWin().remove();
    plane2Ref().remove();
    accTxt().remove();

    const line1 = createRef<Txt>();
    const line2 = createRef<Txt>();
    const hexPunch = createRef<Txt>();
    const subCta = createRef<Txt>();

    stageRef().add(
      <Layout
        x={0}
        y={-85}
        width={900}
        direction={'column'}
        alignItems={'center'}
        gap={24}
        layout
      >
        <Txt
          ref={line1}
          text={'4 instructions.'}
          opacity={0}
          y={14}
          fontFamily={THEME.fontSerif}
          fontSize={72}
          fontWeight={700}
          fill={MINIMAL_TEXT}
        />
        <Txt
          ref={line2}
          text={'Zero division.'}
          opacity={0}
          y={14}
          fontFamily={THEME.fontSerif}
          fontSize={72}
          fontWeight={700}
          fill={MINIMAL_TEXT}
        />
        <Txt
          ref={hexPunch}
          text={'0x5f3759df'}
          marginTop={14}
          opacity={0}
          y={14}
          fontFamily={THEME.fontMono}
          fontSize={52}
          fontWeight={700}
          fill={THEME.mathWarm}
        />
        <Txt
          ref={subCta}
          text={'Subscribe for more Math + Code'}
          marginTop={48}
          opacity={0}
          y={12}
          fontFamily={THEME.fontSans}
          fontSize={32}
          fontWeight={600}
          fill={MINIMAL_MUTED}
        />
      </Layout>
    );

    playSfx('pop', 0.22);
    yield* all(line1().opacity(1, 0.24, easeOutCubic), line1().y(0, 0.24, easeOutCubic));

    yield* waitUntil(wordTime(b, /\bzero\b|\bdivision\b/i, 0.24));
    playSfx('tick', 0.24);
    yield* all(line2().opacity(1, 0.24, easeOutCubic), line2().y(0, 0.24, easeOutCubic));

    yield* waitUntil(wordTime(b, /\belegance\b|\bhidden\b|\bvideo\b|\bgame\b/i, 0.52));
    yield* all(
      hexPunch().opacity(1, 0.28, easeOutCubic),
      hexPunch().y(0, 0.28, easeOutCubic)
    );

    yield* waitUntil(wordTime(b, /\bsubscribe\b|\bmore\b/i, 0.78));
    yield* all(subCta().opacity(1, 0.28, easeOutCubic), subCta().y(0, 0.28, easeOutCubic));
  }
}
