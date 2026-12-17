#!/usr/bin/env node
/**
 * Smart incremental Revideo renderer.
 * - Renders only new/changed episodes by default (SHA-256 cached).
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

function walkFiles(dir, skipGenerated = true) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipGenerated && entry.name === 'generated') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, skipGenerated));
    } else {
      out.push(full);
    }
  }
  return out.sort();
}

function computeEpisodeHash(slug) {
  const h = crypto.createHash('sha256');
  const files = [
    ...walkFiles(path.join(EPISODES_DIR, slug), true),
    ...walkFiles(SRC_DIR, false),
  ];
  for (const f of files) {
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

    await renderVideo({
      projectFile,
      variables: {
        renderDataJson: JSON.stringify({ ...renderData, meta: { slug: renderData.meta?.slug, episode: renderData.meta?.episode, format: renderData.meta?.format, fps: renderData.meta?.fps } }),
      },
      settings: {
        outDir: './output',
        outFile,
        workers: opts.workers,
        logProgress: true,
        projectSettings: {
          size,
          fps,
        },
        puppeteer: {
          ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
          args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
          ],
        },
      },
    });

    cache[slug] = hash;
    saveCache(cache);
    console.log(`[render] DONE: output/${outFile}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
