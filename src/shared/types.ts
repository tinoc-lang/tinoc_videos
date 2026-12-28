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
  /** Optional declarative layout for mathCodeHybridWide */
  layout?: 'title' | 'bullets' | 'code' | 'manim' | 'split';
  bullets?: string[];
  caveat?: string;
  manimClip?: string;
  highlightWord?: string;
  sfxCues?: Array<{
    file: string;
    atWord?: string;
    atBeatStart?: boolean;
    delayMs?: number;
    offsetMs?: number;
    fallbackFrac?: number;
    gainDb?: number;
  }>;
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
  /** TTS/audio engine: 'kokoro' (Kokoro-82M CPU), 'audio' (custom .wav/.m4a), or 'edge' (legacy edge-tts) */
  engine?: 'fish' | 'qwen3' | 'pocket' | 'kokoro' | 'audio' | 'edge';
  vocab?: 'core' | 'tinoc';
  kaggleCacheDataset?: string;
  qwenUseFaster?: boolean;
  qwenDtype?: string;
  manimClips?: Array<{ entry: string; scene: string; out: string }>;
  qwenModel?: string;
  qwenLanguage?: string;
  qwenSpeed?: number;
  qwenMaxRetries?: number;
  qwenBackend?: string;
  /** Scene module override (defaults to slug) */
  scene?: string;
  /** Kokoro voice (e.g. 'am_michael', 'am_fenrir', 'bm_george') or edge-tts voice */
  voice: string;
  /** Kokoro language code ('a' = US English, 'b' = UK English) */
  langCode?: string;
  /** Kokoro speaking speed multiplier (recommended 1.04 - 1.10) */
  speed?: number;
  /** Legacy edge-tts rate/pitch */
  rate?: string;
  pitch?: string;
  /** Optional relative path to custom voice audio (or auto-detects episodes/<slug>/voice.wav) */
  audioFile?: string;
  /** Optional relative path to background ambient track (mixed at bgMusicDb, default -34 dB) */
  bgMusic?: string;
  bgMusicDb?: number;
  fps?: number;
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
