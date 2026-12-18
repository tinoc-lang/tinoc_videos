import { Rect, Txt } from '@revideo/2d';
import {
  all,
  createRef,
  easeOutCubic,
} from '@revideo/core';
import { THEME } from '../../shared/theme';
import {
  CARD_BG,
  CARD_BORDER,
  createCodeCard,
  createTermCard,
  waitUntil,
} from '../../shared/components';
import type { EpisodeBeat, RenderData } from '../../shared/types';
import type { SceneHooks } from './cpp01WhyCppFailed';

/**
 * Clean fallback renderer for any wide (1920x1080) episode that does not
 * specify a dedicated custom scene module.
 */
export function* runGenericWide(data: RenderData, hooks: SceneHooks) {
  const { stageRef, showChapterTitle, clearStage } = hooks;
  const beats: EpisodeBeat[] = data.beats;

  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    yield* waitUntil(b.start);
    if (i > 0) {
      yield* clearStage(0.24);
    }

    const heading = b.headline || `Part ${i + 1}`;
    yield* showChapterTitle(heading, 0.35);

    const isCpp = /\.(c|cc|cpp|cxx|h|hpp|s|asm)$/i.test(b.filename || '');
    const lang = isCpp ? 'cpp' : 'tinoc';
    const hasCode = Boolean(b.code && b.code.trim());
    const hasTerm = Boolean(b.terminal && b.terminal.trim());

    if (hasCode && hasTerm) {
      const codeRef = createRef<Rect>();
      const termRef = createRef<Rect>();
      stageRef().add(
        createCodeCard(b.filename || 'main.cpp', b.code, {
          lang,
          width: 820,
          fontSize: 22,
          x: -440,
          y: 20,
          cardRef: codeRef,
        })
      );
      stageRef().add(
        createTermCard('OUTPUT', b.terminal || '', b.terminalTone || 'ok', {
          width: 760,
          fontSize: 19,
          x: 440,
          y: 20,
          cardRef: termRef,
        })
      );
      yield* all(
        codeRef().opacity(1, 0.35, easeOutCubic),
        termRef().opacity(1, 0.42, easeOutCubic)
      );
    } else if (hasCode) {
      const codeRef = createRef<Rect>();
      stageRef().add(
        createCodeCard(b.filename || 'main.cpp', b.code, {
          lang,
          width: 1120,
          fontSize: 28,
          x: 0,
          y: 30,
          cardRef: codeRef,
        })
      );
      yield* codeRef().opacity(1, 0.35, easeOutCubic);
    } else {
      const cardRef = createRef<Rect>();
      stageRef().add(
        <Rect
          ref={cardRef}
          x={0}
          y={20}
          width={1260}
          opacity={0}
          padding={[36, 44]}
          radius={20}
          fill={CARD_BG}
          stroke={CARD_BORDER}
          lineWidth={2}
          direction={'column'}
          gap={16}
          layout
        >
          <Txt
            text={b.narration}
            textWrap
            fontFamily={THEME.fontSans}
            fontSize={34}
            lineHeight={50}
            fontWeight={600}
            fill={THEME.text}
          />
        </Rect>
      );
      yield* cardRef().opacity(1, 0.35, easeOutCubic);
    }
  }

  yield* waitUntil(data.totalDuration);
}
