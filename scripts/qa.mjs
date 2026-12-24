#!/usr/bin/env node
/**
 * Shared post-render QA gate for BOTH Revideo and HyperFrames MP4 outputs.
 * Runs:
 *  - ffprobe stream metadata (codec, resolution, fps, pix_fmt, bt709 tags, A/V sync)
 *  - ffmpeg ebur128 integrated loudness, LRA, true peak
 *  - ffmpeg silencedetect (-38 dB, d >= 0.25s)
 *  - EOF last-16 PCM sample DC/click check (48 kHz s16le)
 *  - Frame-0 vs final-frame loop PSNR / MSE
 *
 * Usage:
 *   node scripts/qa.mjs <video.mp4> [--json <report.json>]
 */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function parseArgs(argv) {
  const args = { video: null, jsonOut: null };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--json' && argv[i + 1]) {
      args.jsonOut = argv[++i];
    } else if (!args.video && !argv[i].startsWith('--')) {
      args.video = argv[i];
    }
  }
  return args;
}

function runFfmpegStderr(ffArgs) {
  const res = spawnSync('ffmpeg', ['-hide_banner', ...ffArgs], {
    encoding: 'utf-8',
    maxBuffer: 32 * 1024 * 1024,
  });
  return String(res.stderr || '');
}

