export interface TimedWord {
  word: string;
  start: number;
  end: number;
}

export interface CaptionChunk {
  text: string;
  start: number;
  end: number;
  words: TimedWord[];
}

export interface EpisodeBeat {
  id: string;
  badge: string;
  headline: string;
  filename: string;
  code: string;
  highlightLines?: number[];
  terminal?: string;
  terminalTone?: 'ok' | 'error' | 'info';
  diagram?: string;
  narration: string;
  pause_after?: number;
  start: number;
  duration: number;
  speech_duration: number;
  words: TimedWord[];
}

export interface EpisodeMeta {
  slug: string;
  episodeBadge: string;
  title: string;
  format: 'short' | 'wide';
  voice: string;
  rate: string;
  pitch: string;
  youtubeTitle: string;
  youtubeDescription: string;
  tags: string[];
}

export interface RenderData {
  slug: string;
  meta: EpisodeMeta;
  audioSrc: string;
  totalDuration: number;
  beats: EpisodeBeat[];
  captions: CaptionChunk[];
}
