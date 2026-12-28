#!/usr/bin/env node
/**
 * Smart incremental Revideo renderer with per-episode hash isolation.
 * - Renders ONLY new/changed episodes by default (SHA-256 cached per episode).
 * - Automatically selects ./src/projectWide.ts (1920x1080) when meta.format === 'wide',
 *   and ./src/project.ts (1080x1920) for vertical Shorts.
 * - Single-pass FFmpeg studio mastering:
 *     1. Voiceover cleanup (afftdn + gentle agate + loudnorm -15 LUFS)
 *     2. Deterministic SFX mixing (adelay + amix=normalize=0 + 4x oversampled alimiter)
 *     3. Full BT.709 color tagging (container + libx264 VUI NAL units)
 * - Supports: --only <slug>, --force, --workers <N>
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.env.DISABLE_TELEMETRY = process.env.DISABLE_TELEMETRY || 'true';
import { renderVideo } from '@revideo/renderer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const EPISODES_DIR = path.join(ROOT, 'episodes');
const SRC_DIR = path.join(ROOT, 'src');
const OUTPUT_DIR = path.join(ROOT, 'output');
const SFX_DIR = path.join(ROOT, 'public', 'sfx');
const CACHE_FILE = path.join(ROOT, '.cache', 'render_hashes.json');

const SCENE_MODULE_BY_SLUG = {
  'long01-ch02-bytes-memory-types': 'src/scenes/episodes/long01.tsx',
  'cpp01-why-cpp-failed-better-c': 'src/scenes/episodes/cpp01WhyCppFailed.tsx',
  'cpp01-short-better-c': 'src/scenes/episodes/cpp01ShortBetterC.tsx',
  'math01-short-fast-inv-sqrt': 'src/scenes/episodes/math01FastInvSqrt.tsx',
  'math02-short-coin-paradox': 'src/scenes/episodes/math02CoinParadox.tsx',
};

function findWordTimeMs(beat, regex, fallbackRatio) {
  if (!beat) return 0;
  if (Array.isArray(beat.words) && beat.words.length > 0) {
    const match = beat.words.find((w) => regex.test(w.word || ''));
    if (match && Number.isFinite(match.start)) {
      return Math.max(0, Math.round(match.start * 1000));
    }
  }
  return Math.max(0, Math.round((beat.start + beat.duration * fallbackRatio) * 1000));
}

/**
 * Deterministic word-synced SFX cue sheet for math01-short-fast-inv-sqrt.
 * All levels are relative to -3.0 dBFS peak-normalized WAVs in public/sfx/.
 * Returns [{ file, delayMs, gainDb }].
 */
function buildDeclarativeSfxEvents(renderData) {
  const beats = renderData.beats || [];
  const rawCues = [];

  // 1. Top-level meta.sfxCues
  if (Array.isArray(renderData.meta?.sfxCues)) {
    for (const cue of renderData.meta.sfxCues) {
      rawCues.push({ cue, beat: typeof cue.beatIndex === 'number' ? beats[cue.beatIndex] : null });
    }
  }
  // 2. Per-beat beat.sfxCues (from script.json)
  for (const beat of beats) {
    if (Array.isArray(beat.sfxCues)) {
      for (const cue of beat.sfxCues) {
        rawCues.push({ cue, beat });
      }
    }
  }
  if (rawCues.length === 0) return null;

  const events = [];
  for (const { cue, beat } of rawCues) {
    if (!cue || !cue.file) continue;
    const file = cue.file.endsWith('.wav') ? cue.file : `${cue.file}.wav`;
    let delayMs = 0;
    if (typeof cue.delayMs === 'number') {
      delayMs = Math.round(cue.delayMs);
    } else if (beat && cue.atWord) {
      const rx = new RegExp(cue.atWord, 'i');
      delayMs = findWordTimeMs(beat, rx, typeof cue.fallbackFrac === 'number' ? cue.fallbackFrac : 0.5);
    } else if (beat && cue.atBeatStart) {
      delayMs = Math.round((beat.start || 0) * 1000);
    } else if (beat) {
      delayMs = Math.round(((beat.start || 0) + (beat.duration || 0) * (typeof cue.fallbackFrac === 'number' ? cue.fallbackFrac : 0.5)) * 1000);
    }
    if (typeof cue.offsetMs === 'number') {
      delayMs = Math.max(0, delayMs + Math.round(cue.offsetMs));
    }
    events.push({
      file,
      delayMs,
      gainDb: typeof cue.gainDb === 'number' ? cue.gainDb : -15,
    });
  }

  const maxMs = Math.max(0, Math.round((renderData.totalDuration || 600) * 1000) - 50);
  return events
    .filter((ev) => ev.delayMs >= 0 && ev.delayMs <= maxMs && fs.existsSync(path.join(SFX_DIR, ev.file)))
    .sort((a, b) => a.delayMs - b.delayMs);
}

