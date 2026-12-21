import { Gradient, Grid, Latex, Layout, Line, Rect, Spline, Txt } from '@revideo/2d';
import { createRef } from '@revideo/core';
import { THEME } from './theme';

export const B3_WHITE = '#F4F4F6';
export const B3_MUTED = '#9496A1';
export const B3_CYAN = '#58C4DD';
export const B3_CYAN_DARK = '#256B87';
export const B3_GOLD = '#F4D35E';
export const B3_GOLD_DARK = '#A8821D';
export const B3_RED = '#E06C75';
export const B3_GREEN = '#83C167';
export const B3_SPARK = '#D9F99D';

/**
 * Crisp MathJax SVG LaTeX node for Revideo (@revideo/2d).
 *
 * IMPORTANT: In @revideo/2d, <Latex> extends <Img>, NOT <Txt>.
 * - Never pass `fill` (that paints the bounding box solid!). Color MUST be inside TeX via `\color{...}`.
 * - Never pass `fontSize` (ignored by Img). Scale via `height` or `width`.
 */
export function createMathTex(
  tex: string,
  opts: {
    x?: number;
    y?: number;
    height?: number;
    width?: number;
    color?: string;
    opacity?: number;
    texRef?: ReturnType<typeof createRef<Latex>>;
  } = {}
) {
  const color = opts.color ?? B3_WHITE;
  const wrappedTex = tex.includes('\\color') ? tex : `{\\color{${color}} ${tex}}`;
  const sizeProps: { height?: number; width?: number } = {};
  if (opts.width !== undefined) {
    sizeProps.width = opts.width;
  } else {
    sizeProps.height = opts.height ?? 74;
  }

  return (
    <Latex
      ref={opts.texRef}
      tex={wrappedTex}
      x={opts.x ?? 0}
      y={opts.y ?? 0}
      opacity={opts.opacity ?? 1}
      {...sizeProps}
    />
  );
}

/**
 * Editorial STIX Two Text serif typography helper (3Blue1Brown / Computer Modern feel).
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
    width?: number;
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
      width={opts.width}
      fontFamily={THEME.fontSerif}
      fontSize={fs}
      lineHeight={opts.lineHeight ?? Math.round(fs * 1.25)}
      fontWeight={opts.fontWeight ?? 400}
      fontStyle={opts.fontStyle ?? 'normal'}
      fill={opts.fill ?? B3_WHITE}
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
  showTicks?: boolean;
  xLabel?: string;
  yLabel?: string;
  opacity?: number;
  planeRef?: ReturnType<typeof createRef<Layout>>;
}

/**
 * Clean 3Blue1Brown-style 2D Cartesian coordinate plane on pure black.
 * Crisp 2.5px white axes, optional subtle tick marks, italic STIX Two Text labels.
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

  const xTicks: number[] = [];
  const yTicks: number[] = [];
  if (cfg.showTicks) {
    for (let tx = Math.ceil(xMin); tx <= Math.floor(xMax); tx++) {
      if (tx !== 0) xTicks.push(tx);
    }
    for (let ty = Math.ceil(yMin); ty <= Math.floor(yMax); ty++) {
      if (ty !== 0) yTicks.push(ty);
    }
  }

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
          stroke={'#18181D'}
          lineWidth={1}
        />
      )}
      {/* X-axis */}
      <Line
        points={[
          [axLeftX, axY],
          [axRightX, axY],
        ]}
        stroke={'#D8D8E0'}
        lineWidth={2.5}
        endArrow
        arrowSize={13}
      />
      {/* Y-axis */}
      <Line
        points={[
          [axX, axBottomY],
          [axX, axTopY],
        ]}
        stroke={'#D8D8E0'}
        lineWidth={2.5}
        endArrow
        arrowSize={13}
      />
      {/* Clean hairline ticks */}
      {xTicks.map((tx) => {
        const [px] = toLocal(tx, originY);
        return (
          <Line
            points={[
              [px, axY - 7],
              [px, axY + 7],
            ]}
            stroke={'#9496A1'}
            lineWidth={2}
          />
        );
      })}
      {yTicks.map((ty) => {
        const [, py] = toLocal(originX, ty);
        return (
          <Line
            points={[
              [axX - 7, py],
              [axX + 7, py],
            ]}
            stroke={'#9496A1'}
            lineWidth={2}
          />
        );
      })}
      {cfg.xLabel && (
        <Txt
          text={cfg.xLabel}
          x={axRightX - 10}
          y={axY + 38}
          fontFamily={THEME.fontSerif}
          fontStyle={'italic'}
          fontSize={36}
          fill={B3_WHITE}
        />
      )}
      {cfg.yLabel && (
        <Txt
          text={cfg.yLabel}
          x={axX + 38}
          y={axTopY + 14}
          fontFamily={THEME.fontSerif}
          fontStyle={'italic'}
          fontSize={36}
          fill={B3_WHITE}
        />
      )}
    </Layout>
  );

  return { node, toLocal };
}

/**
 * Sample y = fn(x) into local coordinates for smooth Revideo <Spline> write-on.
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
      stroke={opts.stroke ?? B3_CYAN}
      lineWidth={opts.lineWidth ?? 5}
      lineDash={opts.lineDash ?? []}
      lineCap={'round'}
      end={opts.end ?? 0}
      opacity={opts.opacity ?? 1}
    />
  );
}

/**
 * Crisp 3Blue1Brown-style radial impact spark burst (like collision sparks).
 */
