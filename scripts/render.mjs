#!/usr/bin/env node
/**
 * Smart incremental Revideo renderer with per-episode hash isolation.
 * - Renders ONLY new/changed episodes by default (SHA-256 cached per episode).
 * - Automatically selects ./src/projectWide.ts (1920x1080) when meta.format === 'wide',
 *   and ./src/project.ts (1080x1920) for vertical Shorts.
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
const CACHE_FILE = path.join(ROOT, '.cache', 'render_hashes.json');

const SCENE_MODULE_BY_SLUG = {
  'long01-ch02-bytes-memory-types': 'src/scenes/episodes/long01.tsx',
  'cpp01-why-cpp-failed-better-c': 'src/scenes/episodes/cpp01WhyCppFailed.tsx',
  'cpp01-short-better-c': 'src/scenes/episodes/cpp01ShortBetterC.tsx',
  'math01-short-fast-inv-sqrt': 'src/scenes/episodes/math01FastInvSqrt.tsx',
};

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

    // Dark-scene BT.709 + aq-mode=3 polish pass + direct studio voiceover mux.
    // Muxing public/audio/<slug>.mp3 directly bypasses Revideo's internal FFmpeg amix
    // gain-pumping bug (which blew LRA from 4.2 LU up to 9.7 LU and clipped True Peak).
    const tmpPolish = path.join(OUTPUT_DIR, `${slug}.bt709.mp4`);
    const studioAudioPath = path.join(ROOT, 'public', 'audio', `${slug}.mp3`);
    const hasStudioAudio = fs.existsSync(studioAudioPath);
    const ffArgs = ['-y', '-v', 'error', '-i', outPath];
    if (hasStudioAudio) {
      ffArgs.push('-i', studioAudioPath, '-map', '0:v:0', '-map', '1:a:0');
    }
    ffArgs.push(
      '-vf', 'scale=in_color_matrix=bt709:out_color_matrix=bt709',
      '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast',
      '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-x264-params', 'aq-mode=3:deblock=-1,-1:no-dct-decimate=1',
    );
    if (hasStudioAudio) {
      ffArgs.push('-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest');
    } else {
      ffArgs.push('-c:a', 'copy');
    }
    ffArgs.push('-movflags', '+faststart', tmpPolish);
    execFileSync('ffmpeg', ffArgs, { cwd: ROOT, stdio: 'inherit' });
    fs.renameSync(tmpPolish, outPath);

    cache[slug] = hash;
    saveCache(cache);
    console.log(`[render] DONE (BT.709 dark-scene polished): output/${outFile}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
