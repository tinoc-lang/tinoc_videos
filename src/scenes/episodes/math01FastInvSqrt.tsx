import { Audio, Circle, Code, Gradient, Latex, Layout, Line, Rect, Spline, Txt, lines } from '@revideo/2d';
import {
  all,
  createRef,
  createSignal,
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

function playSfx(stage: Layout, src: string, _gain = 0.22) {
  stage.add(<Audio src={src} play={true} />);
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
 * Clean cpp01-style borderless matte code window sized generously for 1080x1920 Shorts.
 */
function createCleanCodeWindow(
  code: string,
  opts: {
    y?: number;
    width?: number;
    fontSize?: number;
    opacity?: number;
    boxRef?: ReturnType<typeof createRef<Rect>>;
    codeRef?: ReturnType<typeof createRef<Code>>;
  } = {}
) {
  const fs = opts.fontSize ?? 38;
  return (
    <Rect
      ref={opts.boxRef}
      x={0}
      y={opts.y ?? 0}
      width={opts.width ?? 920}
      radius={22}
      fill={'#1C1C20'}
      padding={[38, 44]}
      opacity={opts.opacity ?? 0}
      shadowColor={'rgba(0, 0, 0, 0.55)'}
      shadowBlur={36}
      shadowOffsetY={14}
      alignItems={'start'}
      justifyContent={'center'}
      layout
    >
      <Code
        ref={opts.codeRef}
        highlighter={cppHighlighter}
        fontFamily={THEME.fontMono}
        fontSize={fs}
        lineHeight={Math.round(fs * 1.5)}
        code={code}
      />
    </Rect>
  );
}

/**
 * Math Short 01 — 0x5f3759df: The Bit Hack That Beat Calculus (Exact 52s)
 * Pure 3Blue1Brown-inspired visual clarity (#000000 canvas, STIX Two Text serif,
 * crisp color-tagged MathJax LaTeX, metallic gradient bit blocks, kinetic curves)
 * fused with cpp01-short's tight 2-second visual rhythm.
 */
export function* runMath01FastInvSqrt(data: RenderData, stageRef: Reference<Layout>) {
  const stage = stageRef();
  const [b0, b1, b2, b3, b4, b5] = data.beats;

  // =========================================================================
  // BEAT 0: HOOK (0.0s – ~6.5s) — "In 1999, one strange line of C code..."
  // =========================================================================
  const hookGroup = createRef<Layout>();
  const yearLabel = createRef<Txt>();
  const hookCodeBox = createRef<Rect>();
  const hookCode = createRef<Code>();
  const hookTex = createRef<Latex>();
  const hookSpark = createRef<Layout>();
  const hookSub = createRef<Txt>();

  stage.add(
    <Layout ref={hookGroup} x={0} y={0}>
      {createSerifText('Quake III Arena  ·  1999', {
        y: -480,
        fontSize: 40,
        fontStyle: 'italic',
        fill: B3_MUTED,
        opacity: 0,
        txtRef: yearLabel,
      })}
      {createCleanCodeWindow('i = 0x5f3759df - (i >> 1);', {
        y: -155,
        width: 920,
        fontSize: 42,
        opacity: 0,
        boxRef: hookCodeBox,
        codeRef: hookCode,
      })}
      {createMathTex('{\\color{#F4F4F6} y = \\frac{1}{\\sqrt{x}}}', {
        y: 120,
        height: 124,
        opacity: 0,
        texRef: hookTex,
      })}
      {createSparkBurst({
        x: 0,
        y: 120,
        radius: 52,
        color: B3_GOLD,
        sparkRef: hookSpark,
      })}
      {createSerifText('It beat calculus.', {
        y: 345,
        fontSize: 60,
        fontStyle: 'italic',
        fill: B3_GOLD,
        opacity: 0,
        txtRef: hookSub,
      })}
    </Layout>
  );

  // Instant Frame-0 presence: year + code window glide in immediately
  hookCodeBox().y(-125);
  yield* all(
    yearLabel().opacity(1, 0.35, easeOutCubic),
    hookCodeBox().opacity(1, 0.45, easeOutCubic),
    hookCodeBox().y(-155, 0.45, easeOutCubic)
  );

  // When narration hits "mathematically impossible", reveal crisp 1/sqrt(x) equation
  yield* waitUntil(wordTime(b0, /math|impossib/i, 0.45));
  playSfx(stage, SFX_TICK, 0.2);
  hookTex().y(145);
  yield* all(
    hookTex().opacity(1, 0.4, easeOutCubic),
    hookTex().y(120, 0.4, easeOutCubic),
    flashSpark(hookSpark())
  );

  // Punchline "It beat calculus."
  yield* waitUntil(wordTime(b0, /beat|calcul/i, 0.78));
  playSfx(stage, SFX_POP, 0.18);
  hookSub().y(370);
  yield* all(
    hookSub().opacity(1, 0.35, easeOutCubic),
    hookSub().y(345, 0.35, easeOutCubic)
  );

  // =========================================================================
  // BEAT 1: BOTTLENECK (~6.5s – ~16.5s) — Unit Vector Normalization + 1/√x Curve
  // =========================================================================
  yield* waitUntil(b1 ? b1.start : 6.5);
  playSfx(stage, SFX_WHOOSH, 0.16);
  yield* hookGroup().opacity(0, 0.25, easeOutCubic);
  hookGroup().remove();

  const b1Group = createRef<Layout>();
  const b1PlaneRef = createRef<Layout>();
  const b1Tex = createRef<Latex>();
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
    y: -15,
    width: 860,
    height: 620,
    xMin: -0.6,
    xMax: 5.5,
    yMin: -0.35,
    yMax: 2.35,
    showTicks: true,
    xLabel: 'x',
    yLabel: 'y',
    opacity: 0,
    planeRef: b1PlaneRef,
  });

  const invPts1 = sampleFunctionPoints(
    (x) => 1 / Math.sqrt(x),
    0.22,
    5.3,
    90,
    plane1.toLocal
  );

  const [oX, oY] = plane1.toLocal(0, 0);
  const [rawEndX, rawEndY] = plane1.toLocal(2.8, 1.85);
  const [normEndX, normEndY] = plane1.toLocal(0.834, 0.551);
  const [unitRx] = plane1.toLocal(1, 0);
  const unitRadiusPx = Math.abs(unitRx - oX);

  stage.add(
    <Layout ref={b1Group} x={0} y={0}>
      {/* Top-left equation + Top-right 3B1B-style serif counter */}
      {createMathTex('{\\color{#58C4DD} y = \\frac{1}{\\sqrt{x}}}', {
        x: -260,
        y: -510,
        height: 92,
        opacity: 0,
        texRef: b1Tex,
      })}
      <Txt
        ref={b1CyclesTxt}
        text={() => `CPU Cycles: ${Math.round(b1CyclesSig())}`}
        x={210}
        y={-510}
        fontFamily={THEME.fontSerif}
        fontSize={44}
        fill={B3_WHITE}
        opacity={0}
      />
      {plane1.node}
      {createSerifText('Hardware sqrt + divide  ·  ~70 cycles', {
        y: 395,
        fontSize: 38,
        fontStyle: 'italic',
        fill: B3_MUTED,
        opacity: 0,
        txtRef: b1Footer,
      })}
    </Layout>
  );

  // Add vector + unit circle + curve inside plane1
  b1PlaneRef().add(
    <>
      <Circle
        ref={unitCircleRef}
        x={oX}
        y={oY}
        size={unitRadiusPx * 2}
        stroke={'#4A4C58'}
        lineWidth={2.2}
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
        lineWidth={5}
        endArrow
        arrowSize={16}
        end={0}
      />
      <Line
        ref={normVecRef}
        points={[
          [oX, oY],
          [normEndX, normEndY],
        ]}
        stroke={B3_CYAN}
        lineWidth={5.5}
        endArrow
        arrowSize={16}
        opacity={0}
      />
      {createSerifText('‖v‖ = 1', {
        x: normEndX + 85,
        y: normEndY - 36,
        fontSize: 34,
        fontStyle: 'italic',
        fill: B3_CYAN,
        opacity: 0,
        txtRef: vecLabelRef,
      })}
      {createSparkBurst({
        x: normEndX,
        y: normEndY,
        radius: 34,
        color: B3_SPARK,
        sparkRef: vecSparkRef,
      })}
      {createCurveSpline(invPts1, {
        stroke: B3_CYAN,
        lineWidth: 5.5,
        end: 0,
        splineRef: invCurveRef,
      })}
    </>
  );

  // Reveal plane + unit circle + vector arrow
  yield* all(
    b1PlaneRef().opacity(1, 0.35, easeOutCubic),
    b1Tex().opacity(1, 0.35, easeOutCubic),
    b1CyclesTxt().opacity(1, 0.35, easeOutCubic),
    unitCircleRef().opacity(1, 0.4, easeOutCubic),
    rawVecRef().end(1, 0.55, easeOutCubic)
  );

  // On "normalize": snap vector cleanly onto unit circle!
  yield* waitUntil(wordTime(b1, /normal|million|vector/i, 0.25));
  playSfx(stage, SFX_TICK, 0.2);
  yield* all(
    rawVecRef().points(
      [
        [oX, oY],
        [normEndX, normEndY],
      ],
      0.55,
      easeInOutCubic
    ),
    normVecRef().opacity(1, 0.45, easeOutCubic),
    vecLabelRef().opacity(1, 0.4, easeOutCubic),
    flashSpark(vecSparkRef())
  );

  // On "dividing by a square root": dissolve vector, draw 1/√x curve + climb cycles 0 -> 70
  yield* waitUntil(wordTime(b1, /divid|square|root/i, 0.55));
  yield* all(
    rawVecRef().opacity(0, 0.25, easeOutCubic),
    normVecRef().opacity(0, 0.25, easeOutCubic),
    unitCircleRef().opacity(0, 0.25, easeOutCubic),
    vecLabelRef().opacity(0, 0.25, easeOutCubic),
    invCurveRef().end(1, 1.35, easeInOutCubic),
    b1CyclesSig(70, 1.35, easeOutCubic),
    b1CyclesTxt().fill(B3_RED, 1.1, easeOutCubic),
    b1Footer().opacity(1, 0.5, easeOutCubic)
  );

  // =========================================================================
  // BEAT 2: IEEE 754 BITS (~16.5s – ~27.5s) — Pointer Hack + Metallic 3B1B Bar
  // =========================================================================
  yield* waitUntil(b2 ? b2.start : 16.5);
  playSfx(stage, SFX_WHOOSH, 0.16);
  yield* b1Group().opacity(0, 0.25, easeOutCubic);
  b1Group().remove();

  const b2Group = createRef<Layout>();
  const b2Header = createRef<Txt>();
  const b2CodeBox = createRef<Rect>();
  const b2Code = createRef<Code>();
  const bitBar = createRef<Layout>();
  const expBox = createRef<Rect>();
  const expTxt = createRef<Txt>();
  const mantBox = createRef<Rect>();
  const mantTxt = createRef<Txt>();
  const logTex = createRef<Latex>();

  stage.add(
    <Layout ref={b2Group} x={0} y={0}>
      {createSerifText('IEEE 754  ·  32-bit Floating Point', {
        y: -515,
        fontSize: 42,
        fontStyle: 'italic',
        fill: B3_MUTED,
        opacity: 0,
        txtRef: b2Header,
      })}
      {createCleanCodeWindow('float y = x;\nlong  i = *(long *) &y;', {
        y: -305,
        width: 920,
        fontSize: 38,
        opacity: 0,
        boxRef: b2CodeBox,
        codeRef: b2Code,
      })}
      {createIeee754Bar({
        x: 0,
        y: -10,
        width: 920,
        opacity: 0,
        barRef: bitBar,
        expRef: expBox,
        expTxtRef: expTxt,
        mantRef: mantBox,
        mantTxtRef: mantTxt,
      })}
      {createMathTex(
        '{\\color{#F4F4F6} \\log_2(x) \\approx } {\\color{#58C4DD} E} {\\color{#F4F4F6} + } {\\color{#F4D35E} M}',
        {
          y: 255,
          height: 86,
          opacity: 0,
          texRef: logTex,
        }
      )}
    </Layout>
  );

  // Reveal header + C pointer hack code
  b2CodeBox().y(-275);
  yield* all(
    b2Header().opacity(1, 0.3, easeOutCubic),
    b2CodeBox().opacity(1, 0.4, easeOutCubic),
    b2CodeBox().y(-305, 0.4, easeOutCubic)
  );

  // Highlight the bit-reinterpretation line & reveal metallic 3B1B IEEE-754 bar
  yield* waitUntil(wordTime(b2, /copi|raw|32|binar|integer/i, 0.34));
  playSfx(stage, SFX_TICK, 0.2);
  bitBar().y(25);
  yield* all(
    b2Code().selection(lines(1), 0.3, easeOutCubic),
    bitBar().opacity(1, 0.45, easeOutCubic),
    bitBar().y(-10, 0.45, easeOutCubic)
  );

  // On "base-two logarithm": pulse Exponent & Mantissa blocks and write log2(x) ≈ E + M
  yield* waitUntil(wordTime(b2, /base|log|store/i, 0.72));
  playSfx(stage, SFX_POP, 0.18);
  logTex().y(285);
  yield* all(
    logTex().opacity(1, 0.45, easeOutCubic),
    logTex().y(255, 0.45, easeOutCubic),
    expBox().scale(1.04, 0.25, easeOutCubic).to(1, 0.25, easeOutCubic),
    mantBox().scale(1.03, 0.25, easeOutCubic).to(1, 0.25, easeOutCubic)
  );

  // =========================================================================
  // BEAT 3: BIT-SHIFT MAGIC (~27.5s – ~38.5s) — Log Identity + Live >> 1 Shift
  // =========================================================================
  yield* waitUntil(b3 ? b3.start : 27.5);
  playSfx(stage, SFX_WHOOSH, 0.16);

  // Smoothly transition Beat 2 into Beat 3 while KEEPING the metallic IEEE-754 bar alive!
  const logIdentityTex = createRef<Latex>();
  const shiftBadge = createRef<Txt>();
  const shiftSpark = createRef<Layout>();
  const magicEqTex = createRef<Latex>();
  const accSig = createSignal(0);
  const accTxt = createRef<Txt>();

  b2Group().add(
    <>
      {createMathTex(
        '{\\color{#F4F4F6} \\log_2\\!\\left(\\frac{1}{\\sqrt{x}}\\right) = } {\\color{#F4D35E} -\\frac{1}{2}} {\\color{#F4F4F6} \\log_2(x)}',
        {
          y: -445,
          height: 118,
          opacity: 0,
          texRef: logIdentityTex,
        }
      )}
      {createSerifText('i >> 1   (divide by 2 in 1 cycle)', {
        y: -225,
        fontSize: 38,
        fontStyle: 'italic',
        fill: B3_CYAN,
        opacity: 0,
        txtRef: shiftBadge,
      })}
      {createSparkBurst({
        x: -115,
        y: -45,
        radius: 44,
        color: B3_SPARK,
        sparkRef: shiftSpark,
      })}
      {createMathTex(
        '{\\color{#F4F4F6} i = } {\\color{#F4D35E} \\text{0x5f3759df}} {\\color{#F4F4F6} - (i \\gg 1)}',
        {
          y: 175,
          height: 82,
          opacity: 0,
          texRef: magicEqTex,
        }
      )}
      <Txt
        ref={accTxt}
        text={() => `Accuracy: ${accSig().toFixed(1)}%`}
        x={0}
        y={355}
        fontFamily={THEME.fontSerif}
        fontSize={52}
        fill={B3_GOLD}
        opacity={0}
      />
    </>
  );

  yield* all(
    b2Header().opacity(0, 0.25, easeOutCubic),
    b2CodeBox().opacity(0, 0.25, easeOutCubic),
    logTex().opacity(0, 0.25, easeOutCubic),
    bitBar().y(-55, 0.45, easeInOutCubic),
    logIdentityTex().opacity(1, 0.45, easeOutCubic)
  );

  // On "Shifting the bits right by one": visibly shift the bits right + spark!
  yield* waitUntil(wordTime(b3, /shift|right|divid/i, 0.36));
  playSfx(stage, SFX_TICK, 0.24);
  expTxt().text('01000000');
  mantTxt().text('10000000000000000000000');
  yield* all(
    shiftBadge().opacity(1, 0.3, easeOutCubic),
    expBox().x(10, 0.14, easeOutCubic).to(0, 0.18, easeOutCubic),
    mantBox().x(10, 0.14, easeOutCubic).to(0, 0.18, easeOutCubic),
    flashSpark(shiftSpark())
  );

  // On "Subtracting from the magic constant": reveal magic formula + Accuracy 96.6%
  yield* waitUntil(wordTime(b3, /subtract|magic|constant/i, 0.68));
  playSfx(stage, SFX_POP, 0.2);
  magicEqTex().y(205);
  yield* all(
    magicEqTex().opacity(1, 0.45, easeOutCubic),
    magicEqTex().y(175, 0.45, easeOutCubic),
    accTxt().opacity(1, 0.35, easeOutCubic),
    accSig(96.6, 0.85, easeOutCubic)
  );

  // =========================================================================
  // BEAT 4: NEWTON'S METHOD (~38.5s – ~46.5s) — Snap onto Exact Curve (99.8%)
  // =========================================================================
  yield* waitUntil(b4 ? b4.start : 38.5);
  playSfx(stage, SFX_WHOOSH, 0.16);
  yield* b2Group().opacity(0, 0.25, easeOutCubic);
  b2Group().remove();

  const b4Group = createRef<Layout>();
  const b4AccSig = createSignal(96.6);
  const b4AccTxt = createRef<Txt>();
  const newtonTex = createRef<Latex>();
  const b4PlaneRef = createRef<Layout>();
  const exactCurve = createRef<Spline>();
  const approxCurve = createRef<Spline>();
  const tangentLine = createRef<Line>();
  const snapDot = createRef<Circle>();
  const snapSpark = createRef<Layout>();
  const b4Legend = createRef<Txt>();

  const plane4 = createMathPlane({
    y: 75,
    width: 860,
    height: 540,
    xMin: 0.4,
    xMax: 5.5,
    yMin: 0.15,
    yMax: 1.45,
    showTicks: true,
    xLabel: 'x',
    yLabel: 'y',
    opacity: 0,
    planeRef: b4PlaneRef,
  });

  const exactPts4 = sampleFunctionPoints(
    (x) => 1 / Math.sqrt(x),
    0.55,
    5.3,
    80,
    plane4.toLocal
  );
  const approxPts4 = sampleFunctionPoints(
    (x) => (1 / Math.sqrt(x)) * (0.94 + 0.045 * Math.sin(x * 1.9)),
    0.55,
    5.3,
    80,
    plane4.toLocal
  );

  const [dotStartX, dotStartY] = plane4.toLocal(2.2, (1 / Math.sqrt(2.2)) * 0.88);
  const [dotEndX, dotEndY] = plane4.toLocal(2.2, 1 / Math.sqrt(2.2));
  const [tanL_X, tanL_Y] = plane4.toLocal(1.2, 0.92);
  const [tanR_X, tanR_Y] = plane4.toLocal(3.6, 0.36);

  stage.add(
    <Layout ref={b4Group} x={0} y={0}>
      {/* Top-right 3B1B accuracy counter */}
      <Txt
        ref={b4AccTxt}
        text={() => `Accuracy: ${b4AccSig().toFixed(1)}%`}
        x={205}
        y={-545}
        fontFamily={THEME.fontSerif}
        fontSize={44}
        fill={B3_GOLD}
        opacity={0}
      />
      {/* Top-left serif label */}
      {createSerifText("Newton's Method", {
        x: -245,
        y: -545,
        fontSize: 42,
        fontStyle: 'italic',
        fill: B3_MUTED,
        opacity: 1,
      })}
      {/* Crisp white LaTeX Newton step with huge breathing room above graph */}
      {createMathTex(
        '{\\color{#F4F4F6} y_{n+1} = y_n\\!\\left(\\tfrac{3}{2} - \\tfrac{x}{2}\\,y_n^2\\right)}',
        {
          y: -380,
          height: 92,
          opacity: 0,
          texRef: newtonTex,
        }
      )}
      {plane4.node}
      {createSerifText('Bit hack (96.6%)   →   1 Newton step (99.8%)', {
        y: 425,
        fontSize: 34,
        fontStyle: 'italic',
        fill: B3_MUTED,
        opacity: 0,
        txtRef: b4Legend,
      })}
    </Layout>
  );

  b4PlaneRef().add(
    <>
      {createCurveSpline(exactPts4, {
        stroke: B3_CYAN,
        lineWidth: 5.5,
        end: 1,
        splineRef: exactCurve,
      })}
      {createCurveSpline(approxPts4, {
        stroke: B3_GOLD,
        lineWidth: 4,
        lineDash: [12, 10],
        end: 1,
        splineRef: approxCurve,
      })}
      <Line
        ref={tangentLine}
        points={[
          [tanL_X, tanL_Y],
          [tanR_X, tanR_Y],
        ]}
        stroke={B3_GREEN}
        lineWidth={3}
        lineDash={[7, 7]}
        opacity={0}
      />
      <Circle
        ref={snapDot}
        x={dotStartX}
        y={dotStartY}
        size={24}
        fill={B3_GOLD}
        stroke={B3_WHITE}
        lineWidth={2.5}
      />
      {createSparkBurst({
        x: dotEndX,
        y: dotEndY,
        radius: 42,
        color: B3_SPARK,
        sparkRef: snapSpark,
      })}
    </>
  );

  yield* all(
    b4PlaneRef().opacity(1, 0.35, easeOutCubic),
    b4AccTxt().opacity(1, 0.35, easeOutCubic),
    newtonTex().opacity(1, 0.4, easeOutCubic),
    b4Legend().opacity(1, 0.4, easeOutCubic)
  );

  // On "snapping straight onto the exact curve": tangent flashes & dot snaps onto exact curve!
  yield* waitUntil(wordTime(b4, /snap|exact|ninety|99/i, 0.45));
  playSfx(stage, SFX_CHIME, 0.24);
  yield* all(
    tangentLine().opacity(0.85, 0.25, easeOutCubic),
    snapDot().position([dotEndX, dotEndY], 0.55, easeOutBack),
    snapDot().fill(B3_GREEN, 0.45, easeOutCubic),
    b4AccSig(99.8, 0.65, easeOutCubic),
    b4AccTxt().fill(B3_GREEN, 0.5, easeOutCubic),
    flashSpark(snapSpark())
  );

  // =========================================================================
  // BEAT 5: PAYOFF (~46.5s – 52.0s) — Clean Serif Punchlines + Speed Bar
  // =========================================================================
  yield* waitUntil(b5 ? b5.start : 46.5);
  playSfx(stage, SFX_WHOOSH, 0.16);
  yield* b4Group().opacity(0, 0.25, easeOutCubic);
  b4Group().remove();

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
        y: -315,
        fontSize: 74,
        fontWeight: 600,
        fill: B3_WHITE,
        opacity: 0,
        txtRef: line1,
      })}
      {createSerifText('Zero division.', {
        y: -195,
        fontSize: 74,
        fontWeight: 600,
        fill: B3_CYAN,
        opacity: 0,
        txtRef: line2,
      })}

      {/* 3B1B-style clean cycle comparison bars */}
      <Layout
        ref={barGroup}
        x={0}
        y={25}
        width={820}
        direction={'column'}
        alignItems={'start'}
        gap={24}
        opacity={0}
        layout
      >
        <Layout direction={'column'} gap={8} width={820} alignItems={'start'} layout>
          <Txt
            text={'1 / sqrtf(x)   ·   70 CPU cycles'}
            fontFamily={THEME.fontSerif}
            fontSize={32}
            fill={B3_MUTED}
          />
          <Rect
            ref={slowBar}
            width={10}
            height={44}
            radius={4}
            fill={slowGrad}
            stroke={B3_WHITE}
            lineWidth={2}
          />
        </Layout>

        <Layout direction={'column'} gap={8} width={820} alignItems={'start'} layout>
          <Txt
            text={'0x5f3759df   ·   4 CPU cycles'}
            fontFamily={THEME.fontSerif}
            fontSize={32}
            fill={B3_CYAN}
          />
          <Rect
            ref={fastBar}
            width={10}
            height={44}
            radius={4}
            fill={fastGrad}
            stroke={B3_WHITE}
            lineWidth={2}
          />
        </Layout>
      </Layout>

      {createSerifText('17× fewer cycles', {
        y: 225,
        fontSize: 48,
        fontStyle: 'italic',
        fill: B3_GOLD,
        opacity: 0,
        txtRef: speedCaption,
      })}

      {createSerifText('Subscribe for math hidden inside code.', {
        y: 355,
        fontSize: 38,
        fontStyle: 'italic',
        fill: B3_MUTED,
        opacity: 0,
        txtRef: ctaTxt,
      })}
    </Layout>
  );

  // "Four instructions."
  playSfx(stage, SFX_TICK, 0.2);
  yield* line1().opacity(1, 0.3, easeOutCubic);

  // "Zero division."
  yield* waitUntil(wordTime(b5, /zero|divis/i, 0.2));
  playSfx(stage, SFX_TICK, 0.2);
  yield* line2().opacity(1, 0.3, easeOutCubic);

  // "powered 3D gaming history" -> animate comparison bars cleanly
  yield* waitUntil(wordTime(b5, /hack|brilliant|power|gam/i, 0.42));
  playSfx(stage, SFX_CHIME, 0.22);
  yield* all(
    barGroup().opacity(1, 0.25, easeOutCubic),
    slowBar().width(800, 0.65, easeOutCubic),
    fastBar().width(52, 0.65, easeOutCubic),
    speedCaption().opacity(1, 0.45, easeOutCubic)
  );

  // "Subscribe..."
  yield* waitUntil(wordTime(b5, /subscrib|more|hidden/i, 0.72));
  yield* ctaTxt().opacity(1, 0.35, easeOutCubic);
}