function buildSfxEvents(slug, renderData) {
  const declarative = buildDeclarativeSfxEvents(renderData);
  if (declarative !== null) return declarative;

  if (slug === 'math02-short-coin-paradox') {
    const beats = renderData.beats || [];
    const [b0, b1, b2, b3, b4, b5] = beats;
    if (!b0 || !b1 || !b2 || !b3 || !b4 || !b5) return [];
    const events = [
      { file: 'sub_hit.wav', delayMs: 20, gainDb: -12 },
      { file: 'click.wav', delayMs: findWordTimeMs(b0, /wrong|circle/i, 0.72), gainDb: -15 },
      { file: 'whoosh.wav', delayMs: findWordTimeMs(b1, /unroll|flat/i, 0.38), gainDb: -16 },
      { file: 'snap.wav', delayMs: findWordTimeMs(b1, /picked|everyone/i, 0.80), gainDb: -14 },
      { file: 'whoosh.wav', delayMs: Math.round(b2.start * 1000), gainDb: -16 },
      { file: 'chime.wav', delayMs: findWordTimeMs(b2, /four|radius/i, 0.68), gainDb: -15 },
      { file: 'click.wav', delayMs: Math.round(b3.start * 1000) + 720, gainDb: -15 },
      { file: 'click.wav', delayMs: Math.round(b3.start * 1000) + 1440, gainDb: -15 },
      { file: 'click.wav', delayMs: Math.round(b3.start * 1000) + 2160, gainDb: -15 },
      { file: 'snap.wav', delayMs: Math.round(b3.start * 1000) + 2880, gainDb: -13 },
      { file: 'riser.wav', delayMs: Math.max(0, findWordTimeMs(b4, /option|thousand/i, 0.45) - 560), gainDb: -17 },
      { file: 'chime.wav', delayMs: findWordTimeMs(b4, /option|thousand/i, 0.45), gainDb: -15 },
      { file: 'sub_hit.wav', delayMs: findWordTimeMs(b4, /hundred|recalculat/i, 0.65), gainDb: -14 },
      { file: 'click.wav', delayMs: Math.round(b5.start * 1000) + 120, gainDb: -16 },
    ];
    const maxMs = Math.max(0, Math.round((renderData.totalDuration || 35) * 1000) - 50);
    return events
      .filter((ev) => ev.delayMs >= 0 && ev.delayMs <= maxMs && fs.existsSync(path.join(SFX_DIR, ev.file)))
      .sort((a, b) => a.delayMs - b.delayMs);
  }
  if (slug !== 'math01-short-fast-inv-sqrt') return [];
  const beats = renderData.beats || [];
  const [b0, b1, b2, b3, b4, b5] = beats;
  if (!b0 || !b1 || !b2 || !b3 || !b4 || !b5) return [];

  const events = [
    // Beat 0: Hook — punchier sub-bass impact + crisp key click on "1999" / "fastest"
    { file: 'sub_hit.wav', delayMs: 20, gainDb: -12 },
    { file: 'click.wav', delayMs: findWordTimeMs(b0, /code|power|1999|nineteen/i, 0.38), gainDb: -15 },
    { file: 'snap.wav', delayMs: findWordTimeMs(b0, /fast|game/i, 0.72), gainDb: -16 },

    // Beat 1: 3D lighting bottleneck — silky whoosh + vector snap + red 70-cycle alert
    { file: 'whoosh.wav', delayMs: Math.round(b1.start * 1000), gainDb: -16 },
    { file: 'click.wav', delayMs: findWordTimeMs(b1, /million|second/i, 0.42), gainDb: -16 },
    { file: 'snap.wav', delayMs: findWordTimeMs(b1, /seventy|70|slow/i, 0.76), gainDb: -14 },

    // Beat 2: IEEE-754 bits — transition whoosh + bit scanner clicks + log reveal snap
    { file: 'whoosh.wav', delayMs: Math.round(b2.start * 1000), gainDb: -16 },
    { file: 'click.wav', delayMs: findWordTimeMs(b2, /thirty|32|float/i, 0.42), gainDb: -16 },
    { file: 'click.wav', delayMs: findWordTimeMs(b2, /log|base/i, 0.72), gainDb: -15 },

    // Beat 3: Bit shift + magic constant — shift clicks + carry snap + hex lock-in sub_hit
    { file: 'whoosh.wav', delayMs: Math.round(b3.start * 1000), gainDb: -16 },
    { file: 'click.wav', delayMs: findWordTimeMs(b3, /shift|right|halv/i, 0.38), gainDb: -15 },
    { file: 'snap.wav', delayMs: findWordTimeMs(b3, /subtract|magic|hex|const/i, 0.74), gainDb: -14 },

    // Beat 4: Newton snap — gentle riser into harmonic chime on 99.8% lock-in
    { file: 'whoosh.wav', delayMs: Math.round(b4.start * 1000), gainDb: -16 },
    { file: 'riser.wav', delayMs: Math.max(0, findWordTimeMs(b4, /snap|ninety-nine|99/i, 0.56) - 560), gainDb: -17 },
    { file: 'chime.wav', delayMs: findWordTimeMs(b4, /snap|ninety-nine|99/i, 0.56), gainDb: -15 },
    { file: 'snap.wav', delayMs: findWordTimeMs(b4, /four|4|cycl/i, 0.86), gainDb: -15 },

    // Beat 5: Fast payoff & seamless loop glide back to Frame 0
    { file: 'sub_hit.wav', delayMs: Math.round(b5.start * 1000), gainDb: -14 },
    { file: 'click.wav', delayMs: findWordTimeMs(b5, /lookup|table/i, 0.45), gainDb: -17 },
  ];

  const maxMs = Math.max(0, Math.round((renderData.totalDuration || 60) * 1000) - 50);
  return events
    .filter((ev) => ev.delayMs >= 0 && ev.delayMs <= maxMs && fs.existsSync(path.join(SFX_DIR, ev.file)))
    .sort((a, b) => a.delayMs - b.delayMs);
}

