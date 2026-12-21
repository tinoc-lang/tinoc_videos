import { Grid, Latex, Layout, Line, Rect, Spline, Txt } from '@revideo/2d';
import { createRef } from '@revideo/core';
import { THEME } from './theme';
import { MINIMAL_MUTED, MINIMAL_TEXT } from './components';

/**
 * Crisp MathJax SVG LaTeX node for Revideo (@revideo/2d).
 * Supports multi-part morphing via double braces: tex={'{{y}} {{=}} {{x^2}}'}
 */
export function createMathTex(
  tex: string,
  opts: {
    x?: number;
    y?: number;
    fontSize?: number;
    fill?: string;
    opacity?: number;
    texRef?: ReturnType<typeof createRef<Latex>>;
  } = {}
) {
  return (
    <Latex
      ref={opts.texRef}
      tex={tex}
      x={opts.x ?? 0}
      y={opts.y ?? 0}
      fontSize={opts.fontSize ?? 52}
      fill={opts.fill ?? MINIMAL_TEXT}
      opacity={opts.opacity ?? 1}
    />
  );
}

/**
 * Editorial STIX Two Text serif typography helper.
 * Sized ~12% larger than Inter by default to match optical x-height.
 */
export function createSerifText(
  text: string,
  opts: {
    x?: number;
    y?: number;
    fontSize?: number;
    fontWeight?: number;
    fontStyle?: 'normal' | 'italic';
    fill?: string;
    opacity?: number;
    lineHeight?: number;
    textAlign?: 'left' | 'center' | 'right';
    txtRef?: ReturnType<typeof createRef<Txt>>;
  } = {}
) {
  const fs = opts.fontSize ?? 52;
  return (
    <Txt
      ref={opts.txtRef}
      text={text}
      x={opts.x ?? 0}
      y={opts.y ?? 0}
      fontFamily={THEME.fontSerif}
      fontSize={fs}
      lineHeight={opts.lineHeight ?? Math.round(fs * 1.28)}
      fontWeight={opts.fontWeight ?? 400}
      fontStyle={opts.fontStyle ?? 'normal'}
      fill={opts.fill ?? MINIMAL_TEXT}
      opacity={opts.opacity ?? 1}
      textAlign={opts.textAlign ?? 'center'}
    />
  );
}

export interface MathPlaneConfig {
  x?: number;
  y?: number;
  width: number;
  height: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  showGrid?: boolean;
  xLabel?: string;
  yLabel?: string;
  opacity?: number;
  planeRef?: ReturnType<typeof createRef<Layout>>;
}

/**
 * Clean 2D Cartesian coordinate plane helper.
 * Returns { node, toLocal } where toLocal(mx, my) converts math coordinates
 * into Revideo local coordinates (automatically negating +Y upward).
 */
export function createMathPlane(cfg: MathPlaneConfig) {
  const { width, height, xMin, xMax, yMin, yMax } = cfg;

  const toLocal = (mx: number, my: number): [number, number] => {
    const u = (mx - xMin) / (xMax - xMin);
    const v = (my - yMin) / (yMax - yMin);
    return [-width / 2 + u * width, height / 2 - v * height];
  };

  const originX = Math.max(xMin, Math.min(xMax, 0));
  const originY = Math.max(yMin, Math.min(yMax, 0));
  const [axLeftX, axY] = toLocal(xMin, originY);
  const [axRightX] = toLocal(xMax, originY);
  const [axX, axBottomY] = toLocal(originX, yMin);
  const [, axTopY] = toLocal(originX, yMax);

  const node = (
    <Layout
      ref={cfg.planeRef}
      x={cfg.x ?? 0}
      y={cfg.y ?? 0}
      opacity={cfg.opacity ?? 1}
    >
      {cfg.showGrid && (
        <Grid
          width={width}
          height={height}
          spacing={80}
          stroke={THEME.mathGrid}
          lineWidth={1}
        />
      )}
      <Line
        points={[
          [axLeftX, axY],
          [axRightX, axY],
        ]}
        stroke={THEME.mathAxis}
        lineWidth={2.5}
        endArrow
        arrowSize={12}
      />
      <Line
        points={[
          [axX, axBottomY],
          [axX, axTopY],
        ]}
        stroke={THEME.mathAxis}
        lineWidth={2.5}
        endArrow
        arrowSize={12}
      />
      {cfg.xLabel && (
        <Txt
          text={cfg.xLabel}
          x={axRightX - 10}
          y={axY + 30}
          fontFamily={THEME.fontSerif}
          fontStyle={'italic'}
          fontSize={30}
          fill={MINIMAL_MUTED}
        />
      )}
      {cfg.yLabel && (
        <Txt
          text={cfg.yLabel}
          x={axX + 34}
          y={axTopY + 12}
          fontFamily={THEME.fontSerif}
          fontStyle={'italic'}
          fontSize={30}
          fill={MINIMAL_MUTED}
        />
      )}
    </Layout>
  );

  return { node, toLocal };
}

