import { Audio, Circle, Code, Gradient, Latex, Layout, Line, Rect, Spline, Txt, lines } from '@revideo/2d';
import {
  all,
  createRef,
  createSignal,
  easeInCubic,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  useThread,
  waitFor,
} from '@revideo/core';
import type { Reference } from '@revideo/core';
import type { EpisodeBeat, RenderData } from '../../shared/types';
import { THEME } from '../../shared/theme';
import {
  B3_CYAN,
  B3_GOLD,
  B3_GREEN,
  B3_MUTED,
  B3_RED,
  B3_SPARK,
  B3_WHITE,
  createCurveSpline,
  createIeee754Bar,
  createMathPlane,
  createMathTex,
  createSerifText,
  createSparkBurst,
  sampleFunctionPoints,
} from '../../shared/mathComponents';
import { cppHighlighter } from '../../shared/cppHighlighter';

const SFX_TICK = '/sfx/tick.wav';
const SFX_POP = '/sfx/pop.wav';
const SFX_WHOOSH = '/sfx/whoosh.wav';
const SFX_CHIME = '/sfx/chime.wav';

function wordTime(beat: EpisodeBeat | undefined, regex: RegExp, fallbackRatio: number): number {
  if (!beat) return 0;
  if (beat.words && beat.words.length > 0) {
    const match = beat.words.find((w) => regex.test(w.word));
    if (match) return match.start;
  }
  return beat.start + beat.duration * fallbackRatio;
}

function* waitUntil(targetSec: number) {
  const delta = targetSec - useThread().time();
  if (delta > 0.004) {
    yield* waitFor(delta);
  }
}

function playSfx(_stage: Layout, _src: string) {
  // Intentionally silent in Revideo: multiple <Audio> nodes trigger FFmpeg amix gain-pumping.
}

function* flashSpark(spark: Layout) {
  spark.opacity(1);
  spark.scale(0.45);
  yield* all(
    spark.scale(1.35, 0.28, easeOutCubic),
    spark.opacity(0, 0.34, easeOutCubic)
  );
}

/**
 * Math Short 01 — 0x5f3759df: The Bit Hack That Beat Calculus (Exact 52.0s)
 * Rebuilt from the ground up combining:
 *  - cpp01-short's Frame-0 visible persistent `#222225` code window, in-place morphs,
 *    2-second kinetic rhythm, zero shadowBlur, and high-contrast CTA
 *  - 3Blue1Brown's STIX Two Text serif typography, properly spaced multi-color MathJax LaTeX,
 *    numbered axes, metallic IEEE-754 bit blocks, animated carry-bit shift, and zoomed Newton snap.
 */
