import { Code, Layout, Txt, Video } from '@revideo/2d';
import {
  all,
  createRef,
  easeInOutCubic,
  easeOutCubic,
  lines,
  waitFor,
} from '@revideo/core';
import {
  MINIMAL_MUTED,
  MINIMAL_TEXT,
  createMinimalCodeBox,
  waitUntil,
  wordTime,
} from '../../shared/components';
import { THEME } from '../../shared/theme';
import type { EpisodeBeat, RenderData } from '../../shared/types';

export interface WideRunnerHooks {
  stageRef: ReturnType<typeof createRef<Layout>>;
  titleRef: ReturnType<typeof createRef<Txt>>;
  showChapterTitle: (text: string, holdSec?: number) => Generator<any, void, any>;
  clearStage: (fadeDur?: number) => Generator<any, void, any>;
}

/**
 * Reusable 1920x1080 Math + Code Hybrid Long-Form Template (rats159 x 3Blue1Brown).
 *
 * Enable in any episode's meta.json:
 *   "format": "wide",
 *   "scene": "mathCodeHybridWide"
 *
 * Supported beat layouts in script.json:
 *   - "title"   : Centered chapter title that glides smoothly to top-center
 *   - "bullets" : Word-synced minimal bullet points directly on #16161A (no boxes)
 *   - "code"    : Borderless matte gray (#2E2E30) code block with line highlights
 *   - "manim"   : Full-stage 1920x1080 Manim derivation/3D clip (<Video>)
 *   - "split"   : Side-by-side Manim clip (left) + minimal code block (right)
 */
export function* runMathCodeHybridWide(data: RenderData, hooks: WideRunnerHooks) {
  const { stageRef, showChapterTitle, clearStage } = hooks;
  const beats = data.beats || [];

  for (let i = 0; i < beats.length; i++) {
    const beat: EpisodeBeat = beats[i];
    yield* waitUntil(beat.start);

    const layout = beat.layout || (beat.manimClip && beat.code ? 'split' : beat.manimClip ? 'manim' : beat.code ? 'code' : beat.bullets?.length ? 'bullets' : 'title');

    if (beat.headline && layout !== 'manim') {
      yield* showChapterTitle(beat.headline, layout === 'title' ? Math.max(0.4, beat.duration - 1.1) : 0.35);
    }

    if (layout === 'manim' && beat.manimClip) {
      const vidRef = createRef<Video>();
      stageRef().add(
        <Video
          ref={vidRef}
          src={beat.manimClip}
          width={1920}
          height={1080}
          x={0}
          y={0}
          opacity={0}
          play={true}
        />
      );
      yield* vidRef().opacity(1, 0.28, easeOutCubic);
    } else if (layout === 'split' && beat.manimClip) {
      const vidRef = createRef<Video>();
      const codeRef = createRef<Code>();
      const boxRef = createRef<any>();

      stageRef().add(
        <Video
          ref={vidRef}
          src={beat.manimClip}
          width={860}
          height={484}
          radius={18}
          x={-455}
          y={40}
          opacity={0}
          play={true}
        />
      );
      stageRef().add(
        createMinimalCodeBox(beat.code || '', {
          lang: beat.filename?.endsWith('.tnc') ? 'tinoc' : 'cpp',
          width: 860,
          fontSize: 28,
          x: 455,
          y: 40,
          opacity: 0,
          codeRef,
          boxRef,
        })
      );

      yield* all(
        vidRef().opacity(1, 0.3, easeOutCubic),
        boxRef().opacity(1, 0.35, easeOutCubic)
      );

      if (beat.highlightLines && beat.highlightLines.length > 0) {
        const hiAt = wordTime(beat, beat.highlightWord || '', 0.45, beat.start);
        yield* waitUntil(hiAt);
        const startLine = Math.min(...beat.highlightLines);
        const endLine = Math.max(...beat.highlightLines);
        yield* codeRef().selection(lines(startLine, endLine), 0.35, easeInOutCubic);
      }
    } else if (layout === 'code' && beat.code) {
      const codeRef = createRef<Code>();
      const boxRef = createRef<any>();
      stageRef().add(
        createMinimalCodeBox(beat.code, {
          lang: beat.filename?.endsWith('.tnc') ? 'tinoc' : 'cpp',
          width: 1320,
          fontSize: 34,
          x: 0,
          y: 55,
          opacity: 0,
          codeRef,
          boxRef,
        })
      );
      yield* boxRef().opacity(1, 0.3, easeOutCubic);

      if (beat.highlightLines && beat.highlightLines.length > 0) {
        const hiAt = wordTime(beat, beat.highlightWord || '', 0.45, beat.start);
        yield* waitUntil(hiAt);
        const startLine = Math.min(...beat.highlightLines);
        const endLine = Math.max(...beat.highlightLines);
        yield* codeRef().selection(lines(startLine, endLine), 0.35, easeInOutCubic);
      }
    } else if (layout === 'bullets' && beat.bullets && beat.bullets.length > 0) {
      const listRef = createRef<Layout>();
      const bulletRefs = beat.bullets.map(() => createRef<Txt>());
      stageRef().add(
        <Layout
          ref={listRef}
          direction={'column'}
          gap={42}
          x={-680}
          y={45}
          offsetX={-1}
          alignItems={'start'}
          layout
        >
          {beat.bullets.map((line, idx) => (
            <Txt
              ref={bulletRefs[idx]}
              text={`•  ${line}`}
              fontFamily={THEME.fontSans}
              fontSize={44}
              fontWeight={500}
              fill={MINIMAL_TEXT}
              opacity={0}
            />
          ))}
        </Layout>
      );

      const span = Math.max(0.6, beat.speech_duration || beat.duration) * 0.72;
      const step = span / Math.max(1, beat.bullets.length);
      for (let bIdx = 0; bIdx < bulletRefs.length; bIdx++) {
        yield* waitUntil(beat.start + 0.35 + bIdx * step);
        yield* bulletRefs[bIdx]().opacity(1, 0.25, easeOutCubic);
      }
    }

    if (beat.caveat) {
      const cavRef = createRef<Txt>();
      stageRef().add(
        <Txt
          ref={cavRef}
          text={beat.caveat}
          x={890}
          y={495}
          offsetX={1}
          fontFamily={THEME.fontSans}
          fontSize={18}
          fill={MINIMAL_MUTED}
          opacity={0}
        />
      );
      yield* cavRef().opacity(0.85, 0.25, easeOutCubic);
    }

    const endAt = beat.start + beat.duration;
    yield* waitUntil(Math.max(beat.start + 0.4, endAt - 0.26));
    yield* clearStage(0.24);
  }

  yield* waitFor(0.1);
}
