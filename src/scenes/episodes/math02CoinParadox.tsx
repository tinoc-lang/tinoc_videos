import {
  Circle,
  Latex,
  Layout,
  Line,
  Node,
  Rect,
  Txt,
} from '@revideo/2d';
import {
  all,
  createRef,
  createSignal,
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
  createMathTex,
  createSerifText,
  createSparkBurst,
} from '../../shared/mathComponents';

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

/**
 * Math Short 02 — The 1982 SAT Coin Rotation Paradox (R = 3r -> 4 spins, NOT 3)
 *
 * Exact parametric kinematics (clockwise orbit from 12 o'clock):
 *   Fixed Circle B: center (0, 0), radius R = 3r
 *   Rolling Circle A: radius r
 *   Center path: C(phi) = ((R + r) * sin(phi), -(R + r) * cos(phi))  [screen Y down]
 *   Total CW spin: theta(phi) = phi * (1 + R / r) = 4 * phi
 *
 * At every quarter-orbit checkpoint (90°, 180°, 270°, 360° CW),
 * Circle A completes EXACTLY 1 full spin (arrow points straight UP ↑).
 *
 * Visual design:
 *  - Frame 0 is 100% populated & moving at opacity=1 (zero fade-in, zero code box).
 *  - Safe zone kept cleanly inside 1080x1920 mobile bounds.
 *  - Pixel-identical return to Frame 0 on final beat for seamless replay loops.
 */