function walkFiles(dir, skipGenerated = true) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipGenerated && entry.name === 'generated') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, skipGenerated));
    } else if (!skipGenerated || (!entry.name.endsWith('.md') && !entry.name.endsWith('.txt'))) {
      out.push(full);
    }
  }
  return out.sort();
}

function getEpisodeFormat(slug) {
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(EPISODES_DIR, slug, 'meta.json'), 'utf-8'));
    return meta.format || 'short';
  } catch {
    return 'short';
  }
}

function computeEpisodeHash(slug) {
  const h = crypto.createHash('sha256');
  const fmt = getEpisodeFormat(slug);
  const files = [
    ...walkFiles(path.join(EPISODES_DIR, slug), true),
    ...walkFiles(path.join(SRC_DIR, 'shared'), false),
  ];

  const scopedSrc =
    fmt === 'wide'
      ? ['src/projectWide.ts', 'src/scenes/longRunner.tsx', 'src/scenes/episodes/genericWide.tsx']
      : ['src/project.ts', 'src/scenes/shortRunner.tsx'];

  if (SCENE_MODULE_BY_SLUG[slug]) {
    scopedSrc.push(SCENE_MODULE_BY_SLUG[slug]);
  }
  const directScene = `src/scenes/episodes/${slug}.tsx`;
  if (fs.existsSync(path.join(ROOT, directScene))) {
    scopedSrc.push(directScene);
  }
  scopedSrc.push('scripts/render.mjs');

  for (const rel of scopedSrc) {
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full)) files.push(full);
  }

  for (const f of [...new Set(files)].sort()) {
    h.update(path.relative(ROOT, f).replace(/\\/g, '/'));
    h.update(fs.readFileSync(f));
  }
  return h.digest('hex');
}

