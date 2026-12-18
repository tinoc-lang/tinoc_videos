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
import { STAGE_BG } from '../shared/components';
import type { RenderData } from '../shared/types';
import { runCpp01WhyCppFailed } from './episodes/cpp01WhyCppFailed';
import { runLong01 } from './episodes/long01';
import { runGenericWide } from './episodes/genericWide';

/**
 * Modular 1920x1080 wide-screen scene router.
 * Dispatches each episode to its dedicated scene module so editing one episode
 * never breaks or invalidates the cache of other episodes.
 */
export default makeScene2D('longRunner', function* (view) {
  const rawJson = useScene().variables.get('renderDataJson', '')();
  if (!rawJson) {
    throw new Error('longRunner requires renderDataJson variable');
  }
  const data = JSON.parse(rawJson) as RenderData;

  view.fill(STAGE_BG);

  if (data.audioSrc) {
    view.add(<Audio src={data.audioSrc} play={true} />);
  }

  // Ultra-subtle 3px timeline progress line at very top (rats159-style minimal)
  const progressRef = createRef<Rect>();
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

  // Reusable floating section title (appears center -> glides to top)
  const titleRef = createRef<Txt>();
  view.add(
    <Txt
      ref={titleRef}
      text={''}
      x={0}
      y={0}
      opacity={0}
      fontFamily={THEME.fontSans}
      fontSize={72}
      fontWeight={800}
      fill={THEME.text}
    />
  );

  // Active stage container cleared cleanly between chapters
  const stageRef = createRef<Layout>();
  view.add(<Layout ref={stageRef} x={0} y={0} />);

  function* showChapterTitle(text: string, holdSec = 0.55) {
    titleRef().text(text);
    titleRef().y(0);
    titleRef().scale(0.92);
    titleRef().fontSize(72);
    titleRef().opacity(0);
    yield* all(
      titleRef().opacity(1, 0.32, easeOutCubic),
      titleRef().scale(1, 0.36, easeOutCubic)
    );
    yield* waitFor(holdSec);
    yield* all(
      titleRef().y(-445, 0.5, easeInOutCubic),
      titleRef().fontSize(42, 0.5, easeInOutCubic)
    );
  }

  function* clearStage(fadeDur = 0.28) {
    yield* all(
      stageRef().opacity(0, fadeDur, easeInCubic),
      titleRef().opacity(0, fadeDur, easeInCubic)
    );
    stageRef().removeChildren();
    stageRef().opacity(1);
  }

  const hooks = { stageRef, showChapterTitle, clearStage };

  function* runSelectedEpisode() {
    const key = data.meta?.scene || data.slug;
    if (key === 'cpp01WhyCppFailed' || key === 'cpp01-why-cpp-failed-better-c') {
      yield* runCpp01WhyCppFailed(data, hooks);
    } else if (key === 'long01' || key === 'long01-ch02-bytes-memory-types') {
      yield* runLong01(data, hooks);
    } else {
      yield* runGenericWide(data, hooks);
    }
  }

  yield;

  yield* all(
    progressRef().width(1920, data.totalDuration, linear),
    runSelectedEpisode()
  );
});