function main() {
  const { video, jsonOut } = parseArgs(process.argv);
  if (!video || !fs.existsSync(video)) {
    console.error('Usage: node scripts/qa.mjs <video.mp4> [--json <report.json>]');
    process.exit(1);
  }
  const absVideo = path.resolve(video);

  // 1. Stream specs via ffprobe
  const probeRaw = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', absVideo],
    { encoding: 'utf-8' }
  );
  const probe = JSON.parse(probeRaw);
  const vStream = (probe.streams || []).find((s) => s.codec_type === 'video');
  const aStream = (probe.streams || []).find((s) => s.codec_type === 'audio');
  if (!vStream) {
    console.error('[qa] ERROR: No video stream found.');
    process.exit(1);
  }

  const vDur = Number(vStream.duration || probe.format?.duration || 0);
  const aDur = aStream ? Number(aStream.duration || 0) : 0;
  const avDiffMs = aStream ? Math.abs(vDur - aDur) * 1000 : null;

  // 2. Loudness (ebur128) & silence detect
  let loudness = null;
  let silenceCount = 0;
  let maxAbsLast16 = null;
  if (aStream) {
    const ebuOut = runFfmpegStderr(['-i', absVideo, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
    const sumIdx = ebuOut.lastIndexOf('Summary:');
    const ebuSum = sumIdx >= 0 ? ebuOut.slice(sumIdx) : ebuOut;
    const iMatch = ebuSum.match(/I:\s*([-\d.]+)\s*LUFS/);
    const lraMatch = ebuSum.match(/LRA:\s*([-\d.]+)\s*LU/);
    const tpMatch = ebuSum.match(/Peak:\s*([-\d.]+)\s*dBFS/);
    loudness = {
      integratedLUFS: iMatch ? Number(iMatch[1]) : null,
      lraLU: lraMatch ? Number(lraMatch[1]) : null,
      truePeakDBFS: tpMatch ? Number(tpMatch[1]) : null,
    };

    const silOut = runFfmpegStderr([
      '-i', absVideo,
      '-af', 'silencedetect=noise=-38dB:d=0.25',
      '-f', 'null', '-',
    ]);
    silenceCount = (silOut.match(/silence_start:/g) || []).length;

    // 3. EOF last-16 PCM sample check (mono/stereo s16le @ 48kHz)
    const pcmRes = spawnSync(
      'ffmpeg',
      ['-v', 'error', '-i', absVideo, '-f', 's16le', '-acodec', 'pcm_s16le', '-ar', '48000', '-ac', '1', '-'],
      { maxBuffer: 64 * 1024 * 1024 }
    );
    if (pcmRes.stdout && pcmRes.stdout.length >= 32) {
      const buf = pcmRes.stdout;
      let maxAbs = 0;
      for (let off = buf.length - 32; off < buf.length; off += 2) {
        const s = Math.abs(buf.readInt16LE(off));
        if (s > maxAbs) maxAbs = s;
      }
      maxAbsLast16 = maxAbs;
    }
  }

  // 4. Frame-0 vs final-frame loop PSNR / MSE
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tinoc-qa-'));
  let loopMetrics = { mse: null, psnrDb: null };
  try {
    const f0 = path.join(tmpDir, 'f0.png');
    const fLast = path.join(tmpDir, 'flast.png');
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', absVideo, '-frames:v', '1', f0]);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-sseof', '-0.12', '-i', absVideo, '-update', '1', '-frames:v', '1', fLast]);
    const psnrOut = runFfmpegStderr(['-i', f0, '-i', fLast, '-lavfi', 'psnr', '-f', 'null', '-']);
    const mseMatch = psnrOut.match(/mse_avg:([-\d.]+)/);
    const psnrMatch = psnrOut.match(/average:([-\d.]+|inf)/);
    const psnrVal = psnrMatch ? (psnrMatch[1] === 'inf' ? 999 : Number(psnrMatch[1])) : null;
    const mseVal = mseMatch
      ? Number(mseMatch[1])
      : (psnrVal !== null && psnrVal < 999 ? Number(((255 * 255) / Math.pow(10, psnrVal / 10)).toFixed(2)) : (psnrVal === 999 ? 0 : null));
    loopMetrics = {
      mse: mseVal,
      psnrDb: psnrVal !== null ? Number(psnrVal.toFixed(2)) : null,
    };
  } catch {
    // Non-fatal
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const report = {
    file: path.basename(absVideo),
    bytes: Number(probe.format?.size || 0),
    video: {
      codec: vStream.codec_name,
      width: vStream.width,
      height: vStream.height,
      fps: vStream.r_frame_rate,
      pix_fmt: vStream.pix_fmt,
      color_space: vStream.color_space || null,
      color_transfer: vStream.color_transfer || null,
      color_primaries: vStream.color_primaries || null,
      durationSec: Number(vDur.toFixed(6)),
    },
    audio: aStream
      ? {
          codec: aStream.codec_name,
          sampleRate: Number(aStream.sample_rate),
          channels: aStream.channels,
          durationSec: Number(aDur.toFixed(6)),
          avDiffMs: avDiffMs !== null ? Number(avDiffMs.toFixed(2)) : null,
          loudness,
          silenceGaps: silenceCount,
          maxAbsLast16,
        }
      : null,
    loop: loopMetrics,
  };

  console.log(`\n=== QA Report: ${report.file} ===`);
  console.log(`Video   : ${report.video.codec} ${report.video.width}x${report.video.height} @ ${report.video.fps} (${report.video.pix_fmt}, ${report.video.color_space}/${report.video.color_transfer}/${report.video.color_primaries})`);
  console.log(`Duration: video=${report.video.durationSec}s${report.audio ? ` | audio=${report.audio.durationSec}s (diff=${report.audio.avDiffMs}ms)` : ' (video-only)'}`);
  if (report.audio) {
    console.log(`Audio   : ${report.audio.loudness.integratedLUFS} LUFS | LRA ${report.audio.loudness.lraLU} LU | Peak ${report.audio.loudness.truePeakDBFS} dBFS | silences=${report.audio.silenceGaps} | EOF_max16=${report.audio.maxAbsLast16}`);
  }
  console.log(`Loop    : MSE=${report.loop.mse} | PSNR=${report.loop.psnrDb} dB`);

  if (jsonOut) {
    fs.mkdirSync(path.dirname(path.resolve(jsonOut)), { recursive: true });
    fs.writeFileSync(path.resolve(jsonOut), JSON.stringify(report, null, 2) + '\n', 'utf-8');
  }
}

main();