export function* runMath02CoinParadox(data: RenderData, stageRef: Reference<Layout>) {
  const stage = stageRef();
  const [b0, b1, b2, b3, b4, b5] = data.beats;

  // Geometry constants (px) — scaled cleanly to fit inside x: [-400, +400], y: [-320, +250]
  const r = 56;
  const R = 3 * r; // 168 px
  const orbitR = R + r; // 224 px
  const cy = -45; // slight vertical lift so bottom choices + captions stay clean

  // Transform-only camera node
  const camRef = createRef<Node>();
  stage.add(<Node ref={camRef} x={0} y={0} scale={1} />);
  const cam = camRef();

  // Animated signals for exact zero-slip rolling motion
  const phiDeg = createSignal(0); // CW orbit angle around B (degrees)
  const spinDeg = () => phiDeg() * 4; // theta = 4 * phi (CW)

  const coinCenterX = () => orbitR * Math.sin((phiDeg() * Math.PI) / 180);
  const coinCenterY = () => cy - orbitR * Math.cos((phiDeg() * Math.PI) / 180);

  // =========================================================================
  // SHARED HERO ELEMENTS (LIVE ON FRAME 0 AT OPACITY 1 — ZERO FADE-IN)
  // =========================================================================
  const hookTitle = createRef<Txt>();
  const hookSub = createRef<Txt>();
  const orbitGroup = createRef<Node>();
  const circleB = createRef<Circle>();
  const orbitTrack = createRef<Circle>();
  const orbitLabel = createRef<Txt>();
  const radiusLineB = createRef<Line>();
  const radiusLabelB = createRef<Txt>();
  const coinGroup = createRef<Node>();
  const coinBody = createRef<Circle>();
  const coinArrow = createRef<Line>();
  const coinDot = createRef<Circle>();
  const coinLabelA = createRef<Txt>();
  const radiusLineA = createRef<Line>();
  const spinCounterTxt = createRef<Txt>();
  const spinSpark = createRef<Layout>();

  const choicesRow = createRef<Layout>();
  const choice3Ref = createRef<Txt>();
  const strike3Ref = createRef<Line>();
  const missing4Ref = createRef<Rect>();

  cam.add(
    <>
      {/* Top Hook Headline — visible immediately at Frame 0 */}
      {createSerifText('1982 SAT: NONE ARE RIGHT', {
        y: -465,
        fontSize: 48,
        fontWeight: 700,
        fill: B3_GOLD,
        opacity: 1,
        txtRef: hookTitle,
      })}
      {createSerifText('How many full spins does A make?', {
        y: -405,
        fontSize: 32,
        fontStyle: 'italic',
        fill: '#C4C6D0',
        opacity: 1,
        txtRef: hookSub,
      })}

      {/* Central Circle Assembly */}
      <Node ref={orbitGroup} x={0} y={0}>
        {/* Dashed center-orbit track (R + r = 4r) — hidden until Beat 2 reveal */}
        <Circle
          ref={orbitTrack}
          x={0}
          y={cy}
          size={orbitR * 2}
          stroke={B3_CYAN}
          lineWidth={4}
          lineDash={[14, 12]}
          end={0}
          opacity={0}
        />
        {createSerifText('Center path: R + r = 4r', {
          x: 0,
          y: cy + orbitR + 42,
          fontSize: 30,
          fontStyle: 'italic',
          fill: B3_CYAN,
          opacity: 0,
          txtRef: orbitLabel,
        })}

        {/* Fixed Circle B (R = 3r) */}
        <Circle
          ref={circleB}
          x={0}
          y={cy}
          size={R * 2}
          fill={'#1F2026'}
          stroke={B3_WHITE}
          lineWidth={5}
        />
        <Txt
          text={'B'}
          x={0}
          y={cy}
          fontFamily={THEME.fontSerif}
          fontSize={64}
          fontWeight={700}
          fill={'#6E707C'}
        />

        {/* Radius label for B */}
        <Line
          ref={radiusLineB}
          points={[
            [0, cy],
            [R, cy],
          ]}
          stroke={B3_WHITE}
          lineWidth={3}
          end={0}
          opacity={0}
        />
        {createSerifText('R = 3r', {
          x: R * 0.52,
          y: cy - 28,
          fontSize: 28,
          fontWeight: 600,
          fill: B3_WHITE,
          opacity: 0,
          txtRef: radiusLabelB,
        })}

        {/* Rolling Circle A (r = 1) with live parametric position & spin */}
        <Node ref={coinGroup} x={coinCenterX} y={coinCenterY}>
          <Circle
            ref={coinBody}
            size={r * 2}
            fill={'#26303D'}
            stroke={B3_CYAN}
            lineWidth={5}
          />
          <Line
            ref={radiusLineA}
            points={[
              [0, 0],
              [r, 0],
            ]}
            stroke={B3_GOLD}
            lineWidth={3}
            opacity={0}
          />
          <Node rotation={spinDeg}>
            <Line
              ref={coinArrow}
              points={[
                [0, 14],
                [0, -r + 12],
              ]}
              stroke={B3_GOLD}
              lineWidth={5.5}
              endArrow
              arrowSize={15}
              lineCap={'round'}
            />
            <Circle
              ref={coinDot}
              x={0}
              y={-r + 10}
              size={10}
              fill={B3_SPARK}
            />
          </Node>
          <Txt
            ref={coinLabelA}
            text={'A'}
            x={0}
            y={-r - 28}
            fontFamily={THEME.fontSerif}
            fontSize={34}
            fontWeight={700}
            fill={B3_CYAN}
          />
        </Node>

        {/* Live spin counter (center inside B during live proof) */}
        <Txt
          ref={spinCounterTxt}
          text={'0'}
          x={0}
          y={cy}
          fontFamily={THEME.fontMono}
          fontSize={120}
          fontWeight={700}
          fill={B3_WHITE}
          opacity={0}
        />
        {createSparkBurst({
          x: 0,
          y: cy,
          radius: 95,
          color: B3_SPARK,
          sparkRef: spinSpark,
        })}
      </Node>

      {/* Compact Original 1982 SAT Choices Row (visible at Frame 0!) */}
      <Layout
        ref={choicesRow}
        x={0}
        y={315}
        width={820}
        direction={'row'}
        alignItems={'center'}
        justifyContent={'space-between'}
        opacity={1}
        layout
      >
        <Txt text={'A: 3/2'} fontFamily={THEME.fontMono} fontSize={32} fontWeight={600} fill={'#C4C6D0'} />
        <Node>
          <Txt
            ref={choice3Ref}
            text={'B: 3'}
            fontFamily={THEME.fontMono}
            fontSize={32}
            fontWeight={700}
            fill={B3_WHITE}
          />
          <Line
            ref={strike3Ref}
            points={[
              [-44, 0],
              [44, 0],
            ]}
            stroke={B3_RED}
            lineWidth={5}
            end={0}
            opacity={0}
          />
        </Node>
        <Rect
          ref={missing4Ref}
          width={0}
          height={48}
          radius={8}
          fill={'rgba(131, 193, 103, 0.16)'}
          stroke={B3_GREEN}
          lineWidth={2.5}
          alignItems={'center'}
          justifyContent={'center'}
          opacity={0}
          clip
          layout
        >
          <Txt text={'4?'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={700} fill={B3_GREEN} />
        </Rect>
        <Txt text={'C: 6'} fontFamily={THEME.fontMono} fontSize={32} fontWeight={600} fill={'#C4C6D0'} />
        <Txt text={'D: 9/2'} fontFamily={THEME.fontMono} fontSize={32} fontWeight={600} fill={'#C4C6D0'} />
        <Txt text={'E: 9'} fontFamily={THEME.fontMono} fontSize={32} fontWeight={600} fill={'#C4C6D0'} />
      </Layout>
    </>
  );

  // =========================================================================
  // BEAT 0: HOOK (0.0 -> ~2.3s) — immediate subtle roll right on Frame 0!
  // =========================================================================
  const b0Dur = b0 ? b0.duration : 2.3;
  yield* all(
    cam.scale(1.03, b0Dur, easeInOutSine),
    phiDeg(24, b0Dur * 0.72, easeInOutCubic).to(0, b0Dur * 0.28, easeInOutCubic)
  );

  // =========================================================================
  // BEAT 1: SETUP + UNROLLED FLAT-LINE TRAP (3 spins)
  // =========================================================================
  yield* waitUntil(b1 ? b1.start : 2.3);
  cam.scale(1.0);

  const flatGroup = createRef<Node>();
  const flatTrack = createRef<Line>();
  const flatCoin = createRef<Node>();
  const flatArrow = createRef<Node>();
  const flatCountTxt = createRef<Txt>();
  const flatX = createSignal(-300); // spans [-300, +300] = 600px = 3 * 2pi*r_flat
  const flatCoinR = 44;
  const flatSpinDeg = () => ((flatX() + 300) / 600) * 1080; // 3 full spins

  cam.add(
    <Node ref={flatGroup} x={0} y={-20} opacity={0}>
      <Line
        ref={flatTrack}
        points={[
          [-300, 50],
          [300, 50],
        ]}
        stroke={B3_WHITE}
        lineWidth={5}
        end={0}
      />
      {[-300, -100, 100, 300].map((tx, idx) => (
        <>
          <Line
            points={[
              [tx, 38],
              [tx, 62],
            ]}
            stroke={'#9A9CA8'}
            lineWidth={3}
          />
          <Txt
            text={idx === 0 ? '0' : String(idx)}
            x={tx}
            y={94}
            fontFamily={THEME.fontMono}
            fontSize={28}
            fill={idx === 3 ? B3_RED : B3_MUTED}
          />
        </>
      ))}
      <Txt
        text={'Flat length = circumference of B (3 × 2πr)'}
        x={0}
        y={155}
        fontFamily={THEME.fontSerif}
        fontSize={30}
        fontStyle={'italic'}
        fill={B3_MUTED}
      />
      <Node ref={flatCoin} x={flatX} y={50 - flatCoinR}>
        <Circle size={flatCoinR * 2} fill={'#26303D'} stroke={B3_CYAN} lineWidth={4.5} />
        <Node rotation={flatSpinDeg}>
          <Line
            ref={flatArrow}
            points={[
              [0, 10],
              [0, -flatCoinR + 9],
            ]}
            stroke={B3_GOLD}
            lineWidth={4.5}
            endArrow
            arrowSize={12}
            lineCap={'round'}
          />
        </Node>
      </Node>
      <Txt
        ref={flatCountTxt}
        text={'0 spins'}
        x={0}
        y={-150}
        fontFamily={THEME.fontMono}
        fontSize={58}
        fontWeight={700}
        fill={B3_WHITE}
      />
    </Node>
  );

  // Show R = 3r & r=1 cleanly first
  radiusLineB().opacity(1);
  radiusLineA().opacity(1);
  yield* all(
    hookTitle().text('Circle B = 3× Circle A', 0.2),
    hookSub().text('Unroll B flat to count rolls', 0.2),
    radiusLineB().end(1, 0.35, easeOutCubic),
    radiusLabelB().opacity(1, 0.3, easeOutCubic)
  );

  // Unroll B into flat track when narration says "Unroll"
  yield* waitUntil(wordTime(b1, /unroll|flat/i, 0.38));
  yield* all(
    orbitGroup().opacity(0, 0.22, easeOutCubic),
    flatGroup().opacity(1, 0.22, easeOutCubic),
    flatTrack().end(1, 0.38, easeOutCubic)
  );

  // Roll flat coin across 3 full turns
  yield* all(
    flatX(-100, 0.62, linear),
    flatCountTxt().text('1 spin', 0.1)
  );
  yield* all(
    flatX(100, 0.62, linear),
    flatCountTxt().text('2 spins', 0.1)
  );
  yield* all(
    flatX(300, 0.62, linear),
    flatCountTxt().text('3 spins', 0.1),
    flatCountTxt().fill(B3_RED, 0.25, easeOutCubic)
  );

  // Strike through B: 3 when narrator says "everyone picked three"
  yield* waitUntil(wordTime(b1, /picked|everyone/i, 0.8));
  strike3Ref().opacity(1);
  yield* all(
    choice3Ref().fill(B3_RED, 0.25, easeOutCubic),
    strike3Ref().end(1, 0.3, easeOutCubic),
    choice3Ref().scale(1.16, 0.14, easeOutCubic).to(1.0, 0.2, easeOutCubic)
  );

  // =========================================================================
  // BEAT 2: WRAP BACK UP -> HIGHLIGHT CENTER PATH (R + r = 4r)
  // =========================================================================
  yield* waitUntil(b2 ? b2.start : 9.2);
  yield* all(
    flatGroup().opacity(0, 0.18, easeOutCubic),
    radiusLineB().opacity(0, 0.18, easeOutCubic),
    radiusLabelB().opacity(0, 0.18, easeOutCubic),
    radiusLineA().opacity(0, 0.18, easeOutCubic)
  );
  flatGroup().remove();

  yield* all(
    hookTitle().text('Watch A’s Center', 0.18),
    hookSub().text('Not B’s rim', 0.18),
    orbitGroup().opacity(1, 0.22, easeOutCubic),
    circleB().opacity(0.38, 0.3, easeOutCubic)
  );

  orbitTrack().opacity(1);
  yield* waitUntil(wordTime(b2, /center|radius|four/i, 0.42));
  yield* all(
    orbitTrack().end(1, 0.85, easeInOutCubic),
    orbitLabel().opacity(1, 0.38, easeOutCubic),
    cam.scale(1.05, 0.6, easeInOutSine)
  );

  // =========================================================================
  // BEAT 3: LIVE CHECKPOINTS (90° -> 1, 180° -> 2, 270° -> 3, 360° -> 4)
  // =========================================================================
  yield* waitUntil(b3 ? b3.start : 15.0);
  cam.scale(1.0);
  spinCounterTxt().opacity(1);
  yield* all(
    hookTitle().text('Count Each Full Spin (↑)', 0.18),
    hookSub().text('Every 90° around B = 1 spin', 0.18)
  );

  // Exact parametric quarter-orbits: arrow points straight UP at every stop!
  yield* phiDeg(90, 0.95, easeInOutCubic);
  spinCounterTxt().text('1');
  yield* spinCounterTxt().scale(1.22, 0.12, easeOutCubic).to(1.0, 0.16, easeOutCubic);

  yield* phiDeg(180, 0.95, easeInOutCubic);
  spinCounterTxt().text('2');
  yield* spinCounterTxt().scale(1.22, 0.12, easeOutCubic).to(1.0, 0.16, easeOutCubic);

  yield* phiDeg(270, 0.95, easeInOutCubic);
  spinCounterTxt().text('3');
  yield* spinCounterTxt().scale(1.22, 0.12, easeOutCubic).to(1.0, 0.16, easeOutCubic);

  yield* phiDeg(360, 0.95, easeInOutCubic);
  spinCounterTxt().text('4');
  spinCounterTxt().fill(B3_GREEN);
  yield* all(
    spinCounterTxt().scale(1.32, 0.16, easeOutBack).to(1.08, 0.2, easeOutCubic),
    cam.scale(1.06, 0.16, easeOutCubic).to(1.02, 0.24, easeOutCubic),
    flashSpark(spinSpark())
  );

  // Reset angle cleanly mod 360 so next frame matches 0° exactly
  phiDeg(0);

  // =========================================================================
  // BEAT 4: 4 WASN'T LISTED + 300,000 SCORES RECALCULATED
  // =========================================================================
  yield* waitUntil(b4 ? b4.start : 20.0);
  cam.scale(1.0);
  const scoresSig = createSignal(0);
  const scoresTxt = createRef<Txt>();
  const scoresSub = createRef<Txt>();

  cam.add(
    <Layout x={0} y={-40} direction={'column'} alignItems={'center'} gap={16} layout>
      <Txt
        ref={scoresTxt}
        text={() => Math.round(scoresSig()).toLocaleString('en-US')}
        fontFamily={THEME.fontMono}
        fontSize={96}
        fontWeight={700}
        fill={B3_GOLD}
        opacity={0}
      />
      {createSerifText('SAT math scores recalculated', {
        fontSize: 38,
        fontStyle: 'italic',
        fill: B3_WHITE,
        opacity: 0,
        txtRef: scoresSub,
      })}
    </Layout>
  );

  missing4Ref().opacity(1);
  yield* all(
    hookTitle().text('4 Wasn’t Even Listed', 0.16),
    hookSub().text('3 students caught ETS’s mistake', 0.16),
    orbitGroup().opacity(0, 0.22, easeOutCubic),
    missing4Ref().width(76, 0.3, easeOutBack),
    scoresTxt().opacity(1, 0.28, easeOutCubic),
    scoresSub().opacity(1, 0.3, easeOutCubic),
    scoresSig(300000, 1.35, easeOutCubic)
  );

  // =========================================================================
  // BEAT 5: FORMULA REVEAL + SEAMLESS MATCH-CUT TO FRAME 0
  // =========================================================================
  yield* waitUntil(b5 ? b5.start : 24.2);

  const formulaTex = createRef<Latex>();
  const formulaSub = createRef<Latex>();

  cam.add(
    <>
      {createMathTex('{\\color{#83C167} N_{\\text{out}} = \\frac{R}{r} + 1}', {
        y: -115,
        height: 112,
        opacity: 0,
        texRef: formulaTex,
      })}
      {createMathTex('{\\color{#9A9CA8} N_{\\text{in}} = \\frac{R}{r} - 1}', {
        y: 55,
        height: 92,
        opacity: 0,
        texRef: formulaSub,
      })}
    </>
  );

  yield* all(
    scoresTxt().opacity(0, 0.16, easeOutCubic),
    scoresSub().opacity(0, 0.16, easeOutCubic),
    hookTitle().text('General Formula', 0.16),
    hookSub().text('Outside adds +1 full revolution', 0.16),
    formulaTex().opacity(1, 0.32, easeOutCubic),
    formulaSub().opacity(1, 0.38, easeOutCubic)
  );

  // Seamless return to pixel-identical Frame 0 right on final words ("exact reason")
  yield* waitUntil(wordTime(b5, /exact|reason/i, 0.72));
  orbitTrack().opacity(0);
  orbitLabel().opacity(0);
  spinCounterTxt().opacity(0);
  circleB().opacity(1);
  strike3Ref().opacity(0);
  strike3Ref().end(0);
  choice3Ref().fill(B3_WHITE);
  missing4Ref().width(0);
  missing4Ref().opacity(0);
  phiDeg(0);

  yield* all(
    formulaTex().opacity(0, 0.14, easeOutCubic),
    formulaSub().opacity(0, 0.14, easeOutCubic),
    hookTitle().text('1982 SAT: NONE ARE RIGHT', 0.14),
    hookSub().text('How many full spins does A make?', 0.14),
    orbitGroup().opacity(1, 0.24, easeOutCubic)
  );
}