export function* runMath01FastInvSqrt(data: RenderData, stageRef: Reference<Layout>) {
  const stage = stageRef();
  const [b0, b1, b2, b3, b4, b5] = data.beats;

  // =========================================================================
  // PERSISTENT cpp01-STYLE CODE WINDOW — VISIBLE IMMEDIATELY ON FRAME 0
  // =========================================================================
  const hookTitle = createRef<Txt>();
  const winBox = createRef<Rect>();
  const fileText = createRef<Txt>();
  const codeRef = createRef<Code>();

  stage.add(
    <>
      {createSerifText('The Bit Hack That Beat Calculus', {
        y: -415,
        fontSize: 50,
        fontWeight: 700,
        fill: B3_GOLD,
        opacity: 1,
        txtRef: hookTitle,
      })}
      <Rect
        ref={winBox}
        x={0}
        y={-145}
        width={840}
      opacity={1}
      radius={22}
      fill={'#222225'}
      stroke={'#3A3A3E'}
      lineWidth={1.2}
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
          text={'q_rsqrt.c  ·  Quake III (1999)'}
          fontFamily={THEME.fontSerif}
          fontStyle={'italic'}
          fontSize={26}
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
          fontSize={30}
          lineHeight={46}
          code={
            'float Q_rsqrt(float x) {\n  i = 0x5f3759df - (i >> 1);\n  // what does this do?\n}'
          }
        />
      </Layout>
      </Rect>
    </>
  );

  // =========================================================================
  // BEAT 0: HOOK (0.0s – ~7.0s) — Instant Frame-0 Hook + In-Place Morph
  // =========================================================================
  const hookExtras = createRef<Layout>();
  const hookTex = createRef<Latex>();
  const hookSub = createRef<Txt>();

  stage.add(
    <Layout ref={hookExtras} x={0} y={0}>
      {createMathTex('{\\color{#F4F4F6} y \\mathrel{=} \\frac{1}{\\sqrt{x}}}', {
        y: 165,
        height: 122,
        opacity: 0,
        texRef: hookTex,
      })}
      {createSerifText('It beat calculus.', {
        y: 350,
        fontSize: 64,
        fontStyle: 'italic',
        fontWeight: 600,
        fill: B3_GOLD,
        opacity: 0,
        txtRef: hookSub,
      })}
    </Layout>
  );

  // Highlight magic line immediately on "strange line"
  yield* waitUntil(wordTime(b0, /strange|line|code/i, 0.24));
  yield* codeRef().selection(lines(1), 0.25, easeOutCubic);

  // Morph comment in place + reveal crisp 1/sqrt(x) LaTeX (zero spark over text!)
  yield* waitUntil(wordTime(b0, /impossib|something/i, 0.52));
  playSfx(stage, SFX_TICK);
  hookTex().y(190);
  yield* all(
    codeRef().selection(lines(1, 2), 0.22, easeOutCubic),
    codeRef().fontSize(26, 0.3, easeInOutCubic),
    codeRef().code(
      'float Q_rsqrt(float x) {\n  i = 0x5f3759df - (i >> 1);\n  // computes 1/sqrt(x), zero division\n}',
      0.35,
      easeInOutCubic
    ),
    hookTex().opacity(1, 0.38, easeOutCubic),
    hookTex().y(165, 0.38, easeOutCubic)
  );

  // Punchline "It beat calculus."
  yield* waitUntil(wordTime(b0, /beat|calcul/i, 0.78));
  playSfx(stage, SFX_POP);
  hookSub().y(375);
  yield* all(
    hookSub().opacity(1, 0.32, easeOutCubic),
    hookSub().y(350, 0.32, easeOutCubic)
  );

  // =========================================================================
  // BEAT 1: 3D LIGHTING BOTTLENECK (~7.0s – ~16.5s) — Vector + 1/√x Curve
  // =========================================================================
  yield* waitUntil(b1 ? b1.start : 7.0);
  playSfx(stage, SFX_WHOOSH);

  const b1Group = createRef<Layout>();
  const b1PlaneRef = createRef<Layout>();
  const b1CyclesSig = createSignal(0);
  const b1CyclesTxt = createRef<Txt>();
  const unitCircleRef = createRef<Circle>();
  const rawVecRef = createRef<Line>();
  const normVecRef = createRef<Line>();
  const vecLabelRef = createRef<Txt>();
  const vecSparkRef = createRef<Layout>();
  const invCurveRef = createRef<Spline>();
  const b1Footer = createRef<Txt>();

  const plane1 = createMathPlane({
    y: 35,
    width: 790,
    height: 600,
    xMin: -0.4,
    xMax: 5.2,
    yMin: -0.25,
    yMax: 2.3,
    xTicks: [2, 3, 4],
    yTicks: [1, 2],
    xLabel: 'x',
    yLabel: 'y',
    opacity: 0,
    planeRef: b1PlaneRef,
  });

  const invPts1 = sampleFunctionPoints(
    (x) => 1 / Math.sqrt(x),
    0.22,
    5.0,
    90,
    plane1.toLocal
  );

  const [oX, oY] = plane1.toLocal(0, 0);
  const [rawEndX, rawEndY] = plane1.toLocal(3.0, 1.9);
  const [normEndX, normEndY] = plane1.toLocal(0.845, 0.535);
  const [unitRx] = plane1.toLocal(1, 0);
  const unitRadiusPx = Math.abs(unitRx - oX);

  stage.add(
    <Layout ref={b1Group} x={0} y={0}>
      <Txt
        ref={b1CyclesTxt}
        text={() => `CPU Cycles: ${Math.round(b1CyclesSig())}`}
        x={230}
        y={-305}
        fontFamily={THEME.fontSerif}
        fontSize={44}
        fontWeight={600}
        fill={B3_WHITE}
        opacity={0}
      />
      {plane1.node}
      {createSerifText('Hardware sqrt + divide  ·  ~70 cycles', {
        y: 425,
        fontSize: 38,
        fontStyle: 'italic',
        fill: '#C4C6D0',
        opacity: 0,
        txtRef: b1Footer,
      })}
    </Layout>
  );

  // NOTE: invCurveRef starts with opacity={0} so zero stray cyan dot ever appears!
  b1PlaneRef().add(
    <>
      <Circle
        ref={unitCircleRef}
        x={oX}
        y={oY}
        size={unitRadiusPx * 2}
        stroke={'#5C5E6B'}
        lineWidth={2.5}
        lineDash={[8, 8]}
        opacity={0}
      />
      <Line
        ref={rawVecRef}
        points={[
          [oX, oY],
          [rawEndX, rawEndY],
        ]}
        stroke={B3_GOLD}
        lineWidth={5.5}
        endArrow
        arrowSize={17}
        end={0}
      />
      <Line
        ref={normVecRef}
        points={[
          [oX, oY],
          [normEndX, normEndY],
        ]}
        stroke={B3_CYAN}
        lineWidth={6}
        endArrow
        arrowSize={17}
        opacity={0}
      />
      {createSerifText('‖v‖ = 1', {
        x: normEndX + 95,
        y: normEndY - 36,
        fontSize: 38,
        fontStyle: 'italic',
        fill: B3_CYAN,
        opacity: 0,
        txtRef: vecLabelRef,
      })}
      {createSparkBurst({
        x: normEndX,
        y: normEndY,
        radius: 36,
        color: B3_SPARK,
        sparkRef: vecSparkRef,
      })}
      {createCurveSpline(invPts1, {
        stroke: B3_CYAN,
        lineWidth: 6,
        end: 0,
        opacity: 0,
        splineRef: invCurveRef,
      })}
    </>
  );

  // Morph persistent code window smoothly to top bar + bring in plane
  yield* all(
    hookTitle().opacity(0, 0.22, easeOutCubic),
    hookExtras().opacity(0, 0.22, easeOutCubic),
    winBox().y(-465, 0.4, easeInOutCubic),
    codeRef().selection(lines(0, 3), 0.18, easeOutCubic),
    codeRef().fontSize(30, 0.34, easeInOutCubic),
    codeRef().code('float y = 1.0f / sqrtf(x); // slow!', 0.34, easeInOutCubic),
    b1PlaneRef().opacity(1, 0.35, easeOutCubic),
    b1CyclesTxt().opacity(1, 0.35, easeOutCubic),
    unitCircleRef().opacity(1, 0.4, easeOutCubic),
    rawVecRef().end(1, 0.5, easeOutCubic)
  );
  hookTitle().remove();
  hookExtras().remove();

  // On "normalizes": smoothly shrink yellow vector AND fade it cleanly as cyan takes over (zero double tip!)
  yield* waitUntil(wordTime(b1, /normal|million|vector/i, 0.28));
  playSfx(stage, SFX_TICK);
  yield* all(
    rawVecRef().points(
      [
        [oX, oY],
        [normEndX, normEndY],
      ],
      0.45,
      easeInOutCubic
    ),
    rawVecRef().opacity(0, 0.45, easeInCubic),
    normVecRef().opacity(1, 0.42, easeOutCubic),
    vecLabelRef().opacity(1, 0.38, easeOutCubic),
    flashSpark(vecSparkRef())
  );

  // On "slow square root": reveal invCurveRef cleanly + draw curve + climb cycles 0 -> 70
  yield* waitUntil(wordTime(b1, /slow|square|root|divis/i, 0.6));
  invCurveRef().opacity(1);
  yield* all(
    normVecRef().opacity(0, 0.25, easeOutCubic),
    unitCircleRef().opacity(0, 0.25, easeOutCubic),
    vecLabelRef().opacity(0, 0.25, easeOutCubic),
    invCurveRef().end(1, 1.35, easeInOutCubic),
    b1CyclesSig(70, 1.35, easeOutCubic),
    b1CyclesTxt().fill(B3_RED, 1.1, easeOutCubic),
    b1Footer().opacity(1, 0.45, easeOutCubic)
  );

  // =========================================================================
  // BEAT 2: IEEE-754 BITS (~16.5s – ~26.5s) — Kinetic Bit Spotlight (Zero Dead Holds!)
  // =========================================================================
  yield* waitUntil(b2 ? b2.start : 16.5);
  playSfx(stage, SFX_WHOOSH);

  const b2Group = createRef<Layout>();
  const bitBar = createRef<Layout>();
  const signBox = createRef<Rect>();
  const expBox = createRef<Rect>();
  const expTxt = createRef<Txt>();
  const mantBox = createRef<Rect>();
  const mantTxt = createRef<Txt>();
  const logTex = createRef<Latex>();
  const b2Caption = createRef<Txt>();

  stage.add(
    <Layout ref={b2Group} x={0} y={0}>
      {createIeee754Bar({
        x: 0,
        y: -25,
        width: 840,
        opacity: 0,
        barRef: bitBar,
        signRef: signBox,
        expRef: expBox,
        expTxtRef: expTxt,
        mantRef: mantBox,
        mantTxtRef: mantTxt,
      })}
      {createSerifText('IEEE 754 · 32-bit float = 4.0', {
        y: 125,
        fontSize: 34,
        fontStyle: 'italic',
        fill: B3_MUTED,
        opacity: 0,
        txtRef: b2Caption,
      })}
      {createMathTex(
        '{\\color{#F4F4F6} \\log_2(x) \\;\\approx\\; }{\\color{#58C4DD} E}{\\color{#F4F4F6} \\;+\\; }{\\color{#F4D35E} M}',
        {
          y: 265,
          height: 92,
          opacity: 0,
          texRef: logTex,
        }
      )}
    </Layout>
  );

  // Cross-dissolve Beat 1 out while morphing code window & bringing in IEEE-754 bar immediately
  bitBar().y(12);
  yield* all(
    b1Group().opacity(0, 0.24, easeOutCubic),
    winBox().y(-355, 0.36, easeInOutCubic),
    codeRef().fontSize(28, 0.3, easeInOutCubic),
    codeRef().code(
      'float y = x;\nlong i = *(long *) &y; // bits as int',
      0.36,
      easeInOutCubic
    ),
    bitBar().opacity(1, 0.42, easeOutCubic),
    bitBar().y(-25, 0.42, easeOutCubic),
    b2Caption().opacity(1, 0.42, easeOutCubic)
  );
  b1Group().remove();

  // On "copied / raw": highlight pointer-cast line & pulse 32-bit blocks so screen stays alive
  yield* waitUntil(wordTime(b2, /copi|raw|thirty|bits|integer/i, 0.24));
  playSfx(stage, SFX_TICK);
  yield* all(
    codeRef().selection(lines(1), 0.28, easeOutCubic),
    expBox().scale(1.05, 0.24, easeOutCubic).to(1, 0.22, easeOutCubic)
  );

  // Kinetic spotlight sweep across Sign -> Exponent -> Mantissa so screen stays ALIVE!
  yield* waitUntil(wordTime(b2, /why|inside|memory/i, 0.54));
  yield* signBox().scale(1.09, 0.22, easeOutCubic).to(1, 0.2, easeOutCubic);
  yield* expBox().scale(1.06, 0.24, easeOutCubic).to(1, 0.2, easeOutCubic);
  yield* mantBox().scale(1.05, 0.24, easeOutCubic).to(1, 0.2, easeOutCubic);

  // On "base-two logarithm": write properly-spaced log2(x) ≈ E + M
  yield* waitUntil(wordTime(b2, /base|log|store/i, 0.76));
  playSfx(stage, SFX_POP);
  logTex().y(295);
  yield* all(
    logTex().opacity(1, 0.4, easeOutCubic),
    logTex().y(265, 0.4, easeOutCubic),
    expBox().scale(1.04, 0.22, easeOutCubic).to(1, 0.22, easeOutCubic),
    mantBox().scale(1.03, 0.22, easeOutCubic).to(1, 0.22, easeOutCubic)
  );

  // =========================================================================
  // BEAT 3: LOG SPACE & LIVE BIT SHIFT (~26.5s – ~37.5s) — Carry Arrow + Accuracy
  // =========================================================================
  yield* waitUntil(b3 ? b3.start : 26.5);
  playSfx(stage, SFX_WHOOSH);

  const logIdentityTex = createRef<Latex>();
  const shiftBadge = createRef<Txt>();
  const carryArrow = createRef<Line>();
  const carryLabel = createRef<Txt>();
  const shiftSpark = createRef<Layout>();
  const magicEqTex = createRef<Latex>();
  const accSig = createSignal(0);
  const accTxt = createRef<Txt>();

  b2Group().add(
    <>
      {createMathTex(
        '{\\color{#F4F4F6} \\log_2\\!\\left(\\frac{1}{\\sqrt{x}}\\right) \\;=\\; }{\\color{#F4D35E} -\\frac{1}{2}\\,}{\\color{#F4F4F6} \\log_2(x)}',
        {
          y: -445,
          height: 120,
          opacity: 0,
          texRef: logIdentityTex,
        }
      )}
      {createSerifText('i >> 1   ·   halve in 1 clock cycle', {
        y: -245,
        fontSize: 38,
        fontStyle: 'italic',
        fill: B3_CYAN,
        opacity: 0,
        txtRef: shiftBadge,
      })}
      {/* Visible carry-bit arrow jumping across Exponent -> Mantissa boundary */}
      <Line
        ref={carryArrow}
        points={[
          [-60, -148],
          [-2, -188],
          [56, -148],
        ]}
        stroke={B3_SPARK}
        lineWidth={4.5}
        endArrow
        arrowSize={14}
        end={0}
        opacity={0}
      />
      {createSerifText('carry bit →', {
        x: -2,
        y: -218,
        fontSize: 28,
        fontStyle: 'italic',
        fill: B3_SPARK,
        opacity: 0,
        txtRef: carryLabel,
      })}
      {createSparkBurst({
        x: 45,
        y: -95,
        radius: 44,
        color: B3_SPARK,
        sparkRef: shiftSpark,
      })}
      {createMathTex(
        '{\\color{#F4F4F6} i \\;=\\; }{\\color{#F4D35E} \\text{0x5f3759df}}{\\color{#F4F4F6} \\;-\\; (i \\gg 1)}',
        {
          y: 165,
          height: 84,
          opacity: 0,
          texRef: magicEqTex,
        }
      )}
      <Txt
        ref={accTxt}
        text={() => `Accuracy: ${accSig().toFixed(1)}%`}
        x={0}
        y={340}
        fontFamily={THEME.fontSerif}
        fontSize={56}
        fontWeight={600}
        fill={B3_GOLD}
        opacity={0}
      />
    </>
  );

  // Hide code window cleanly while keeping metallic IEEE-754 bar continuously alive!
  yield* all(
    winBox().opacity(0, 0.24, easeOutCubic),
    b2Caption().opacity(0, 0.2, easeOutCubic),
    logTex().opacity(0, 0.24, easeOutCubic),
    bitBar().y(-75, 0.42, easeInOutCubic),
    logIdentityTex().opacity(1, 0.42, easeOutCubic)
  );

  // On "Shifting the bits right": draw carry-bit arrow + shift Exponent/Mantissa + spark!
  yield* waitUntil(wordTime(b3, /shift|right|halv/i, 0.34));
  playSfx(stage, SFX_TICK);
  carryArrow().opacity(1);
  yield* all(
    shiftBadge().opacity(1, 0.28, easeOutCubic),
    carryArrow().end(1, 0.45, easeInOutCubic),
    carryLabel().opacity(1, 0.35, easeOutCubic)
  );
  expTxt().text('0100 0000');
  mantTxt().text('1000 0000 0000 …');
  yield* all(
    expBox().x(12, 0.14, easeOutCubic).to(0, 0.18, easeOutCubic),
    mantBox().x(12, 0.14, easeOutCubic).to(0, 0.18, easeOutCubic),
    flashSpark(shiftSpark())
  );

  // On "Subtracting from the magic constant": reveal magic formula + Accuracy 96.6%
  yield* waitUntil(wordTime(b3, /subtract|magic|constant|flip/i, 0.68));
  playSfx(stage, SFX_POP);
  magicEqTex().y(195);
  yield* all(
    carryArrow().opacity(0, 0.25, easeOutCubic),
    carryLabel().opacity(0, 0.25, easeOutCubic),
    magicEqTex().opacity(1, 0.4, easeOutCubic),
    magicEqTex().y(165, 0.4, easeOutCubic),
    accTxt().opacity(1, 0.32, easeOutCubic),
    accSig(96.6, 0.85, easeOutCubic)
  );

  // =========================================================================
  // BEAT 4: NEWTON'S METHOD (~37.5s – ~45.5s) — Zoomed High-Contrast Snap
  // =========================================================================
  yield* waitUntil(b4 ? b4.start : 37.5);
  playSfx(stage, SFX_WHOOSH);

  const b4Group = createRef<Layout>();
  const b4AccSig = createSignal(96.6);
  const b4AccTxt = createRef<Txt>();
  const newtonTex = createRef<Latex>();
  const b4PlaneRef = createRef<Layout>();
  const exactCurve = createRef<Spline>();
  const approxCurve = createRef<Spline>();
  const tangentLine = createRef<Line>();
  const errorGapLine = createRef<Line>();
  const errorGapLbl = createRef<Txt>();
  const snapDot = createRef<Circle>();
  const snapSpark = createRef<Layout>();
  const b4Legend = createRef<Txt>();

  // Zoomed window around x ∈ [0.8, 4.4], y ∈ [0.3, 1.15] so the snap is HUGE and unmistakable on mobile!
  const plane4 = createMathPlane({
    y: 70,
    width: 790,
    height: 550,
    xMin: 0.7,
    xMax: 4.5,
    yMin: 0.3,
    yMax: 1.18,
    xTicks: [1, 2, 3, 4],
    yTicks: [0.5, 1],
    xLabel: 'x',
    yLabel: 'y',
    opacity: 0,
    planeRef: b4PlaneRef,
  });

  const exactPts4 = sampleFunctionPoints(
    (x) => 1 / Math.sqrt(x),
    0.85,
    4.35,
    80,
    plane4.toLocal
  );
  const approxPts4 = sampleFunctionPoints(
    (x) => (1 / Math.sqrt(x)) * (0.86 + 0.04 * Math.sin(x * 2.1)),
    0.85,
    4.35,
    80,
    plane4.toLocal
  );

  const xFocus = 2.0;
  const yExact = 1 / Math.sqrt(xFocus);
  const yApprox = yExact * (0.86 + 0.04 * Math.sin(xFocus * 2.1));
  const [dotStartX, dotStartY] = plane4.toLocal(xFocus, yApprox);
  const [dotEndX, dotEndY] = plane4.toLocal(xFocus, yExact);
  const [tanL_X, tanL_Y] = plane4.toLocal(1.15, yExact + 0.19);
  const [tanR_X, tanR_Y] = plane4.toLocal(3.2, yExact - 0.19);

  stage.add(
    <Layout ref={b4Group} x={0} y={0}>
      {createSerifText("Newton's Method", {
        x: -225,
        y: -535,
        fontSize: 44,
        fontStyle: 'italic',
        fill: '#C4C6D0',
      })}
      <Txt
        ref={b4AccTxt}
        text={() => `Accuracy: ${b4AccSig().toFixed(1)}%`}
        x={190}
        y={-535}
        fontFamily={THEME.fontSerif}
        fontSize={46}
        fontWeight={600}
        fill={B3_GOLD}
        opacity={0}
      />
      {createMathTex(
        '{\\color{#F4F4F6} y_{n+1} \\mathrel{=} y_n\\!\\left(\\tfrac{3}{2} \\mathbin{-} \\tfrac{x}{2}\\,y_n^2\\right)}',
        {
          y: -375,
          height: 94,
          opacity: 0,
          texRef: newtonTex,
        }
      )}
      {plane4.node}
      {createSerifText('Bit hack (96.6%)   →   1 Newton step (99.8%)', {
        y: 430,
        fontSize: 36,
        fontStyle: 'italic',
        fill: '#C4C6D0',
        opacity: 0,
        txtRef: b4Legend,
      })}
    </Layout>
  );

  b4PlaneRef().add(
    <>
      {createCurveSpline(exactPts4, {
        stroke: B3_CYAN,
        lineWidth: 6,
        end: 1,
        splineRef: exactCurve,
      })}
      {createCurveSpline(approxPts4, {
        stroke: B3_GOLD,
        lineWidth: 4.5,
        lineDash: [12, 10],
        end: 1,
        splineRef: approxCurve,
      })}
      <Line
        ref={errorGapLine}
        points={[
          [dotStartX, dotStartY],
          [dotEndX, dotEndY],
        ]}
        stroke={B3_RED}
        lineWidth={5}
        opacity={0}
      />
      {createSerifText('3.4% error', {
        x: dotStartX - 118,
        y: dotStartY + 14,
        fontSize: 30,
        fontStyle: 'italic',
        fill: B3_RED,
        opacity: 0,
        txtRef: errorGapLbl,
      })}
      <Line
        ref={tangentLine}
        points={[
          [tanL_X, tanL_Y],
          [tanR_X, tanR_Y],
        ]}
        stroke={B3_GREEN}
        lineWidth={5}
        lineDash={[9, 8]}
        opacity={0}
      />
      <Circle
        ref={snapDot}
        x={dotStartX}
        y={dotStartY}
        size={30}
        fill={B3_GOLD}
        stroke={B3_WHITE}
        lineWidth={3}
      />
      {createSparkBurst({
        x: dotEndX,
        y: dotEndY,
        radius: 48,
        color: B3_SPARK,
        sparkRef: snapSpark,
      })}
    </>
  );

  yield* all(
    b2Group().opacity(0, 0.26, easeOutCubic),
    b4PlaneRef().opacity(1, 0.35, easeOutCubic),
    b4AccTxt().opacity(1, 0.35, easeOutCubic),
    newtonTex().opacity(1, 0.38, easeOutCubic),
    b4Legend().opacity(1, 0.38, easeOutCubic)
  );
  b2Group().remove();

  // Show the visible error gap on "rough estimate"
  yield* waitUntil(wordTime(b4, /polish|rough|estim/i, 0.25));
  yield* all(
    errorGapLine().opacity(1, 0.28, easeOutCubic),
    errorGapLbl().opacity(1, 0.28, easeOutCubic)
  );

  // On "snapping straight": bold tangent sweeps in + dot snaps onto exact curve!
  yield* waitUntil(wordTime(b4, /snap|straight|exact|ninety|99/i, 0.52));
  playSfx(stage, SFX_CHIME);
  yield* all(
    errorGapLine().opacity(0, 0.25, easeOutCubic),
    errorGapLbl().opacity(0, 0.25, easeOutCubic),
    tangentLine().opacity(0.95, 0.25, easeOutCubic),
    snapDot().position([dotEndX, dotEndY], 0.55, easeOutBack),
    snapDot().fill(B3_GREEN, 0.45, easeOutCubic),
    b4AccSig(99.8, 0.65, easeOutCubic),
    b4AccTxt().fill(B3_GREEN, 0.5, easeOutCubic),
    flashSpark(snapSpark())
  );

  // =========================================================================
  // BEAT 5: PAYOFF (~45.5s – 52.0s) — cpp01-Style Punchline + Speed Bars + CTA
  // =========================================================================
  yield* waitUntil(b5 ? b5.start : 45.5);
  playSfx(stage, SFX_WHOOSH);

  const b5Group = createRef<Layout>();
  const line1 = createRef<Txt>();
  const line2 = createRef<Txt>();
  const barGroup = createRef<Layout>();
  const slowBar = createRef<Rect>();
  const fastBar = createRef<Rect>();
  const speedCaption = createRef<Txt>();
  const ctaTxt = createRef<Txt>();

  const slowGrad = new Gradient({
    type: 'linear',
    from: [-360, 0],
    to: [360, 0],
    stops: [
      { offset: 0, color: '#E06C75' },
      { offset: 1, color: '#8F3139' },
    ],
  });

  const fastGrad = new Gradient({
    type: 'linear',
    from: [-120, 0],
    to: [120, 0],
    stops: [
      { offset: 0, color: '#6AD1E8' },
      { offset: 1, color: '#256B87' },
    ],
  });

  stage.add(
    <Layout ref={b5Group} x={0} y={0}>
      {createSerifText('Four instructions.', {
        y: -310,
        fontSize: 76,
        fontWeight: 700,
        fill: B3_WHITE,
        opacity: 0,
        txtRef: line1,
      })}
      {createSerifText('Zero division.', {
        y: -190,
        fontSize: 76,
        fontWeight: 700,
        fill: B3_CYAN,
        opacity: 0,
        txtRef: line2,
      })}

      <Layout
        ref={barGroup}
        x={0}
        y={25}
        width={780}
        direction={'column'}
        alignItems={'start'}
        gap={26}
        opacity={0}
        layout
      >
        <Layout direction={'column'} gap={8} width={780} alignItems={'start'} layout>
          <Txt
            text={'1 / sqrtf(x)   ·   70 CPU cycles'}
            fontFamily={THEME.fontSerif}
            fontSize={34}
            fill={'#C4C6D0'}
          />
          <Rect
            ref={slowBar}
            width={10}
            height={54}
            radius={6}
            fill={slowGrad}
            stroke={B3_WHITE}
            lineWidth={2.2}
          />
        </Layout>

        <Layout direction={'column'} gap={8} width={780} alignItems={'start'} layout>
          <Txt
            text={'0x5f3759df   ·   4 CPU cycles'}
            fontFamily={THEME.fontSerif}
            fontSize={34}
            fill={B3_CYAN}
          />
          <Rect
            ref={fastBar}
            width={10}
            height={54}
            radius={6}
            fill={fastGrad}
            stroke={B3_WHITE}
            lineWidth={2.2}
          />
        </Layout>
      </Layout>

      {createSerifText('17.5× fewer cycles', {
        y: 230,
        fontSize: 52,
        fontStyle: 'italic',
        fontWeight: 600,
        fill: B3_GOLD,
        opacity: 0,
        txtRef: speedCaption,
      })}

      {createSerifText('Like & Subscribe for more math inside code', {
        y: 355,
        fontSize: 38,
        fontWeight: 600,
        fill: '#E4E4EA',
        opacity: 0,
        txtRef: ctaTxt,
      })}
    </Layout>
  );

  // Cross-dissolve Beat 4 out while bringing in "Four instructions."
  playSfx(stage, SFX_TICK);
  line1().y(-290);
  yield* all(
    b4Group().opacity(0, 0.24, easeOutCubic),
    line1().opacity(1, 0.28, easeOutCubic),
    line1().y(-310, 0.28, easeOutCubic)
  );
  b4Group().remove();

  // "Zero division."
  yield* waitUntil(wordTime(b5, /zero|divis/i, 0.18));
  playSfx(stage, SFX_TICK);
  line2().y(-170);
  yield* all(
    line2().opacity(1, 0.25, easeOutCubic),
    line2().y(-190, 0.25, easeOutCubic)
  );

  // Cycle bars animate on "powered 3D gaming"
  yield* waitUntil(wordTime(b5, /hack|power|gam|histor/i, 0.4));
  playSfx(stage, SFX_CHIME);
  yield* all(
    barGroup().opacity(1, 0.22, easeOutCubic),
    slowBar().width(750, 0.6, easeOutCubic),
    fastBar().width(46, 0.6, easeOutCubic),
    speedCaption().opacity(1, 0.4, easeOutCubic)
  );

  // Clean high-contrast CTA on "Like and subscribe"
  yield* waitUntil(wordTime(b5, /like|subscrib|more|hidden/i, 0.72));
  ctaTxt().y(375);
  yield* all(
    ctaTxt().opacity(1, 0.3, easeOutCubic),
    ctaTxt().y(355, 0.3, easeOutCubic)
  );
  yield* waitFor(0.45);
  yield* ctaTxt().scale(1.035, 0.45, easeInOutCubic).to(1.0, 0.45, easeInOutCubic);
}
