import { Audio, Layout, Rect, Txt, makeScene2D } from '@revideo/2d';
import {
  all,
  createRef,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  linear,
  useScene,
  waitFor,
} from '@revideo/core';
import { THEME } from '../shared/theme';
import { MINIMAL_BG, MINIMAL_TEXT } from '../shared/components';
import type { RenderData } from '../shared/types';
import { runCpp01WhyCppFailed } from './episodes/cpp01WhyCppFailed';
import { runLong01 } from './episodes/long01';
import { runGenericWide } from './episodes/genericWide';
import { runMathCodeHybridWide } from './episodes/mathCodeHybridWide';

/**
 * Modular 1920x1080 wide-screen scene router.
 */
export default makeScene2D('longRunner', function* (view) {
  const rawJson = useScene().variables.get('renderDataJson', '')();
  if (!rawJson) {
    throw new Error('longRunner requires renderDataJson variable');
  }
  const data = JSON.parse(rawJson) as RenderData;
  const key = data.meta?.scene || data.slug;
  const isLegacyLong01 = key === 'long01' || key === 'long01-ch02-bytes-memory-types';

  view.fill(MINIMAL_BG);

  if (data.audioSrc) {
    view.add(<Audio src={data.audioSrc} play={true} />);
  }

  // Only show top progress bar on legacy long01 (minimal scenes stay 100% clean)
  const progressRef = createRef<Rect>();
  if (isLegacyLong01) {
    view.add(
      <Rect
        ref={progressRef}
        width={0}
        height={3}
        x={-960}
        y={-538.5}
        offsetX={-1}
        fill={THEME.amber}
      />
    );
  }

  // Clean rats159-style floating white section title (starts center -> glides to top)
  const titleRef = createRef<Txt>();
  view.add(
    <Txt
      ref={titleRef}
      text={''}
      x={0}
      y={0}
      opacity={0}
      fontFamily={THEME.fontSans}
      fontSize={80}
      fontWeight={700}
      fill={MINIMAL_TEXT}
    />
  );

  const stageRef = createRef<Layout>();
  view.add(<Layout ref={stageRef} x={0} y={0} />);

  function* showChapterTitle(text: string, holdSec = 0.4) {
    titleRef().text(text);
    titleRef().y(0);
    titleRef().scale(0.96);
    titleRef().fontSize(80);
    titleRef().opacity(0);
    yield* all(
      titleRef().opacity(1, 0.28, easeOutCubic),
      titleRef().scale(1, 0.32, easeOutCubic)
    );
    yield* waitFor(holdSec);
    yield* all(
      titleRef().y(-430, 0.45, easeInOutCubic),
      titleRef().fontSize(58, 0.45, easeInOutCubic)
    );
  }

  function* clearStage(fadeDur = 0.24) {
    yield* all(
      stageRef().opacity(0, fadeDur, easeInCubic),
      titleRef().opacity(0, fadeDur, easeInCubic)
    );
    stageRef().removeChildren();
    stageRef().opacity(1);
  }

  const hooks = { stageRef, titleRef, showChapterTitle, clearStage };

  function* runSelectedEpisode() {
    if (key === 'cpp01WhyCppFailed' || key === 'cpp01-why-cpp-failed-better-c') {
      yield* runCpp01WhyCppFailed(data, hooks);
    } else if (key === 'mathCodeHybridWide') {
      yield* runMathCodeHybridWide(data, hooks);
    } else if (isLegacyLong01) {
      yield* runLong01(data, hooks);
    } else {
      yield* runGenericWide(data, hooks);
    }
  }

  yield;

  if (isLegacyLong01) {
    yield* all(
      progressRef().width(1920, data.totalDuration, linear),
      runSelectedEpisode()
    );
  } else {
    yield* runSelectedEpisode();
  }
});