export function createSparkBurst(opts: {
  x?: number;
  y?: number;
  radius?: number;
  color?: string;
  sparkRef?: ReturnType<typeof createRef<Layout>>;
} = {}) {
  const rInner = (opts.radius ?? 26) * 0.42;
  const rOuter = opts.radius ?? 26;
  const color = opts.color ?? B3_SPARK;
  const angles = [0, 45, 90, 135, 180, 225, 270, 315];

  return (
    <Layout
      ref={opts.sparkRef}
      x={opts.x ?? 0}
      y={opts.y ?? 0}
      opacity={0}
      scale={0.4}
    >
      {angles.map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <Line
            points={[
              [Math.cos(rad) * rInner, Math.sin(rad) * rInner],
              [Math.cos(rad) * rOuter, Math.sin(rad) * rOuter],
            ]}
            stroke={color}
            lineWidth={3}
            lineCap={'round'}
          />
        );
      })}
    </Layout>
  );
}

/**
 * 3Blue1Brown-aesthetic IEEE-754 32-bit float block bar:
 * Metallic silver/cyan/gold gradient blocks with crisp 2px white borders
 * and large legible STIX Two Text serif labels.
 */
export function createIeee754Bar(opts: {
  x?: number;
  y?: number;
  width?: number;
  opacity?: number;
  barRef?: ReturnType<typeof createRef<Layout>>;
  signRef?: ReturnType<typeof createRef<Rect>>;
  expRef?: ReturnType<typeof createRef<Rect>>;
  expTxtRef?: ReturnType<typeof createRef<Txt>>;
  mantRef?: ReturnType<typeof createRef<Rect>>;
  mantTxtRef?: ReturnType<typeof createRef<Txt>>;
} = {}) {
  const w = opts.width ?? 920;
  const signW = 90;
  const expW = 290;
  const mantW = w - signW - expW - 16;
  const blockH = 96;

  const signGrad = new Gradient({
    type: 'linear',
    from: [0, -blockH / 2],
    to: [0, blockH / 2],
    stops: [
      { offset: 0, color: '#EAEAF0' },
      { offset: 1, color: '#9C9CA8' },
    ],
  });

  const expGrad = new Gradient({
    type: 'linear',
    from: [0, -blockH / 2],
    to: [0, blockH / 2],
    stops: [
      { offset: 0, color: '#6AD1E8' },
      { offset: 1, color: '#246A87' },
    ],
  });

  const mantGrad = new Gradient({
    type: 'linear',
    from: [0, -blockH / 2],
    to: [0, blockH / 2],
    stops: [
      { offset: 0, color: '#F5DA7A' },
      { offset: 1, color: '#9E791E' },
    ],
  });

  return (
    <Layout
      ref={opts.barRef}
      x={opts.x ?? 0}
      y={opts.y ?? 0}
      opacity={opts.opacity ?? 0}
      direction={'column'}
      alignItems={'center'}
      gap={18}
      layout
    >
      {/* Top bit-count labels in crisp STIX Two Text serif */}
      <Layout direction={'row'} gap={8} width={w} layout>
        <Txt
          width={signW}
          text={'1 bit'}
          textAlign={'center'}
          fontFamily={THEME.fontSerif}
          fontSize={28}
          fill={B3_MUTED}
        />
        <Txt
          width={expW}
          text={'8-bit Exponent (E)'}
          textAlign={'center'}
          fontFamily={THEME.fontSerif}
          fontSize={28}
          fill={B3_CYAN}
        />
        <Txt
          width={mantW}
          text={'23-bit Mantissa (M)'}
          textAlign={'center'}
          fontFamily={THEME.fontSerif}
          fontSize={28}
          fill={B3_GOLD}
        />
      </Layout>

      {/* Luminous metallic blocks with crisp 2px white borders */}
      <Layout direction={'row'} gap={8} alignItems={'center'} layout>
        <Rect
          ref={opts.signRef}
          width={signW}
          height={blockH}
          radius={4}
          fill={signGrad}
          stroke={B3_WHITE}
          lineWidth={2.2}
          alignItems={'center'}
          justifyContent={'center'}
          layout
        >
          <Txt
            text={'0'}
            fontFamily={THEME.fontMono}
            fontSize={36}
            fontWeight={700}
            fill={'#111114'}
          />
        </Rect>
        <Rect
          ref={opts.expRef}
          width={expW}
          height={blockH}
          radius={4}
          fill={expGrad}
          stroke={B3_WHITE}
          lineWidth={2.2}
          alignItems={'center'}
          justifyContent={'center'}
          layout
        >
          <Txt
            ref={opts.expTxtRef}
            text={'10000001'}
            fontFamily={THEME.fontMono}
            fontSize={32}
            fontWeight={700}
            fill={'#09141A'}
          />
        </Rect>
        <Rect
          ref={opts.mantRef}
          width={mantW}
          height={blockH}
          radius={4}
          fill={mantGrad}
          stroke={B3_WHITE}
          lineWidth={2.2}
          alignItems={'center'}
          justifyContent={'center'}
          layout
        >
          <Txt
            ref={opts.mantTxtRef}
            text={'00000000000000000000000'}
            fontFamily={THEME.fontMono}
            fontSize={25}
            fontWeight={700}
            fill={'#1A1405'}
          />
        </Rect>
      </Layout>
    </Layout>
  );
}
