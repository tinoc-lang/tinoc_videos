#!/usr/bin/env node
/**
 * Unified BT.709 + 2-pass -14.0 LUFS / -1.0 dBTP finalizer for Manim renders.
 * Matches scripts/render.mjs mastering parity so Manim, Revideo, and HyperFrames
 * produce identical color space tags and YouTube-ready loudness.
 *
 * Usage:
 *   node scripts/finalize_manim.mjs --input <raw.mp4> --output <out.mp4> [--audio <bgm_or_vo.mp3>] [--duration <sec>] [--fade <sec>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

function parseArgs(argv) {
  const opts = { input: null, output: null, audio: null, duration: null, fade: 0.8 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--input' && argv[i + 1]) opts.input = argv[++i];
    else if (a === '--output' && argv[i + 1]) opts.output = argv[++i];
    else if (a === '--audio' && argv[i + 1]) opts.audio = argv[++i];
    else if (a === '--duration' && argv[i + 1]) opts.duration = Number.parseFloat(argv[++i]);
    else if (a === '--fade' && argv[i + 1]) opts.fade = Number.parseFloat(argv[++i]);
  }
  return opts;
}

function probeDuration(filePath) {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { encoding: 'utf-8' }
    ).trim();
    const parsed = Number.parseFloat(out);
    if (Number.isFinite(parsed) && parsed > 0.1) return parsed;
  } catch {}
  return null;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.input || !opts.output) {
    console.error('Usage: node scripts/finalize_manim.mjs --input <raw.mp4> --output <out.mp4> [--audio <file.mp3>] [--duration <sec>] [--fade <sec>]');
    process.exit(1);
  }
  if (!fs.existsSync(opts.input)) {
    console.error(`[finalize_manim] Input video not found: ${opts.input}`);
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(path.resolve(opts.output)), { recursive: true });
  const hasAudio = Boolean(opts.audio && fs.existsSync(opts.audio) && fs.statSync(opts.audio).size > 0);
  const videoDur = (Number.isFinite(opts.duration) && opts.duration > 0.5)
    ? opts.duration
    : (probeDuration(opts.input) || 30.0);
  const fadeDur = Math.max(0.05, Math.min(opts.fade || 0.8, videoDur * 0.25));
  const fadeStart = Math.max(0.0, videoDur - fadeDur);

  const ffArgs = ['-y', '-v', 'error', '-i', opts.input];

  if (hasAudio) {
    ffArgs.push('-i', opts.audio);

    // Pass 1: measure loudness for linear 2-pass loudnorm (-14.0 LUFS / -1.0 dBTP)
    let loudnormFilter = 'loudnorm=I=-14.0:TP=-1.0:LRA=7';
    try {
      const p1 = spawnSync(
        'ffmpeg',
        ['-hide_banner', '-i', opts.audio, '-af', 'aresample=48000,loudnorm=I=-14.0:TP=-1.0:LRA=7:print_format=json', '-f', 'null', '-'],
        { encoding: 'utf-8' }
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
      console.warn('[finalize_manim] 2-pass loudnorm probe failed, using single-pass fallback:', err?.message || err);
    }

    const audioChain = [
      'aresample=48000',
      loudnormFilter,
      'aresample=192000',
      'alimiter=limit=0.8913:attack=5:release=50:level=0:latency=1',
      'aresample=48000',
      `atrim=start=0:duration=${videoDur.toFixed(6)}`,
      'asetpts=PTS-STARTPTS',
      'afade=t=in:st=0:d=0.005:curve=hsin',
      `afade=t=out:st=${fadeStart.toFixed(6)}:d=${fadeDur.toFixed(6)}:curve=hsin`,
    ].join(',');

    ffArgs.push('-map', '0:v:0', '-map', '1:a:0', '-af', audioChain);
  } else {
    ffArgs.push('-map', '0:v:0');
  }

  ffArgs.push(
    '-vf', 'scale=in_color_matrix=bt709:out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast',
    '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709:range=tv:aq-mode=3:deblock=-1,-1:no-dct-decimate=1'
  );

  if (hasAudio) {
    ffArgs.push('-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-t', videoDur.toFixed(6));
  }

  ffArgs.push('-movflags', '+faststart', opts.output);
  console.log(`[finalize_manim] Mastering ${path.basename(opts.output)} (BT.709, -14.0 LUFS, dur=${videoDur.toFixed(2)}s, audio=${hasAudio})`);
  execFileSync('ffmpeg', ffArgs, { stdio: 'inherit' });
}

main();
