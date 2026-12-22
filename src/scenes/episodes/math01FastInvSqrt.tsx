import {
  Circle,
  Code,
  CubicBezier,
  Gradient,
  Latex,
  Layout,
  Line,
  Node,
  Rect,
  Spline,
  Txt,
  lines,
} from '@revideo/2d';
import {
  all,
  createRef,
  createSignal,
  easeInCubic,
  easeInOutCubic,
  easeInOutSine,
  easeOutBack,
  easeOutCubic,
  linear,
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

function* flashSpark(spark: Layout) {
  spark.opacity(1);
  spark.scale(0.45);
  yield* all(
    spark.scale(1.45, 0.28, easeOutCubic),
    spark.opacity(0, 0.34, easeOutCubic)
  );
}

/** Evaluate a cubic Bezier curve at parameter t in [0, 1]. */
function evalCubic(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  t: number
): [number, number] {
  const u = 1 - t;
  const x =
    u * u * u * p0[0] +
    3 * u * u * t * p1[0] +
    3 * u * t * t * p2[0] +
    t * t * t * p3[0];
  const y =
    u * u * u * p0[1] +
    3 * u * u * t * p1[1] +
    3 * u * t * t * p2[1] +
    t * t * t * p3[1];
  return [x, y];
}

/**
 * Math Short 01 (v9) — 0x5f3759df: Final Polish Edition
 * Fixes every single v8 audit finding:
 *  - Beat 3 carry-bit: dark matte halo pill behind flying "1" + "carry bit" raised +22px (zero collision)
 *  - Staggered transitions: outgoing fades cleanly (0.13s) BEFORE incoming appears (zero double-exposure)
 *  - Beat 2 scanner bar rendered BEHIND the IEEE-754 bar so every digit stays 100% sharp
 *  - Beat 5 barGroup shifted +11px right so dx ~ 0
 *  - Exact Frame-0 / Final-Frame match (no lone cursor diff) for >40 dB seamless loop
 *  - Stronger kinetic hits: Beat 1 70-cycle red pulse breaking 12.5–14.9s trough,
 *    Beat 3 0x5f3759df zoom punch, Beat 4 Newton snap zoom punch
 */
export function* runMath01FastInvSqrt(data: RenderData, stageRef: Reference<Layout>) {
  const stage = stageRef();
  const [b0, b1, b2, b3, b4, b5] = data.beats;

  // Non-layout transform-only camera node (zero Yoga relayout overhead)
  const camRef = createRef<Node>();
  stage.add(<Node ref={camRef} x={0} y={0} scale={1} />);
  const cam = camRef();

  function* cameraPush(targetScale: number, dur: number) {
    yield* cam.scale(targetScale, Math.max(0.2, dur), easeInOutSine);
  }

  // =========================================================================
  // FRAME-0 ARTIFACT HOOK (borderless #2E2E30, exact match to final loop frame)
  // =========================================================================
  const hookTitle = createRef<Txt>();
  const winBox = createRef<Rect>();
  const codeRef = createRef<Code>();
  const hookExtras = createRef<Layout>();
  const hookTex = createRef<Latex>();
  const hookCompareRow = createRef<Layout>();
  const hookFastNum = createRef<Txt>();

  cam.add(
    <>
      {createSerifText('1999 · Quake III', {
        y: -365,
        fontSize: 44,
        fontWeight: 600,
        fontStyle: 'italic',
        fill: B3_GOLD,
        opacity: 1,
        txtRef: hookTitle,
      })}
      <Rect
        ref={winBox}
        x={0}
        y={-150}
        width={784}
        opacity={1}
        radius={22}
        fill={'#2E2E30'}
        direction={'column'}
        clip
        layout
      >
        <Layout
          width={'100%'}
          padding={[34, 36]}
          direction={'row'}
          alignItems={'center'}
          justifyContent={'start'}
          gap={6}
          layout
        >
          <Code
            ref={codeRef}
            highlighter={cppHighlighter}
            fontFamily={THEME.fontMono}
            fontSize={31}
            lineHeight={48}
            code={
              'float Q_rsqrt(float x) {\n  i = 0x5f3759df - (i >> 1);\n}'
            }
          />
        </Layout>
      </Rect>
    </>
  );

  cam.add(
    <Layout ref={hookExtras} x={0} y={0}>
      {createMathTex('{\\color{#F4F4F6} y \\mathrel{=} \\frac{1}{\\sqrt{x}}}', {
        y: 120,
        height: 112,
        opacity: 0,
        texRef: hookTex,
      })}
      <Layout
        ref={hookCompareRow}
        x={0}
        y={310}
        width={720}
        direction={'row'}
        alignItems={'center'}
        justifyContent={'space-between'}
        opacity={0}
        layout
      >
        <Layout direction={'column'} alignItems={'start'} gap={4} layout>
          <Txt
            text={'70 cycles'}
            fontFamily={THEME.fontMono}
            fontSize={44}
            fontWeight={700}
            fill={B3_RED}
          />
          <Txt
            text={'normal 1/sqrt'}
            fontFamily={THEME.fontSerif}
            fontSize={26}
            fontStyle={'italic'}
            fill={B3_MUTED}
          />
        </Layout>
        <Layout direction={'column'} alignItems={'end'} gap={4} layout>
          <Txt
            ref={hookFastNum}
            text={'4 cycles'}
            fontFamily={THEME.fontMono}
            fontSize={44}
            fontWeight={700}
            fill={B3_GREEN}
          />
          <Txt
            text={'0x5f3759df'}
            fontFamily={THEME.fontSerif}
            fontSize={26}
            fontStyle={'italic'}
            fill={B3_MUTED}
          />
        </Layout>
      </Layout>
    </Layout>
  );

  const b0Dur = b0 ? b0.duration : 4.2;
  yield* all(
    cameraPush(1.036, b0Dur),
    (function* () {
      yield* codeRef().selection(lines(1), 0.25, easeOutCubic);

      yield* waitUntil(wordTime(b0, /code|power|1999|nineteen/i, 0.34));
      hookTex().y(148);
      yield* all(
        hookTex().opacity(1, 0.32, easeOutCubic),
        hookTex().y(120, 0.32, easeOutCubic)
      );

      yield* waitUntil(wordTime(b0, /fast|3d|game/i, 0.68));
      hookCompareRow().y(332);
      yield* all(
        hookCompareRow().opacity(1, 0.28, easeOutCubic),
        hookCompareRow().y(310, 0.28, easeOutCubic),
        hookFastNum().scale(1.14, 0.14, easeOutCubic).to(1.0, 0.18, easeOutCubic)
      );
    })()
  );

  // =========================================================================
  // BEAT 1: 3D LIGHTING BOTTLENECK — Clean Staggered Cut + Active 70-Cycle Surge
  // =========================================================================
  yield* waitUntil(b1 ? b1.start : 4.2);

  // Staggered fade-out before bringing in Beat 1 (zero double-exposure)
  yield* all(
    hookTitle().opacity(0, 0.13, easeOutCubic),
    hookExtras().opacity(0, 0.13, easeOutCubic)
  );
  hookTitle().remove();
  hookExtras().remove();

  const b1Group = createRef<Layout>();
  const b1PlaneRef = createRef<Layout>();
  const b1CyclesSig = createSignal(0);
  const b1CyclesTxt = createRef<Txt>();
  const b1AlertBar = createRef<Rect>();
  const unitCircleRef = createRef<Circle>();
  const sweepVecRef = createRef<Line>();
  const normVecRef = createRef<Line>();
  const vecLabelRef = createRef<Txt>();
  const vecSparkRef = createRef<Layout>();
  const invCurveRef = createRef<Spline>();
  const b1Footer = createRef<Txt>();

  const plane1 = createMathPlane({
    x: 36,
    y: 55,
    width: 680,
    height: 520,
    xMin: -0.4,
    xMax: 5.0,
    yMin: -0.25,
    yMax: 2.2,
    xTicks: [1, 2, 3, 4],
    yTicks: [1, 2],
    xLabel: 'x',
    yLabel: 'y',
    opacity: 0,
    planeRef: b1PlaneRef,
  });

  const invPts1 = sampleFunctionPoints(
    (x) => 1 / Math.sqrt(x),
    0.24,
    4.85,
    90,
    plane1.toLocal
  );

  const [oX, oY] = plane1.toLocal(0, 0);
  const [unitRx] = plane1.toLocal(1, 0);
  const unitRadiusPx = Math.abs(unitRx - oX);
  const [rawA1X, rawA1Y] = plane1.toLocal(3.2, 0.9);
  const [rawA2X, rawA2Y] = plane1.toLocal(2.2, 1.85);
  const [rawA3X, rawA3Y] = plane1.toLocal(3.0, 1.7);
  const [normEndX, normEndY] = plane1.toLocal(0.87, 0.493);

  cam.add(
    <Layout ref={b1Group} x={0} y={0}>
      <Txt
        ref={b1CyclesTxt}
        text={() => `CPU: ${String(Math.round(b1CyclesSig())).padStart(2, ' ')} cycles`}
        x={0}
        y={-282}
        fontFamily={THEME.fontMono}
        fontSize={42}
        fontWeight={700}
        fill={B3_WHITE}
        opacity={0}
      />
      {/* Thin red cost meter filling under the CPU counter to keep 12.5–14.9s visually alive */}
      <Rect
        ref={b1AlertBar}
        x={0}
        y={-242}
        width={0}
        height={6}
        radius={3}
        fill={B3_RED}
        opacity={0.9}
      />
      {plane1.node}
      {createSerifText('Hardware sqrt + divide  ·  way too slow', {
        y: 392,
        fontSize: 34,
        fontStyle: 'italic',
        fill: '#C4C6D0',
        opacity: 0,
        txtRef: b1Footer,
      })}
    </Layout>
  );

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
        ref={sweepVecRef}
        points={[
          [oX, oY],
          [rawA1X, rawA1Y],
        ]}
        stroke={B3_GOLD}
        lineWidth={5.5}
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
        lineWidth={6}
        endArrow
        arrowSize={16}
        opacity={0}
      />
      {createSerifText('‖v‖ = 1', {
        x: normEndX + 90,
        y: normEndY - 34,
        fontSize: 36,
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
        lineWidth: 6,
        end: 0,
        opacity: 0,
        splineRef: invCurveRef,
      })}
    </>
  );

  cam.scale(1.0);
  const b1Dur = b1 ? b1.duration : 8.5;
  yield* all(
    cameraPush(1.035, b1Dur),
    (function* () {
      yield* all(
        winBox().y(-425, 0.34, easeInOutCubic),
        codeRef().selection(lines(0, 3), 0.16, easeOutCubic),
        codeRef().fontSize(29, 0.28, easeInOutCubic),
        codeRef().code('float y = 1.0f / sqrtf(x);', 0.3, easeInOutCubic),
        b1PlaneRef().opacity(1, 0.28, easeOutCubic),
        b1CyclesTxt().opacity(1, 0.28, easeOutCubic),
        unitCircleRef().opacity(1, 0.32, easeOutCubic),
        sweepVecRef().end(1, 0.38, easeOutCubic)
      );

      yield* sweepVecRef().points(
        [
          [oX, oY],
          [rawA2X, rawA2Y],
        ],
        0.52,
        easeInOutCubic
      );
      yield* sweepVecRef().points(
        [
          [oX, oY],
          [rawA3X, rawA3Y],
        ],
        0.48,
        easeInOutCubic
      );

      yield* waitUntil(wordTime(b1, /million|second|root/i, 0.42));
      yield* all(
        sweepVecRef().points(
          [
            [oX, oY],
            [normEndX, normEndY],
          ],
          0.4,
          easeInOutCubic
        ),
        sweepVecRef().opacity(0, 0.4, easeInCubic),
        normVecRef().opacity(1, 0.36, easeOutCubic),
        vecLabelRef().opacity(1, 0.32, easeOutCubic),
        flashSpark(vecSparkRef())
      );

      // Draw live 1/sqrt(x) curve + race CPU counter 0 -> 70 cycles + red cost bar surge
      yield* waitUntil(wordTime(b1, /normal|seventy|70|slow/i, 0.68));
      invCurveRef().opacity(1);
      yield* all(
        normVecRef().opacity(0, 0.22, easeOutCubic),
        unitCircleRef().opacity(0, 0.22, easeOutCubic),
        vecLabelRef().opacity(0, 0.22, easeOutCubic),
        invCurveRef().end(1, 1.05, easeInOutCubic),
        b1CyclesSig(70, 0.95, easeOutCubic),
        b1CyclesTxt().fill(B3_RED, 0.75, easeOutCubic),
        b1AlertBar().width(420, 0.95, easeOutCubic),
        b1Footer().opacity(1, 0.38, easeOutCubic)
      );
      // Active red pulse on "Way too slow." (breaks 12.5–14.9s calm trough!)
      yield* all(
        b1CyclesTxt().scale(1.16, 0.16, easeOutCubic).to(1.0, 0.22, easeOutCubic),
        b1AlertBar().scale(1.05, 0.16, easeOutCubic).to(1.0, 0.22, easeOutCubic)
      );
      yield* b1Footer().scale(1.05, 0.18, easeOutCubic).to(1.0, 0.22, easeOutCubic);
    })()
  );

  // =========================================================================
  // BEAT 2: IEEE-754 BIT SCANNER (UNDER-LAYER GLOW — Zero Digit Blur!)
  // =========================================================================
  yield* waitUntil(b2 ? b2.start : 12.7);

  // Staggered fade-out (zero double-exposure)
  yield* b1Group().opacity(0, 0.13, easeOutCubic);
  b1Group().remove();

  const b2Group = createRef<Layout>();
  const bitBar = createRef<Layout>();
  const signBox = createRef<Rect>();
  const expBox = createRef<Rect>();
  const expTxt = createRef<Txt>();
  const mantBox = createRef<Rect>();
  const mantTxt = createRef<Txt>();
  const b2Caption = createRef<Txt>();
  const logPart1 = createRef<Latex>();
  const logPart2 = createRef<Latex>();
  const logPart3 = createRef<Latex>();
  const scanHighlight = createRef<Rect>();

  cam.add(
    <Layout ref={b2Group} x={0} y={0}>
      {/* Scanner glow sits BEHIND the IEEE-754 bar so every digit stays 100% razor sharp! */}
      <Rect
        ref={scanHighlight}
        x={-360}
        y={-2}
        width={42}
        height={130}
        radius={10}
        fill={'rgba(244, 211, 94, 0.45)'}
        opacity={0}
      />
      {createIeee754Bar({
        x: 0,
        y: -25,
        width: 784,
        opacity: 0,
        barRef: bitBar,
        signRef: signBox,
        expRef: expBox,
        expTxtRef: expTxt,
        mantRef: mantBox,
        mantTxtRef: mantTxt,
      })}
      {createSerifText('IEEE 754 · 32-bit float = 4.0', {
        y: 112,
        fontSize: 32,
        fontStyle: 'italic',
        fill: B3_MUTED,
        opacity: 0,
        txtRef: b2Caption,
      })}
      <Layout
        x={0}
        y={255}
        direction={'row'}
        alignItems={'center'}
        justifyContent={'center'}
        gap={18}
        layout
      >
        {createMathTex('{\\color{#F4F4F6} \\log_2(x)}', {
          height: 82,
          opacity: 0,
          texRef: logPart1,
        })}
        {createMathTex('{\\color{#58C4DD} \\approx\\; E}', {
          height: 74,
          opacity: 0,
          texRef: logPart2,
        })}
        {createMathTex('{\\color{#F4D35E} +\\; M}', {
          height: 72,
          opacity: 0,
          texRef: logPart3,
        })}
      </Layout>
    </Layout>
  );

  cam.scale(1.0);
  const b2Dur = b2 ? b2.duration : 7.5;
  yield* all(
    cameraPush(1.032, b2Dur),
    (function* () {
      bitBar().y(14);
      yield* all(
        winBox().y(-345, 0.32, easeInOutCubic),
        codeRef().fontSize(27, 0.26, easeInOutCubic),
        codeRef().code(
          'float y = x;\nlong i = *(long *) &y; // bits as int',
          0.32,
          easeInOutCubic
        ),
        bitBar().opacity(1, 0.32, easeOutCubic),
        bitBar().y(-25, 0.32, easeOutCubic),
        b2Caption().opacity(1, 0.32, easeOutCubic)
      );

      yield* waitUntil(wordTime(b2, /thirty|32|float|trick/i, 0.36));
      scanHighlight().opacity(0.9);
      yield* all(
        codeRef().selection(lines(1), 0.24, easeOutCubic),
        scanHighlight().x(360, 1.35, easeInOutCubic),
        signBox().scale(1.06, 0.2, easeOutCubic).to(1, 0.2, easeOutCubic)
      );
      yield* all(
        scanHighlight().opacity(0, 0.2, easeOutCubic),
        expBox().scale(1.05, 0.22, easeOutCubic).to(1, 0.2, easeOutCubic),
        mantBox().scale(1.04, 0.22, easeOutCubic).to(1, 0.2, easeOutCubic)
      );

      yield* waitUntil(wordTime(b2, /hide|base|log/i, 0.68));
      yield* logPart1().opacity(1, 0.24, easeOutCubic);
      yield* all(
        logPart2().opacity(1, 0.22, easeOutCubic),
        expBox().scale(1.05, 0.18, easeOutCubic).to(1, 0.18, easeOutCubic)
      );
      yield* all(
        logPart3().opacity(1, 0.22, easeOutCubic),
        mantBox().scale(1.04, 0.18, easeOutCubic).to(1, 0.18, easeOutCubic)
      );
    })()
  );

  // =========================================================================
  // BEAT 3: CARRY-BIT HALO + IMPACT ZOOM PUNCH ON 0x5f3759df
  // =========================================================================
  yield* waitUntil(b3 ? b3.start : 20.2);

  // Staggered fade-out of Beat 2 extras before Beat 3 header enters
  yield* all(
    winBox().opacity(0, 0.14, easeOutCubic),
    b2Caption().opacity(0, 0.12, easeOutCubic),
    logPart1().opacity(0, 0.12, easeOutCubic),
    logPart2().opacity(0, 0.12, easeOutCubic),
    logPart3().opacity(0, 0.12, easeOutCubic)
  );

  const logIdentityTex = createRef<Latex>();
  const shiftBadge = createRef<Txt>();
  const carryArc = createRef<CubicBezier>();
  const flyingBitBadge = createRef<Rect>();
  const carryLabel = createRef<Txt>();
  const shiftSpark = createRef<Layout>();
  const magicTxt = createRef<Txt>();
  const accSig = createSignal(0);
  const accTxt = createRef<Txt>();

  // Smooth cubic Bezier arc cleanly above labels; matte halo badge wraps flying "1"
  const arcP0: [number, number] = [-115, -148];
  const arcP1: [number, number] = [-65, -242];
  const arcP2: [number, number] = [25, -242];
  const arcP3: [number, number] = [78, -148];
  const bitProg = createSignal(0);

  b2Group().add(
    <>
      {createMathTex(
        '{\\color{#F4F4F6} \\log_2\\!\\left(\\frac{1}{\\sqrt{x}}\\right) \\;=\\; }{\\color{#F4D35E} -\\frac{1}{2}\\,}{\\color{#F4F4F6} \\log_2(x)}',
        {
          y: -435,
          height: 112,
          opacity: 0,
          texRef: logIdentityTex,
        }
      )}
      {createSerifText('i >> 1   ·   halve in 1 cycle', {
        y: -312,
        fontSize: 34,
        fontStyle: 'italic',
        fill: B3_CYAN,
        opacity: 0,
        txtRef: shiftBadge,
      })}
      <CubicBezier
        ref={carryArc}
        p0={arcP0}
        p1={arcP1}
        p2={arcP2}
        p3={arcP3}
        stroke={B3_SPARK}
        lineWidth={4.5}
        end={0}
        endArrow
        arrowSize={0}
        opacity={0}
      />
      {/* Clean dark matte circular halo so flying "1" NEVER collides visually with the arc stroke! */}
      <Rect
        ref={flyingBitBadge}
        x={() => evalCubic(arcP0, arcP1, arcP2, arcP3, bitProg())[0]}
        y={() => evalCubic(arcP0, arcP1, arcP2, arcP3, bitProg())[1]}
        width={42}
        height={42}
        radius={21}
        fill={'#16161A'}
        stroke={B3_GOLD}
        lineWidth={2.5}
        alignItems={'center'}
        justifyContent={'center'}
        opacity={0}
        layout
      >
        <Txt
          text={'1'}
          fontFamily={THEME.fontMono}
          fontSize={26}
          fontWeight={700}
          fill={B3_GOLD}
        />
      </Rect>
      {createSerifText('carry bit', {
        x: -18,
        y: -268,
        fontSize: 26,
        fontStyle: 'italic',
        fill: B3_SPARK,
        opacity: 0,
        txtRef: carryLabel,
      })}
      {createSparkBurst({
        x: 78,
        y: -120,
        radius: 42,
        color: B3_SPARK,
        sparkRef: shiftSpark,
      })}
      <Txt
        ref={magicTxt}
        text={'i = 0x00000000 - (i >> 1)'}
        x={0}
        y={155}
        fontFamily={THEME.fontMono}
        fontSize={42}
        fontWeight={700}
        fill={B3_GOLD}
        opacity={0}
      />
      <Txt
        ref={accTxt}
        text={() => `Estimate: ${accSig().toFixed(1)}%`}
        x={0}
        y={285}
        fontFamily={THEME.fontMono}
        fontSize={44}
        fontWeight={700}
        fill={B3_CYAN}
        opacity={0}
      />
    </>
  );

  cam.scale(1.0);
  const b3Dur = b3 ? b3.duration : 8.5;
  yield* all(
    cameraPush(1.03, b3Dur),
    (function* () {
      yield* all(
        bitBar().y(-55, 0.36, easeInOutCubic),
        logIdentityTex().opacity(1, 0.36, easeOutCubic)
      );

      yield* waitUntil(wordTime(b3, /shift|right|halv/i, 0.36));
      carryArc().opacity(1);
      flyingBitBadge().opacity(1);
      yield* all(
        shiftBadge().opacity(1, 0.24, easeOutCubic),
        carryArc().end(1, 0.52, easeOutCubic),
        carryArc().arrowSize(14, 0.32, easeOutCubic),
        carryLabel().opacity(1, 0.28, easeOutCubic),
        bitProg(1, 0.56, easeInOutCubic)
      );
      expTxt().text('0100 0000');
      mantTxt().text('1000 0000 0000 0000 0000 000');
      yield* all(
        flyingBitBadge().opacity(0, 0.16, easeOutCubic),
        expBox().x(10, 0.12, easeOutCubic).to(0, 0.16, easeOutCubic),
        mantBox().x(10, 0.12, easeOutCubic).to(0, 0.16, easeOutCubic),
        flashSpark(shiftSpark())
      );

      // Digit-roll hex lock-in + subtle impact zoom punch on exact 0x5f3759df!
      yield* waitUntil(wordTime(b3, /subtract|magic|hex|const/i, 0.68));
      magicTxt().opacity(1);
      const scrambleFrames = [
        '0x3a91c20b',
        '0x5b82e41f',
        '0x5f194a8c',
        '0x5f347e2d',
        '0x5f3759df',
      ];
      yield* all(
        carryArc().opacity(0, 0.22, easeOutCubic),
        carryLabel().opacity(0, 0.22, easeOutCubic),
        accTxt().opacity(1, 0.28, easeOutCubic),
        accSig(96.6, 0.85, easeOutCubic),
        (function* () {
          for (const hex of scrambleFrames) {
            magicTxt().text(`i = ${hex} - (i >> 1)`);
            yield* waitFor(0.08);
          }
        })()
      );
      yield* all(
        magicTxt().scale(1.1, 0.14, easeOutCubic).to(1.0, 0.2, easeOutCubic),
        cam.scale(1.075, 0.14, easeOutCubic).to(1.025, 0.24, easeOutCubic)
      );
    })()
  );

  // =========================================================================
  // BEAT 4: NEWTON'S METHOD — Staggered Cut + Tangent Snap Zoom Punch
  // =========================================================================
  yield* waitUntil(b4 ? b4.start : 28.7);

  yield* b2Group().opacity(0, 0.13, easeOutCubic);
  b2Group().remove();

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

  const plane4 = createMathPlane({
    x: 20,
    y: 65,
    width: 720,
    height: 510,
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

  cam.add(
    <Layout ref={b4Group} x={0} y={0}>
      {createSerifText("Newton's Method", {
        x: 0,
        y: -495,
        fontSize: 42,
        fontStyle: 'italic',
        fill: '#C4C6D0',
      })}
      <Txt
        ref={b4AccTxt}
        text={() => `Accuracy: ${b4AccSig().toFixed(1)}%`}
        x={0}
        y={-418}
        fontFamily={THEME.fontMono}
        fontSize={44}
        fontWeight={700}
        fill={B3_GOLD}
        opacity={0}
      />
      {createMathTex(
        '{\\color{#F4F4F6} y_{n+1} \\mathrel{=} y_n\\!\\left(\\tfrac{3}{2} \\mathbin{-} \\tfrac{x}{2}\\,y_n^2\\right)}',
        {
          y: -305,
          height: 86,
          opacity: 0,
          texRef: newtonTex,
        }
      )}
      {plane4.node}
      {createSerifText('96.6% guess   →   99.8% exact   ·   4 cycles', {
        y: 392,
        fontSize: 34,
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
        fontSize: 28,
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
        end={0}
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
        radius: 50,
        color: B3_SPARK,
        sparkRef: snapSpark,
      })}
    </>
  );

  cam.scale(1.0);
  const b4Dur = b4 ? b4.duration : 8.5;
  yield* all(
    cameraPush(1.03, b4Dur),
    (function* () {
      yield* all(
        b4PlaneRef().opacity(1, 0.3, easeOutCubic),
        b4AccTxt().opacity(1, 0.3, easeOutCubic),
        newtonTex().opacity(1, 0.32, easeOutCubic),
        b4Legend().opacity(1, 0.32, easeOutCubic)
      );

      yield* waitUntil(wordTime(b4, /first|guess|ninety-six|96/i, 0.2));
      yield* all(
        errorGapLine().opacity(1, 0.24, easeOutCubic),
        errorGapLbl().opacity(1, 0.24, easeOutCubic)
      );

      // Green tangent sweeps + dot snaps + punchy camera zoom lock on 99.8%!
      yield* waitUntil(wordTime(b4, /snap|ninety-nine|99/i, 0.56));
      tangentLine().opacity(0.95);
      yield* all(
        errorGapLine().opacity(0, 0.2, easeOutCubic),
        errorGapLbl().opacity(0, 0.2, easeOutCubic),
        tangentLine().end(1, 0.42, easeOutCubic),
        snapDot().position([dotEndX, dotEndY], 0.48, easeOutBack),
        snapDot().fill(B3_GREEN, 0.4, easeOutCubic),
        b4AccSig(99.8, 0.58, easeOutCubic),
        b4AccTxt().fill(B3_GREEN, 0.42, easeOutCubic),
        cam.scale(1.07, 0.16, easeOutCubic).to(1.02, 0.26, easeOutCubic),
        flashSpark(snapSpark())
      );

      yield* waitUntil(wordTime(b4, /four|4|cycl/i, 0.84));
      yield* b4AccTxt().scale(1.12, 0.14, easeOutCubic).to(1.0, 0.2, easeOutCubic);
    })()
  );

  // =========================================================================
  // BEAT 5: 17.5x SPEED RACE (DEAD-CENTER +11px) & EXACT SEAMLESS LOOP
  // =========================================================================
  yield* waitUntil(b5 ? b5.start : 37.2);

  // Staggered fade-out (zero "No slow division" over Newton formula!)
  yield* b4Group().opacity(0, 0.13, easeOutCubic);
  b4Group().remove();

  const b5Group = createRef<Layout>();
  const line1 = createRef<Txt>();
  const line2 = createRef<Txt>();
  const barGroup = createRef<Layout>();
  const slowBar = createRef<Rect>();
  const fastBar = createRef<Rect>();
  const speedCaption = createRef<Txt>();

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

  // Pixel-identical clone of Frame 0 for >40 dB seamless loop return
  const loopTitle = createRef<Txt>();
  const loopBox = createRef<Rect>();
  const loopCode = createRef<Code>();

  cam.add(
    <Layout ref={b5Group} x={0} y={0}>
      {createSerifText('No slow division.', {
        y: -290,
        fontSize: 66,
        fontWeight: 700,
        fill: B3_WHITE,
        opacity: 0,
        txtRef: line1,
      })}
      {createSerifText('No lookup tables.', {
        y: -195,
        fontSize: 66,
        fontWeight: 700,
        fill: B3_CYAN,
        opacity: 0,
        txtRef: line2,
      })}

      {/* Shifted +11px right to optically center bars (dx ~ 0 instead of -11.5px) */}
      <Layout
        ref={barGroup}
        x={11}
        y={25}
        width={740}
        direction={'column'}
        alignItems={'start'}
        gap={26}
        opacity={0}
        layout
      >
        <Layout direction={'column'} gap={8} width={740} alignItems={'start'} layout>
          <Txt
            text={'1 / sqrtf(x)   ·   70 CPU cycles'}
            fontFamily={THEME.fontMono}
            fontSize={28}
            fill={'#C4C6D0'}
          />
          <Rect
            ref={slowBar}
            width={10}
            height={52}
            radius={6}
            fill={slowGrad}
          />
        </Layout>

        <Layout direction={'column'} gap={8} width={740} alignItems={'start'} layout>
          <Txt
            text={'0x5f3759df   ·   4 CPU cycles'}
            fontFamily={THEME.fontMono}
            fontSize={28}
            fill={B3_CYAN}
          />
          <Rect
            ref={fastBar}
            width={10}
            height={52}
            radius={6}
            fill={fastGrad}
          />
        </Layout>
      </Layout>

      {createSerifText('17.5× fewer cycles', {
        y: 235,
        fontSize: 48,
        fontStyle: 'italic',
        fontWeight: 600,
        fill: B3_GOLD,
        opacity: 0,
        txtRef: speedCaption,
      })}

      {createSerifText('1999 · Quake III', {
        y: -365,
        fontSize: 44,
        fontWeight: 600,
        fontStyle: 'italic',
        fill: B3_GOLD,
        opacity: 0,
        txtRef: loopTitle,
      })}
      <Rect
        ref={loopBox}
        x={0}
        y={-150}
        width={784}
        opacity={0}
        radius={22}
        fill={'#2E2E30'}
        direction={'column'}
        clip
        layout
      >
        <Layout
          width={'100%'}
          padding={[34, 36]}
          direction={'row'}
          alignItems={'center'}
          justifyContent={'start'}
          gap={6}
          layout
        >
          <Code
            ref={loopCode}
            highlighter={cppHighlighter}
            fontFamily={THEME.fontMono}
            fontSize={31}
            lineHeight={48}
            code={
              'float Q_rsqrt(float x) {\n  i = 0x5f3759df - (i >> 1);\n}'
            }
          />
        </Layout>
      </Rect>
    </Layout>
  );

  cam.scale(1.0);
  yield* all(
    line1().opacity(1, 0.22, easeOutCubic),
    barGroup().opacity(1, 0.22, easeOutCubic),
    fastBar().width(44, 0.2, easeOutCubic),
    slowBar().width(720, 0.92, linear),
    speedCaption().opacity(1, 0.42, easeOutCubic)
  );

  yield* waitUntil(wordTime(b5, /lookup|table/i, 0.36));
  yield* all(
    line2().opacity(1, 0.22, easeOutCubic),
    speedCaption().scale(1.08, 0.14, easeOutCubic).to(1.0, 0.18, easeOutCubic)
  );

  // Staggered exit into pixel-identical Frame-0 return (zero cross-fade overlap!)
  yield* waitUntil(wordTime(b5, /that|how/i, 0.72));
  yield* all(
    line1().opacity(0, 0.16, easeOutCubic),
    line2().opacity(0, 0.16, easeOutCubic),
    barGroup().opacity(0, 0.16, easeOutCubic),
    speedCaption().opacity(0, 0.16, easeOutCubic)
  );
  yield* all(
    loopTitle().opacity(1, 0.28, easeOutCubic),
    loopBox().opacity(1, 0.28, easeOutCubic)
  );
}