function loadCache() {
  if (!fs.existsSync(CACHE_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

function saveCache(cache) {
  fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2) + '\n', 'utf-8');
}

function parseArgs(argv) {
  const opts = { only: null, force: false, workers: 1, engine: null, skipTts: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--force') opts.force = true;
    else if (a === '--skip-tts') opts.skipTts = true;
    else if (a === '--only' && argv[i + 1]) opts.only = argv[++i];
    else if (a === '--engine' && argv[i + 1]) opts.engine = argv[++i].toLowerCase();
    else if (a === '--workers' && argv[i + 1]) opts.workers = Number(argv[++i]) || 1;
  }
  return opts;
}

function getEpisodeRenderEngine(slug, cliOverride) {
  if (cliOverride && cliOverride !== 'auto') return cliOverride;
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(EPISODES_DIR, slug, 'meta.json'), 'utf-8'));
    const re = String(meta.renderEngine || 'revideo').toLowerCase();
    if (re === 'hyperframes' || re === 'manim') return re;
    return 'revideo';
  } catch {
    return 'revideo';
  }
}

function syncHyperFramesAssets(slug, epDir, studioMp3Path) {
  const hfDir = path.join(epDir, 'hyperframes');
  const hfAssets = path.join(hfDir, 'assets');
  const hfFonts = path.join(hfAssets, 'fonts');
  fs.mkdirSync(hfFonts, { recursive: true });

  // Sync cached audio track without regenerating TTS
  const dstAudio = path.join(hfAssets, 'narration.mp3');
  if (fs.existsSync(studioMp3Path) && (!fs.existsSync(dstAudio) || fs.statSync(dstAudio).size !== fs.statSync(studioMp3Path).size)) {
    fs.copyFileSync(studioMp3Path, dstAudio);
  }

  // Sync STIX Two fonts from public/fonts/ if present
  const pubFonts = path.join(ROOT, 'public', 'fonts');
  if (fs.existsSync(pubFonts)) {
    for (const fname of ['STIXTwoText-Variable.ttf', 'STIXTwoText-Italic-Variable.ttf']) {
      const src = path.join(pubFonts, fname);
      const dst = path.join(hfFonts, fname);
      if (fs.existsSync(src) && !fs.existsSync(dst)) {
        fs.copyFileSync(src, dst);
      }
    }
  }

  // Sync SRT -> HyperFrames transcript.json if present
  const srtCandidates = [
    path.join(OUTPUT_DIR, `${slug}.srt`),
    path.join(hfAssets, 'narration.srt'),
  ];
  const srtSrc = srtCandidates.find((p) => fs.existsSync(p));
  if (srtSrc) {
    const dstSrt = path.join(hfAssets, 'narration.srt');
    if (srtSrc !== dstSrt) fs.copyFileSync(srtSrc, dstSrt);
    const converter = path.join(ROOT, 'scripts', 'srt-to-hf-transcript.mjs');
    if (fs.existsSync(converter)) {
      execFileSync(process.execPath, [converter, dstSrt, path.join(hfAssets, 'transcript.json')], {
        cwd: ROOT,
        stdio: 'inherit',
      });
    }
  }
  return hfDir;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const allSlugs = fs
    .readdirSync(EPISODES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(EPISODES_DIR, d.name, 'script.json')))
    .map((d) => d.name)
    .sort();

  const targets = opts.only ? [opts.only] : allSlugs;
  const cache = loadCache();
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  for (const slug of targets) {
    const epDir = path.join(EPISODES_DIR, slug);
    if (!fs.existsSync(epDir)) {
      throw new Error(`Episode not found: ${epDir}`);
    }

    const hash = computeEpisodeHash(slug);
    const outFile = `${slug}.mp4`;
    const outPath = path.join(OUTPUT_DIR, outFile);

    const cacheKey = `${slug}:${getEpisodeRenderEngine(slug, opts.engine)}`;
    if (!opts.force && cache[cacheKey] === hash && fs.existsSync(outPath)) {
      console.log(`[render] SKIP (cached): ${slug}`);
      continue;
    }

    // Ensure voiceover & render_data.json exist (do NOT re-run TTS when CI already generated it!)
    const renderEngine = getEpisodeRenderEngine(slug, opts.engine);
    const renderDataPath = path.join(epDir, 'generated', 'render_data.json');
    const cachedHfMp3 = path.join(epDir, 'hyperframes', 'assets', 'narration.mp3');
    const studioMp3Path = path.join(ROOT, 'public', 'audio', `${slug}.mp3`);

    // Allow cached HyperFrames narration.mp3 to seed public/audio/<slug>.mp3 when --skip-tts is set
    if (!fs.existsSync(studioMp3Path) && fs.existsSync(cachedHfMp3)) {
      fs.mkdirSync(path.dirname(studioMp3Path), { recursive: true });
      fs.copyFileSync(cachedHfMp3, studioMp3Path);
    }

    const needTts =
      !opts.skipTts &&
      (process.env.FORCE_TTS === '1' ||
        (!fs.existsSync(renderDataPath) && renderEngine === 'revideo') ||
        !fs.existsSync(studioMp3Path));
    if (needTts) {
      const venvPy = path.join(ROOT, '.venv', 'bin', 'python');
      const ttsPython = process.env.TTS_PYTHON || (fs.existsSync(venvPy) ? venvPy : 'python3');
      execFileSync(
        ttsPython,
        ['scripts/tts.py', `episodes/${slug}`, ...(process.env.FORCE_TTS === '1' ? ['--force'] : [])],
        { cwd: ROOT, stdio: 'inherit' }
      );
    } else if (opts.skipTts || opts.force) {
      console.log(`[render] Reusing cached audio for ${slug} (skipping TTS; engine=${renderEngine}).`);
    }

    let renderData;
    if (fs.existsSync(renderDataPath)) {
      renderData = JSON.parse(fs.readFileSync(renderDataPath, 'utf-8'));
    } else {
      const metaFallback = JSON.parse(fs.readFileSync(path.join(epDir, 'meta.json'), 'utf-8'));
      renderData = { meta: metaFallback, beats: [], totalDuration: 36.833333 };
    }
    const format = renderData.meta?.format || 'short';
    const isWide = format === 'wide';
    const size = isWide ? { x: 1920, y: 1080 } : { x: 1080, y: 1920 };
    const fps = Number(renderData.meta?.fps) || 60;
    const projectFile = isWide ? './src/projectWide.ts' : './src/project.ts';
    process.env.REVIDEO_PROJECT = projectFile;

    console.log(
      `[render] Rendering ${slug} (${format} ${size.x}x${size.y} @ ${fps}fps, ${renderData.totalDuration.toFixed(2)}s, workers=${opts.workers})...`
    );

    const renderVars = {
      renderDataJson: JSON.stringify({
        ...renderData,
        meta: {
          slug: renderData.meta?.slug,
          episode: renderData.meta?.episode,
          format: renderData.meta?.format,
          scene: renderData.meta?.scene,
          fps: renderData.meta?.fps,
        },
      }),
    };
    const makeRenderSettings = (workerCount) => ({
      outDir: './output',
      outFile,
      workers: workerCount,
      logProgress: true,
      projectSettings: {
        size,
        fps,
      },
      puppeteer: {
        ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
        protocolTimeout: 120000,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--force-color-profile=srgb',
          '--disable-background-timer-throttling',
          '--disable-renderer-backgrounding',
          '--disable-backgrounding-occluded-windows',
          '--disable-ipc-flooding-protection',
        ],
      },
    });

    if (renderEngine === 'hyperframes') {
      const hfDir = syncHyperFramesAssets(slug, epDir, studioMp3Path);
      const hfPkgDir = path.join(ROOT, 'hyperframes');
      const hfBinLocal = path.join(hfPkgDir, 'node_modules', '.bin', 'hyperframes');
      const hfCmd = fs.existsSync(hfBinLocal) ? hfBinLocal : 'npx';
      const hfArgs = fs.existsSync(hfBinLocal)
        ? []
        : ['--yes', 'hyperframes'];
      hfArgs.push(
        'render',
        hfDir,
        '--output', outPath,
        '--fps', String(fps),
        '--quality', 'delivery',
        '--sdr',
        '--no-browser-gpu',
        '--workers', String(Math.max(1, opts.workers))
      );
      console.log(`[render] Rendering ${slug} via HyperFrames (${hfDir} -> ${outPath})...`);
      execFileSync(hfCmd, hfArgs, { cwd: ROOT, stdio: 'inherit' });
    } else {
      try {
        await renderVideo({
          projectFile,
          variables: renderVars,
          settings: makeRenderSettings(opts.workers),
        });
      } catch (err) {
        const msg = String(err?.message || err || '');
        if (opts.workers > 1 && /timeout|navigation|target closed|protocol/i.test(msg)) {
          console.warn(`[render] Transient Puppeteer error with workers=${opts.workers} (${msg}); retrying safely with workers=1...`);
          await renderVideo({
            projectFile,
            variables: renderVars,
            settings: makeRenderSettings(1),
          });
        } else {
          throw err;
        }
      }
    }

    // Single-pass studio mastering:
    //  - Voiceover cleanup (mild afftdn + soft agate range=0.25 + loudnorm -15 LUFS)
    //  - Deterministic SFX mixing via adelay + amix=normalize=0 + 4x oversampled alimiter (level=0)
    //  - Full BT.709 color tagging (both MP4 colr atom and H.264 VUI NAL units)
    const tmpPolish = path.join(OUTPUT_DIR, `${slug}.bt709.mp4`);
    const studioAudioPath = path.join(ROOT, 'public', 'audio', `${slug}.mp3`);
    const hasStudioAudio = fs.existsSync(studioAudioPath);
    const sfxEvents = hasStudioAudio ? buildSfxEvents(slug, renderData) : [];

    const ffArgs = ['-y', '-v', 'error', '-i', outPath];
    let exactVideoDurStr = null;
    if (hasStudioAudio) {
      ffArgs.push('-i', studioAudioPath);
      for (const ev of sfxEvents) {
        ffArgs.push('-i', path.join(SFX_DIR, ev.file));
      }

      // Probe ACTUAL rendered VIDEO stream duration (fixes -shortest cutting off EOF tail fade!)
      let exactVideoDur = Number(renderData.totalDuration) || 28.0;
      try {
        const probedV = execFileSync(
          'ffprobe',
          ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=duration', '-of', 'default=noprint_wrappers=1:nokey=1', outPath],
          { cwd: ROOT, encoding: 'utf-8' }
        ).trim();
        const parsedV = Number.parseFloat(probedV);
        if (Number.isFinite(parsedV) && parsedV > 0.5) {
          exactVideoDur = parsedV;
        }
      } catch {
        // Fallback to renderData.totalDuration if ffprobe fails
      }
      exactVideoDurStr = exactVideoDur.toFixed(6);
      const fadeOutSt = Math.max(0.05, exactVideoDur - 0.016).toFixed(6);
      console.log(`[render] Video stream duration=${exactVideoDurStr}s (loop fade out=${fadeOutSt}s -> 1ms hard-zero guard band)`);

      // Avoid double EQ/compression if a legacy cached MP3 was already pre-mastered by tts.py
      const alreadyPreMastered = renderData.ttsPreMastered === true;
      const preEqComp = alreadyPreMastered
        ? 'aresample=48000'
        : [
            'aresample=48000',
            'highpass=f=80:poles=2',
            'equalizer=f=160:t=q:w=1.2:g=2.0',
            'equalizer=f=320:t=q:w=1.8:g=-1.5',
            'highshelf=f=4500:t=q:w=0.7:g=-2.0',
            'acompressor=threshold=-18dB:ratio=2.2:attack=15:release=120:knee=4:makeup=1.5',
          ].join(',');

      // Pass 1: measure true integrated loudness for linear 2-pass loudnorm (-14.0 LUFS / -1.0 dBTP)
      let loudnormFilter = 'loudnorm=I=-14.0:TP=-1.0:LRA=7';
      try {
        const p1 = spawnSync(
          'ffmpeg',
          ['-hide_banner', '-i', studioAudioPath, '-af', `${preEqComp},loudnorm=I=-14.0:TP=-1.0:LRA=7:print_format=json`, '-f', 'null', '-'],
          { cwd: ROOT, encoding: 'utf-8' }
        );
        const jsonMatch = String(p1.stderr || '').match(/\{[\s\S]*?\}\s*$/);
        if (jsonMatch) {
          const m = JSON.parse(jsonMatch[0]);
          loudnormFilter =
            `loudnorm=I=-14.0:TP=-1.0:LRA=7` +
            `:measured_I=${m.input_i}:measured_TP=${m.input_tp}` +
            `:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}` +
            `:offset=${m.target_offset}:linear=true`;
        }
      } catch (err) {
        console.warn('[render] 2-pass loudnorm probe failed, using single-pass fallback:', err?.message || err);
      }

      const voChain = `[1:a]${preEqComp},${loudnormFilter},aresample=48000[vo]`;
      const filterParts = [voChain];
      // Apply trim + smooth half-sine fade-in/out strictly AFTER loudnorm & resampling onto exact video EOF
      const exactLoopTail =
        `aresample=48000,atrim=start=0:duration=${exactVideoDurStr},asetpts=PTS-STARTPTS,` +
        `afade=t=in:st=0:d=0.005:curve=hsin,afade=t=out:st=${fadeOutSt}:d=0.015:curve=hsin`;

      if (sfxEvents.length > 0) {
        const mixLabels = ['[vo]'];
        sfxEvents.forEach((ev, idx) => {
          const inputIdx = 2 + idx;
          const label = `[s${idx}]`;
          filterParts.push(
            `[${inputIdx}:a]aresample=48000,volume=${ev.gainDb}dB,adelay=${ev.delayMs}:all=1${label}`
          );
          mixLabels.push(label);
        });
        filterParts.push(
          `${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=0:normalize=0,` +
            `aresample=192000,alimiter=limit=0.8913:attack=5:release=50:level=0:latency=1,${exactLoopTail}[aout]`
        );
      } else {
        filterParts.push(
          `[vo]aresample=192000,alimiter=limit=0.8913:attack=5:release=50:level=0:latency=1,${exactLoopTail}[aout]`
        );
      }

      ffArgs.push('-filter_complex', filterParts.join(';'), '-map', '0:v:0', '-map', '[aout]');
      console.log(`[render] Mastering audio with 2-pass loudnorm (-14.0 LUFS / -1.0 dBTP), warm EQ, ${sfxEvents.length} SFX cues, zero-click EOF fade...`);
    }

    ffArgs.push(
      '-vf', 'scale=in_color_matrix=bt709:out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast',
      '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709:range=tv:aq-mode=3:deblock=-1,-1:no-dct-decimate=1',
    );
    if (hasStudioAudio) {
      ffArgs.push('-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', ...(exactVideoDurStr ? ['-t', exactVideoDurStr] : ['-shortest']));
    } else {
      ffArgs.push('-c:a', 'copy');
    }
    ffArgs.push('-movflags', '+faststart', tmpPolish);
    execFileSync('ffmpeg', ffArgs, { cwd: ROOT, stdio: 'inherit' });
    fs.renameSync(tmpPolish, outPath);

    // Regenerate/clean SRT cleanly: merge orphan 1-word flash cues (<0.50s like "percent.")
    // AND clamp final cue strictly <= actual rendered MP4 video duration (probed via ffprobe).
    const srtOutPath = path.join(OUTPUT_DIR, `${slug}.srt`);
    if (fs.existsSync(srtOutPath)) {
      let maxDurSec = Number(renderData.totalDuration) || 0;
      try {
        const probedV = execFileSync(
          'ffprobe',
          ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=duration', '-of', 'default=noprint_wrappers=1:nokey=1', outPath],
          { cwd: ROOT, encoding: 'utf-8' }
        ).trim();
        const vDur = Number(probedV);
        if (Number.isFinite(vDur) && vDur > 0.5) maxDurSec = vDur;
      } catch {}

      if (maxDurSec > 0.5) {
        const pad = (n, w = 2) => String(n).padStart(w, '0');
        const fmt = (sec) => {
          const msT = Math.max(0, Math.round(sec * 1000));
          const h = Math.floor(msT / 3600000);
          const m = Math.floor((msT % 3600000) / 60000);
          const s = Math.floor((msT % 60000) / 1000);
          const ms = msT % 1000;
          return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
        };
        const parse = (ts) => {
          const m = ts.match(/(\d+):(\d+):(\d+),(\d+)/);
          return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000 : 0;
        };
        const rawBlocks = fs.readFileSync(srtOutPath, 'utf-8').trim().split(/\r?\n\r?\n/);
        const cues = [];
        for (const blk of rawBlocks) {
          const lines = blk.split(/\r?\n/).filter(Boolean);
          if (lines.length < 3) continue;
          const tm = lines[1].match(/(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})/);
          if (!tm) continue;
          cues.push({ start: parse(tm[1]), end: parse(tm[2]), text: lines.slice(2).join(' ').trim() });
        }
        // Merge orphan 1-word flash cues (<0.50s) into previous cue when gap <= 0.25s
        const merged = [];
        for (const c of cues) {
          const dur = c.end - c.start;
          const wordCount = c.text.split(/\s+/).filter(Boolean).length;
          if (
            merged.length > 0 &&
            wordCount === 1 &&
            dur < 0.50 &&
            c.start - merged[merged.length - 1].end <= 0.25 &&
            merged[merged.length - 1].text.length + 1 + c.text.length <= 36
          ) {
            merged[merged.length - 1].text = `${merged[merged.length - 1].text} ${c.text}`;
            merged[merged.length - 1].end = c.end;
          } else {
            merged.push({ ...c });
          }
        }
        const outLines = [];
        for (let i = 0; i < merged.length; i++) {
          const c = merged[i];
          const clampedEnd = Math.min(c.end, maxDurSec);
          const clampedStart = Math.min(c.start, Math.max(0, clampedEnd - 0.05));
          outLines.push(String(i + 1));
          outLines.push(`${fmt(clampedStart)} --> ${fmt(Math.max(clampedStart + 0.05, clampedEnd))}`);
          outLines.push(c.text);
          outLines.push('');
        }
        fs.writeFileSync(srtOutPath, outLines.join('\n'), 'utf-8');
      }
    }

    cache[cacheKey] = hash;
    saveCache(cache);
    console.log(`[render] DONE (BT.709 + studio SFX mastered): output/${outFile}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});