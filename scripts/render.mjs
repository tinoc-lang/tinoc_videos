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
import { execFileSync } from 'node:child_process';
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
function buildSfxEvents(slug, renderData) {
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
  const opts = { only: null, force: false, workers: 1 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--force') opts.force = true;
    else if (a === '--only' && argv[i + 1]) opts.only = argv[++i];
    else if (a === '--workers' && argv[i + 1]) opts.workers = Number(argv[++i]) || 1;
  }
  return opts;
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

    if (!opts.force && cache[slug] === hash && fs.existsSync(outPath)) {
      console.log(`[render] SKIP (cached): ${slug}`);
      continue;
    }

    // Ensure voiceover & render_data.json exist (cached if unchanged)
    const renderDataPath = path.join(epDir, 'generated', 'render_data.json');
    if (!fs.existsSync(renderDataPath) || opts.force) {
      execFileSync(
        'python3',
        ['scripts/tts.py', `episodes/${slug}`, ...(opts.force ? ['--force'] : [])],
        { cwd: ROOT, stdio: 'inherit' }
      );
    }

    const renderData = JSON.parse(fs.readFileSync(renderDataPath, 'utf-8'));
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

    // Single-pass studio mastering:
    //  - Voiceover cleanup (mild afftdn + soft agate range=0.25 + loudnorm -15 LUFS)
    //  - Deterministic SFX mixing via adelay + amix=normalize=0 + 4x oversampled alimiter (level=0)
    //  - Full BT.709 color tagging (both MP4 colr atom and H.264 VUI NAL units)
    const tmpPolish = path.join(OUTPUT_DIR, `${slug}.bt709.mp4`);
    const studioAudioPath = path.join(ROOT, 'public', 'audio', `${slug}.mp3`);
    const hasStudioAudio = fs.existsSync(studioAudioPath);
    const sfxEvents = hasStudioAudio ? buildSfxEvents(slug, renderData) : [];

    const ffArgs = ['-y', '-v', 'error', '-i', outPath];
    if (hasStudioAudio) {
      ffArgs.push('-i', studioAudioPath);
      for (const ev of sfxEvents) {
        ffArgs.push('-i', path.join(SFX_DIR, ev.file));
      }

      // Softer gate + warmth EQ matching my_voice.wav (+2dB @ 130Hz, -3dB highshelf @ 6.5kHz) + 8ms loop-tail fade
      const loopFadeStart = Math.max(0.1, (Number(renderData.totalDuration) || 45.7) - 0.012).toFixed(3);
      const voChain = [
        '[1:a]aresample=48000',
        'highpass=f=80:poles=2',
        'afftdn=nr=6:nf=-40:tn=0:gs=4',
        'agate=threshold=0.010:ratio=1.8:attack=10:release=260:knee=4:range=0.35:makeup=1',
        'equalizer=f=130:t=q:w=1.0:g=2.0',
        'highshelf=f=6500:g=-3.0',
        'loudnorm=I=-14.8:TP=-1.8:LRA=10',
        'aresample=48000[vo]',
      ].join(',');

      const filterParts = [voChain];
      const tailFade = `afade=t=out:st=${loopFadeStart}:d=0.008`;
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
            `aresample=192000,alimiter=limit=0.8414:attack=5:release=50:level=0:latency=1,aresample=48000,${tailFade}[aout]`
        );
      } else {
        filterParts.push(
          `[vo]aresample=192000,alimiter=limit=0.8414:attack=5:release=50:level=0:latency=1,aresample=48000,${tailFade}[aout]`
        );
      }

      ffArgs.push('-filter_complex', filterParts.join(';'), '-map', '0:v:0', '-map', '[aout]');
      console.log(`[render] Mastering audio with ${sfxEvents.length} FFmpeg-mixed SFX cues (TP <= -1.0 dBTP, zero pumping)...`);
    }

    ffArgs.push(
      '-vf', 'scale=in_color_matrix=bt709:out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast',
      '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709:range=tv:aq-mode=3:deblock=-1,-1:no-dct-decimate=1',
    );
    if (hasStudioAudio) {
      ffArgs.push('-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest');
    } else {
      ffArgs.push('-c:a', 'copy');
    }
    ffArgs.push('-movflags', '+faststart', tmpPolish);
    execFileSync('ffmpeg', ffArgs, { cwd: ROOT, stdio: 'inherit' });
    fs.renameSync(tmpPolish, outPath);

    // Clamp final SRT cue end strictly <= actual video EOF so captions never overhang loop cut
    const srtOutPath = path.join(OUTPUT_DIR, `${slug}.srt`);
    if (fs.existsSync(srtOutPath)) {
      const maxDurSec = Number(renderData.totalDuration) || 0;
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
        const clamped = fs.readFileSync(srtOutPath, 'utf-8').replace(
          /(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})/g,
          (_, a, b) => {
            const sa = parse(a);
            const sb = Math.min(parse(b), maxDurSec);
            return `${fmt(sa)} --> ${fmt(Math.max(sa + 0.05, sb))}`;
          }
        );
        fs.writeFileSync(srtOutPath, clamped, 'utf-8');
      }
    }

    cache[slug] = hash;
    saveCache(cache);
    console.log(`[render] DONE (BT.709 + studio SFX mastered): output/${outFile}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