/**
 * Sample a mathematical function y = fn(x) into a smooth Revideo <Spline>.
 * Starts with end={0} by default for Manim-style curve write-on via splineRef().end(1, dur).
 */
export function sampleFunctionPoints(
  fn: (x: number) => number,
  xStart: number,
  xEnd: number,
  steps: number,
  toLocal: (mx: number, my: number) => [number, number]
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const x = xStart + ((xEnd - xStart) * i) / steps;
    pts.push(toLocal(x, fn(x)));
  }
  return pts;
}

export function createCurveSpline(
  points: [number, number][],
  opts: {
    stroke?: string;
    lineWidth?: number;
    lineDash?: number[];
    end?: number;
    opacity?: number;
    splineRef?: ReturnType<typeof createRef<Spline>>;
  } = {}
) {
  return (
    <Spline
      ref={opts.splineRef}
      points={points}
      smoothness={0.35}
      stroke={opts.stroke ?? THEME.mathBlue}
      lineWidth={opts.lineWidth ?? 4.5}
      lineDash={opts.lineDash ?? []}
      lineCap={'round'}
      end={opts.end ?? 0}
      opacity={opts.opacity ?? 1}
    />
  );
}

/**
 * Minimal IEEE-754 32-bit float bit-layout bar (Sign | Exponent | Mantissa)
 * styled strictly in muted minimal-dev-video tones with zero neon clutter.
 */
export function createIeee754Bar(opts: {
  x?: number;
  y?: number;
  width?: number;
  opacity?: number;
  barRef?: ReturnType<typeof createRef<Layout>>;
  expRef?: ReturnType<typeof createRef<Rect>>;
  expTxtRef?: ReturnType<typeof createRef<Txt>>;
  mantRef?: ReturnType<typeof createRef<Rect>>;
  mantTxtRef?: ReturnType<typeof createRef<Txt>>;
} = {}) {
  const w = opts.width ?? 880;
  const signW = Math.round(w * 0.09);
  const expW = Math.round(w * 0.30);
  const mantW = w - signW - expW - 12;

  return (
    <Layout
      ref={opts.barRef}
      x={opts.x ?? 0}
      y={opts.y ?? 0}
      opacity={opts.opacity ?? 0}
      direction={'column'}
      alignItems={'center'}
      gap={14}
      layout
    >
      <Layout direction={'row'} gap={6} alignItems={'center'} layout>
        <Rect
          width={signW}
          height={74}
          radius={10}
          fill={'#26262B'}
          stroke={'#4A4A52'}
          lineWidth={1.5}
          alignItems={'center'}
          justifyContent={'center'}
          layout
        >
          <Txt
            text={'0'}
            fontFamily={THEME.fontMono}
            fontSize={28}
            fontWeight={700}
            fill={MINIMAL_TEXT}
          />
        </Rect>
        <Rect
          ref={opts.expRef}
          width={expW}
          height={74}
          radius={10}
          fill={'#1F2A3A'}
          stroke={THEME.mathBlue}
          lineWidth={1.8}
          alignItems={'center'}
          justifyContent={'center'}
          layout
        >
          <Txt
            ref={opts.expTxtRef}
            text={'10000001'}
            fontFamily={THEME.fontMono}
            fontSize={26}
            fontWeight={700}
            fill={THEME.mathBlue}
          />
        </Rect>
        <Rect
          ref={opts.mantRef}
          width={mantW}
          height={74}
          radius={10}
          fill={'#2C2320'}
          stroke={THEME.mathWarm}
          lineWidth={1.8}
          alignItems={'center'}
          justifyContent={'center'}
          layout
        >
          <Txt
            ref={opts.mantTxtRef}
            text={'00000000000000000000000'}
            fontFamily={THEME.fontMono}
            fontSize={22}
            fontWeight={600}
            fill={THEME.mathWarm}
          />
        </Rect>
      </Layout>

      <Layout direction={'row'} gap={6} width={w} layout>
        <Txt
          width={signW}
          text={'1 sign'}
          textAlign={'center'}
          fontFamily={THEME.fontSans}
          fontSize={20}
          fill={MINIMAL_MUTED}
        />
        <Txt
          width={expW}
          text={'8-bit exponent (E)'}
          textAlign={'center'}
          fontFamily={THEME.fontSans}
          fontSize={20}
          fill={THEME.mathBlue}
        />
        <Txt
          width={mantW}
          text={'23-bit mantissa (M)'}
          textAlign={'center'}
          fontFamily={THEME.fontSans}
          fontSize={20}
          fill={THEME.mathWarm}
        />
      </Layout>
    </Layout>
  );
}
