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
  ThreadGenerator,
  tween,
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

/** Safe thousands formatter (avoids locale/ICU quirks inside headless Chromium). */
function formatThousands(val: number): string {
  const safe = Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
  return String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Fade out -> instant swap while invisible -> fade in (ZERO character-scramble gibberish!). */
function* swapTextPair(
  title: Txt,
  nextTitle: string,
  sub: Txt,
  nextSub: string,
  fadeDur = 0.12
): ThreadGenerator {
  yield* all(title.opacity(0, fadeDur, easeOutCubic), sub.opacity(0, fadeDur, easeOutCubic));
  title.text(nextTitle);
  sub.text(nextSub);
  yield* all(title.opacity(1, fadeDur, easeOutCubic), sub.opacity(1, fadeDur, easeOutCubic));
}

function* pulseNode(node: Node, peak = 1.055, halfDur = 0.35): ThreadGenerator {
  yield* node.scale(peak, halfDur, easeInOutSine);
  yield* node.scale(1.0, halfDur, easeInOutSine);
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
 * Math Short 02 (v3.1 FINAL) — The 1982 SAT Coin Rotation Paradox (R = 3r -> 4 spins, NOT 3)
 *
 * v2 fixes applied:
 *  - Ensures STIX Two Text fonts & pre-mounted MathJax <Latex> SVGs load cleanly before Frame 0.
 *  - Bigger, bolder mobile Frame-0 headline (74px bold gold) + non-italic 36px sub.
 *  - Immediate Frame-0 rolling motion (phiDeg rock + subtle scale pulse).
 *  - Zero Revideo character-scramble morphs (uses swapTextPair everywhere).
 *  - Bulletproof absolute-positioned 300,000 counter (removed <Layout layout> flex wrapper).
 *  - Strict exit -> 0.08s clear gap -> enter transition from Beat 4 to Beat 5 (zero overlap).
 *  - Angled radiusLineB (-40 deg, rInner=46) clears centered "B" glyph.
 *  - orbitLabel moved to y = cy + orbitR + r + 38 (273) — clears Coin A bottom (235).
 *  - Widened [4?] green badge (112x58) + choicesRow gap=42 at y=355.
 *  - Tightened static holds with continuous micro-motion (no dead hold > 1.6s).
 *  - Exact 0.72s quarter-orbit checkpoint ticks synced with scripts/render.mjs SFX.
 */
export function* runMath02CoinParadox(data: RenderData, stageRef: Reference<Layout>) {
  // Ensure bundled STIX Two Text serif fonts are loaded before rendering Frame 0
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    yield document.fonts.ready;
  }

  const stage = stageRef();
  const [b0, b1, b2, b3, b4, b5] = data.beats;

  // Geometry constants (px) — scaled cleanly inside 1080x1920 Shorts safe zone
  const r = 56;
  const R = 3 * r; // 168 px
  const orbitR = R + r; // 224 px
  const cy = -45;

  // Angled upper-right radius line for Circle B (clears centered "B" glyph completely)
  const radAngle = (-40 * Math.PI) / 180;
  const rInner = 46;
  const cosA = Math.cos(radAngle);
  const sinA = Math.sin(radAngle);
  const rx0 = rInner * cosA;
  const ry0 = cy + rInner * sinA;
  const rx1 = R * cosA;
  const ry1 = cy + R * sinA;
  const rMid = (rInner + R) * 0.52;
  const rLabelX = rMid * cosA + sinA * 32;
  const rLabelY = cy + rMid * sinA - cosA * 32;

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
  const labelBRef = createRef<Txt>();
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

  const choicesRow = createRef<Node>();
  const choiceARef = createRef<Txt>();
  const choiceBWrap = createRef<Node>();
  const choice3Ref = createRef<Txt>();
  const strike3Ref = createRef<Line>();
  const missing4Ref = createRef<Rect>();
  const choiceCRef = createRef<Txt>();
  const choiceDRef = createRef<Txt>();
  const choiceERef = createRef<Txt>();

  // Pre-mounted Beat 4 payoff texts (non-<Layout> absolute positioning fixes invisible counter!)
  const scoresTxt = createRef<Txt>();
  const scoresSub = createRef<Txt>();

  // Pre-mounted Beat 5 MathJax <Latex> SVGs (compiles before Frame 0 so zero pop-in!)
  const formulaTex = createRef<Latex>();
  const formulaSub = createRef<Latex>();

  cam.add(
    <>
      {/* Top Hook Headline — large, high-contrast, readable muted on mobile */}
      {createSerifText('1982 SAT: NONE RIGHT', {
        y: -472,
        width: 960,
        fontSize: 70,
        fontWeight: 700,
        fill: B3_GOLD,
        opacity: 1,
        txtRef: hookTitle,
      })}
      {createSerifText('How many full spins does A make?', {
        y: -396,
        width: 920,
        fontSize: 36,
        fontStyle: 'normal',
        fill: '#D4D6DF',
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
          lineWidth={4.5}
          lineDash={[14, 12]}
          end={0}
          opacity={0}
        />
        {/* Placed cleanly BELOW Coin A's 180-deg bottom edge (cy + orbitR + r = 235) */}
        {createSerifText('Center path: R + r = 4r', {
          x: 0,
          y: cy + orbitR + r + 38,
          width: 820,
          fontSize: 32,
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
          ref={labelBRef}
          text={'B'}
          x={0}
          y={cy}
          fontFamily={THEME.fontSerif}
          fontSize={64}
          fontWeight={700}
          fill={'#7B7D89'}
          opacity={1}
        />

        {/* Angled radius line for B (-40 deg, starts outside "B" glyph) */}
        <Line
          ref={radiusLineB}
          points={[
            [rx0, ry0],
            [rx1, ry1],
          ]}
          stroke={B3_GOLD}
          lineWidth={3.5}
          end={0}
          opacity={0}
        />
        {createSerifText('R = 3r', {
          x: rLabelX,
          y: rLabelY,
          fontSize: 30,
          fontWeight: 700,
          fill: B3_GOLD,
          opacity: 0,
          txtRef: radiusLabelB,
        })}

        {/* Rolling Circle A (r = 56) with live parametric position & spin */}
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

        {/* Live spin counter (center inside B during Beat 3 proof) */}
        <Txt
          ref={spinCounterTxt}
          text={'0'}
          x={0}
          y={cy}
          fontFamily={THEME.fontMono}
          fontSize={126}
          fontWeight={700}
          fill={B3_WHITE}
          opacity={0}
        />
        {createSparkBurst({
          x: 0,
          y: cy,
          radius: 100,
          color: B3_SPARK,
          sparkRef: spinSpark,
        })}
      </Node>

      {/* Pre-mounted Beat 4 Counter — ABSOLUTE POSITIONED (no flex <Layout> collapse!) */}
      <Txt
        ref={scoresTxt}
        x={0}
        y={-82}
        width={920}
        textAlign={'center'}
        text={'0'}
        fontFamily={THEME.fontMono}
        fontSize={114}
        fontWeight={700}
        fill={B3_GOLD}
        opacity={0}
      />
      {createSerifText('SAT math scores recalculated', {
        x: 0,
        y: 16,
        width: 920,
        textAlign: 'center',
        fontSize: 40,
        fontStyle: 'italic',
        fill: B3_WHITE,
        opacity: 0,
        txtRef: scoresSub,
      })}

      {/* Pre-mounted Beat 5 MathJax <Latex> Formulas (pre-compiled before Frame 0) */}
      {createMathTex('{\\color{#83C167} N_{\\text{out}} = \\frac{R}{r} + 1}', {
        y: -115,
        height: 118,
        opacity: 0,
        texRef: formulaTex,
      })}
      {createMathTex('{\\color{#9A9CA8} N_{\\text{in}} = \\frac{R}{r} - 1}', {
        y: 62,
        height: 96,
        opacity: 0,
        texRef: formulaSub,
      })}

      {/* Original 1982 SAT Choices Row — pure absolute coordinates (zero flex collision!) */}
      <Node ref={choicesRow} x={0} y={355} opacity={1}>
        <Txt ref={choiceARef} x={-320} y={0} text={'A: 3/2'} textAlign={'center'} fontFamily={THEME.fontMono} fontSize={32} fontWeight={600} fill={'#C4C6D0'} />
        <Node ref={choiceBWrap} x={-160} y={0}>
          <Txt
            ref={choice3Ref}
            x={0}
            y={0}
            text={'B: 3'}
            textAlign={'center'}
            fontFamily={THEME.fontMono}
            fontSize={32}
            fontWeight={700}
            fill={B3_WHITE}
          />
          <Line
            ref={strike3Ref}
            x={0}
            y={0}
            points={[
              [-44, 0],
              [44, 0],
            ]}
            stroke={B3_RED}
            lineWidth={5}
            lineCap={'round'}
            end={0}
            opacity={0}
          />
        </Node>
        <Rect
          ref={missing4Ref}
          x={-75}
          y={0}
          width={98}
          height={56}
          radius={12}
          fill={'rgba(131, 193, 103, 0.16)'}
          stroke={B3_GREEN}
          lineWidth={3}
          scale={0}
          opacity={0}
        >
          <Txt text={'4?'} x={0} y={1} textAlign={'center'} fontFamily={THEME.fontMono} fontSize={32} fontWeight={700} fill={B3_GREEN} />
        </Rect>
        <Txt ref={choiceCRef} x={0} y={0} text={'C: 6'} textAlign={'center'} fontFamily={THEME.fontMono} fontSize={32} fontWeight={600} fill={'#C4C6D0'} />
        <Txt ref={choiceDRef} x={160} y={0} text={'D: 9/2'} textAlign={'center'} fontFamily={THEME.fontMono} fontSize={32} fontWeight={600} fill={'#C4C6D0'} />
        <Txt ref={choiceERef} x={320} y={0} text={'E: 9'} textAlign={'center'} fontFamily={THEME.fontMono} fontSize={32} fontWeight={600} fill={'#C4C6D0'} />
      </Node>
    </>
  );

  // =========================================================================
  // BEAT 0: HOOK (0.0s -> b1.start) — immediate rolling motion on Frame 0!
  // =========================================================================
  const b0Dur = b0 ? b0.duration : 2.1;
  yield* all(
    cam.scale(1.04, b0Dur, easeInOutSine),
    phiDeg(32, b0Dur * 0.65, easeInOutCubic).to(0, b0Dur * 0.35, easeInOutCubic)
  );

  // =========================================================================
  // BEAT 1: SETUP + UNROLLED FLAT-LINE TRAP (3 spins)
  // =========================================================================
  yield* waitUntil(b1 ? b1.start : 2.1);
  cam.scale(1.0);

  const flatGroup = createRef<Node>();
  const flatTrack = createRef<Line>();
  const flatCoin = createRef<Node>();
  const flatArrow = createRef<Node>();
  const flatCountTxt = createRef<Txt>();
  const flatX = createSignal(-300);
  const flatCoinR = 44;
  const flatSpinDeg = () => ((flatX() + 300) / 600) * 1080;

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

  // Show angled R = 3r cleanly (no scramble morph, active radius pulse)
  radiusLineB().opacity(1);
  radiusLineA().opacity(1);
  yield* all(
    swapTextPair(hookTitle(), 'Circle B = 3× Circle A', hookSub(), 'Unroll B flat to count rolls', 0.12),
    radiusLineB().end(1, 0.35, easeOutCubic),
    radiusLabelB().opacity(1, 0.28, easeOutCubic),
    phiDeg(16, 0.55, easeInOutSine).to(0, 0.45, easeInOutSine)
  );

  // Unroll B into flat track when narration says "Roll" / "flat"
  yield* waitUntil(wordTime(b1, /roll|unroll|flat/i, 0.36));
  yield* all(
    orbitGroup().opacity(0, 0.2, easeOutCubic),
    flatGroup().opacity(1, 0.2, easeOutCubic),
    flatTrack().end(1, 0.34, easeOutCubic)
  );

  // Roll flat coin smoothly across 3 full turns (instant text swap, no scramble!)
  flatCountTxt().text('1 spin');
  yield* flatX(-100, 0.55, linear);
  flatCountTxt().text('2 spins');
  yield* flatX(100, 0.55, linear);
  flatCountTxt().text('3 spins');
  yield* all(
    flatX(300, 0.55, linear),
    flatCountTxt().fill(B3_RED, 0.22, easeOutCubic)
  );

  // Active pulse + strike through B: 3 when narrator says "picked three"
  yield* waitUntil(wordTime(b1, /picked|sat|three/i, 0.78));
  strike3Ref().opacity(1);
  yield* all(
    choice3Ref().fill(B3_RED, 0.2, easeOutCubic),
    strike3Ref().end(1, 0.26, easeOutCubic),
    choice3Ref().scale(1.18, 0.14, easeOutCubic).to(1.0, 0.18, easeOutCubic),
    pulseNode(flatCountTxt(), 1.08, 0.22)
  );

  // =========================================================================
  // BEAT 2: WRAP BACK UP -> HIGHLIGHT CENTER PATH (R + r = 4r)
  // =========================================================================
  yield* waitUntil(b2 ? b2.start : 7.8);
  yield* all(
    flatGroup().opacity(0, 0.16, easeOutCubic),
    radiusLineB().opacity(0, 0.16, easeOutCubic),
    radiusLabelB().opacity(0, 0.16, easeOutCubic),
    radiusLineA().opacity(0, 0.16, easeOutCubic)
  );
  flatGroup().remove();

  yield* all(
    swapTextPair(hookTitle(), 'Watch A’s Center', hookSub(), 'Without slipping around B', 0.12),
    orbitGroup().opacity(1, 0.2, easeOutCubic),
    circleB().opacity(0.38, 0.26, easeOutCubic)
  );

  orbitTrack().opacity(1);
  yield* waitUntil(wordTime(b2, /center|travels|radius|four/i, 0.38));
  yield* all(
    orbitTrack().end(1, 0.75, easeInOutCubic),
    orbitLabel().opacity(1, 0.34, easeOutCubic),
    cam.scale(1.045, 0.55, easeInOutSine),
    phiDeg(28, 0.65, easeInOutSine).to(0, 0.45, easeInOutSine)
  );

  // Keep motion alive before Beat 3 if narration finishes slightly after track completes
  const b3Start = b3 ? b3.start : 12.6;
  if (useThread().time() < b3Start - 0.5) {
    yield* all(
      pulseNode(orbitLabel(), 1.06, 0.35),
      coinBody().stroke(B3_GOLD, 0.25).to(B3_CYAN, 0.35)
    );
  }

  // =========================================================================
  // BEAT 3: LIVE CHECKPOINTS (90° -> 1, 180° -> 2, 270° -> 3, 360° -> 4)
  // Exact 0.72s per quarter-orbit (synced with scripts/render.mjs SFX!)
  // =========================================================================
  yield* waitUntil(b3Start);
  cam.scale(1.0);
  labelBRef().opacity(0);
  spinCounterTxt().opacity(1);
  spinCounterTxt().text('0');
  spinCounterTxt().fill(B3_WHITE);
  yield* swapTextPair(
    hookTitle(),
    'Count Each Full Spin (↑)',
    hookSub(),
    'Every 90° around B = 1 spin',
    0.12
  );

  yield* phiDeg(90, 0.72, easeInOutCubic);
  spinCounterTxt().text('1');
  yield* spinCounterTxt().scale(1.22, 0.1, easeOutCubic).to(1.0, 0.14, easeOutCubic);

  yield* phiDeg(180, 0.72, easeInOutCubic);
  spinCounterTxt().text('2');
  yield* spinCounterTxt().scale(1.22, 0.1, easeOutCubic).to(1.0, 0.14, easeOutCubic);

  yield* phiDeg(270, 0.72, easeInOutCubic);
  spinCounterTxt().text('3');
  yield* spinCounterTxt().scale(1.22, 0.1, easeOutCubic).to(1.0, 0.14, easeOutCubic);

  yield* phiDeg(360, 0.72, easeInOutCubic);
  spinCounterTxt().text('4');
  spinCounterTxt().fill(B3_GREEN);
  yield* all(
    spinCounterTxt().scale(1.34, 0.14, easeOutBack).to(1.08, 0.18, easeOutCubic),
    cam.scale(1.06, 0.14, easeOutCubic).to(1.02, 0.22, easeOutCubic),
    flashSpark(spinSpark())
  );

  // Reset angle cleanly mod 360 so next frame matches 0° exactly
  phiDeg(0);

  // =========================================================================
  // BEAT 4: 4 WASN'T LISTED + BULLETPROOF 300,000 COUNTER
  // =========================================================================
  yield* waitUntil(b4 ? b4.start : 17.5);
  cam.scale(1.0);
  scoresTxt().text('0');
  missing4Ref().opacity(1);

  yield* all(
    swapTextPair(
      hookTitle(),
      '4 Wasn’t Even Listed',
      hookSub(),
      '3 students proved ETS wrong',
      0.12
    ),
    orbitGroup().opacity(0, 0.2, easeOutCubic),
    choiceARef().x(-375, 0.3, easeOutCubic),
    choiceBWrap().x(-225, 0.3, easeOutCubic),
    missing4Ref().scale(1, 0.32, easeOutBack),
    choiceCRef().x(75, 0.3, easeOutCubic),
    choiceDRef().x(225, 0.3, easeOutCubic),
    choiceERef().x(375, 0.3, easeOutCubic),
    scoresTxt().opacity(1, 0.22, easeOutCubic),
    scoresSub().opacity(1, 0.25, easeOutCubic),
    tween(1.15, (v) => {
      scoresTxt().text(formatThousands(easeOutCubic(v) * 300000));
    })
  );
  scoresTxt().text('300,000');
  // Subtle emphasis pulse once 300,000 lands
  yield* pulseNode(scoresTxt(), 1.07, 0.26);

  // =========================================================================
  // BEAT 5: STAGGERED FORMULA REVEAL (ZERO OVERLAP!) + SEAMLESS LOOP RETURN
  // =========================================================================
  yield* waitUntil(b5 ? b5.start : 21.8);

  // Strict exit -> 0.08s clear gap -> enter (eliminates Beat 4/5 text overlap!)
  yield* all(
    scoresTxt().opacity(0, 0.2, easeOutCubic),
    scoresSub().opacity(0, 0.2, easeOutCubic)
  );
  yield* waitFor(0.08);
  yield* all(
    swapTextPair(
      hookTitle(),
      'General Formula',
      hookSub(),
      'Outside adds +1 · Inside subtracts −1',
      0.12
    ),
    formulaTex().opacity(1, 0.26, easeOutCubic),
    formulaSub().opacity(1, 0.32, easeOutCubic)
  );

  // Seamless return to pixel-identical Frame 0 right on final words ("plus one, and")
  yield* waitUntil(wordTime(b5, /forget|and$/i, 0.78));
  orbitTrack().opacity(0);
  orbitTrack().end(0);
  orbitLabel().opacity(0);
  spinCounterTxt().opacity(0);
  labelBRef().opacity(1);
  circleB().opacity(1);
  strike3Ref().opacity(0);
  strike3Ref().end(0);
  choice3Ref().fill(B3_WHITE);
  missing4Ref().scale(0);
  missing4Ref().opacity(0);
  choiceARef().x(-320);
  choiceBWrap().x(-160);
  choiceCRef().x(0);
  choiceDRef().x(160);
  choiceERef().x(320);
  phiDeg(0);

  yield* all(
    formulaTex().opacity(0, 0.14, easeOutCubic),
    formulaSub().opacity(0, 0.14, easeOutCubic),
    swapTextPair(
      hookTitle(),
      '1982 SAT: NONE RIGHT',
      hookSub(),
      'How many full spins does A make?',
      0.1
    ),
    orbitGroup().opacity(1, 0.22, easeOutCubic)
  );
}
