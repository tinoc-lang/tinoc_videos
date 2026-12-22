import { Gradient, Grid, Latex, Layout, Line, Rect, Spline, Txt } from '@revideo/2d';
import { createRef } from '@revideo/core';
import { THEME } from './theme';

export const B3_BG = '#141416';
export const B3_WHITE = '#F4F4F6';
export const B3_MUTED = '#9A9CA8';
export const B3_CYAN = '#58C4DD';
export const B3_CYAN_DARK = '#256B87';
export const B3_GOLD = '#F4D35E';
export const B3_GOLD_DARK = '#A8821D';
export const B3_RED = '#E06C75';
export const B3_GREEN = '#83C167';
export const B3_SPARK = '#D9F99D';

/**
 * Crisp MathJax SVG LaTeX node for Revideo (@revideo/2d).
 * <Latex> extends <Img>, so color MUST be inside TeX (\color{...}) and sizing via height/width.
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
    sizeProps.height = opts.height ?? 78;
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
 * Editorial STIX Two Text serif typography helper.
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
      lineHeight={opts.lineHeight ?? Math.round(fs * 1.24)}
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
  xTicks?: number[];
  yTicks?: number[];
  xLabel?: string;
  yLabel?: string;
  opacity?: number;
  planeRef?: ReturnType<typeof createRef<Layout>>;
}

/**
 * Clean 3Blue1Brown-style 2D Cartesian coordinate plane with crisp white axes
 * and legible STIX Two Text numeric tick labels.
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

  const xTicks = cfg.xTicks ?? [];
  const yTicks = cfg.yTicks ?? [];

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
          stroke={'#222228'}
          lineWidth={1}
        />
      )}
      <Line
        points={[
          [axLeftX, axY],
          [axRightX, axY],
        ]}
        stroke={'#E0E0E8'}
        lineWidth={2.5}
        endArrow
        arrowSize={13}
      />
      <Line
        points={[
          [axX, axBottomY],
          [axX, axTopY],
        ]}
        stroke={'#E0E0E8'}
        lineWidth={2.5}
        endArrow
        arrowSize={13}
      />
      {xTicks.map((tx) => {
        const [px] = toLocal(tx, originY);
        return (
          <Layout>
            <Line
              points={[
                [px, axY - 7],
                [px, axY + 7],
              ]}
              stroke={'#A6A8B4'}
              lineWidth={2}
            />
            <Txt
              text={String(tx)}
              x={px}
              y={axY + 28}
              fontFamily={THEME.fontSerif}
              fontSize={24}
              fill={B3_MUTED}
            />
          </Layout>
        );
      })}
      {yTicks.map((ty) => {
        const [, py] = toLocal(originX, ty);
        return (
          <Layout>
            <Line
              points={[
                [axX - 7, py],
                [axX + 7, py],
              ]}
              stroke={'#A6A8B4'}
              lineWidth={2}
            />
            <Txt
              text={String(ty)}
              x={axX - 30}
              y={py}
              fontFamily={THEME.fontSerif}
              fontSize={24}
              fill={B3_MUTED}
            />
          </Layout>
        );
      })}
      {cfg.xLabel && (
        <Txt
          text={cfg.xLabel}
          x={axRightX - 8}
          y={axY - 30}
          fontFamily={THEME.fontSerif}
          fontStyle={'italic'}
          fontSize={36}
          fill={B3_WHITE}
        />
      )}
      {cfg.yLabel && (
        <Txt
          text={cfg.yLabel}
          x={axX + 34}
          y={axTopY + 12}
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
      lineWidth={opts.lineWidth ?? 5.5}
      lineDash={opts.lineDash ?? []}
      lineCap={'round'}
      end={opts.end ?? 0}
      opacity={opts.opacity ?? 1}
    />
  );
}

export function createSparkBurst(opts: {
  x?: number;
  y?: number;
  radius?: number;
  color?: string;
  sparkRef?: ReturnType<typeof createRef<Layout>>;
} = {}) {
  const rInner = (opts.radius ?? 28) * 0.45;
  const rOuter = opts.radius ?? 28;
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
            lineWidth={3.2}
            lineCap={'round'}
          />
        );
      })}
    </Layout>
  );
}

/**
 * Clean metallic IEEE-754 32-bit block bar (safe-zone width <= 768 px, zero x=940 overhang,
 * full 23-bit mantissa displayed cleanly without ellipsis truncation).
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
  const w = opts.width ?? 768;
  const signW = 72;
  const expW = 248;
  const mantW = w - signW - expW - 16;
  const blockH = 98;

  const signGrad = new Gradient({
    type: 'linear',
    from: [0, -blockH / 2],
    to: [0, blockH / 2],
    stops: [
      { offset: 0, color: '#EAEAF0' },
      { offset: 1, color: '#A3A3B0' },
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
      <Layout direction={'row'} gap={8} width={w} layout>
        <Txt
          width={signW}
          text={'Sign'}
          textAlign={'center'}
          fontFamily={THEME.fontSerif}
          fontSize={28}
          fill={B3_WHITE}
        />
        <Txt
          width={expW}
          text={'8-bit Exponent'}
          textAlign={'center'}
          fontFamily={THEME.fontSerif}
          fontSize={28}
          fill={B3_CYAN}
        />
        <Txt
          width={mantW}
          text={'23-bit Mantissa'}
          textAlign={'center'}
          fontFamily={THEME.fontSerif}
          fontSize={28}
          fill={B3_GOLD}
        />
      </Layout>

      <Layout direction={'row'} gap={8} alignItems={'center'} layout>
        <Rect
          ref={opts.signRef}
          width={signW}
          height={blockH}
          radius={6}
          fill={signGrad}
          stroke={B3_WHITE}
          lineWidth={2.0}
          alignItems={'center'}
          justifyContent={'center'}
          clip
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
          radius={6}
          fill={expGrad}
          stroke={B3_WHITE}
          lineWidth={2.0}
          alignItems={'center'}
          justifyContent={'center'}
          clip
          layout
        >
          <Txt
            ref={opts.expTxtRef}
            text={'1000 0001'}
            fontFamily={THEME.fontMono}
            fontSize={30}
            fontWeight={700}
            fill={'#09141A'}
          />
        </Rect>
        <Rect
          ref={opts.mantRef}
          width={mantW}
          height={blockH}
          radius={6}
          fill={mantGrad}
          stroke={B3_WHITE}
          lineWidth={2.0}
          alignItems={'center'}
          justifyContent={'center'}
          clip
          layout
        >
          <Txt
            ref={opts.mantTxtRef}
            text={'0000 0000 0000 0000 0000 000'}
            fontFamily={THEME.fontMono}
            fontSize={20}
            fontWeight={700}
            fill={'#1A1405'}
          />
        </Rect>
      </Layout>
    </Layout>
  );
}
