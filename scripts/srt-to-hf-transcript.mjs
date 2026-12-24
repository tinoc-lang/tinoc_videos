#!/usr/bin/env node
/**
 * Convert a standard SubRip (.srt) caption file into HyperFrames transcript.json
 * format: [{ text, start, end }, ...] (preserving math symbols like < and >).
 *
 * Usage:
 *   node scripts/srt-to-hf-transcript.mjs <input.srt> <output.json>
 */

import fs from 'node:fs';
import path from 'node:path';

function parseSrtTime(ts) {
  const m = String(ts).trim().match(/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/);
  if (!m) return 0;
  return (
    Number(m[1]) * 3600 +
    Number(m[2]) * 60 +
    Number(m[3]) +
    Number(m[4]) / 1000
  );
}

function stripHtmlFormattingOnly(text) {
  // Remove formatting tags like <i>, </i>, <b>, <u>, <font ...> while preserving math like "2 < 3"
  return String(text)
    .replace(/<\/?(i|b|u|em|strong|font|span)(\s+[^>]*)?>/gi, '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function convertSrtToTranscript(srtContent) {
  const blocks = String(srtContent || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n\r?\n+/);

  const cues = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;

    // Locate timing line (index line may be omitted in rough SRTs)
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;

    const match = lines[timeIdx].match(
      /(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/
    );
    if (!match) continue;

    const start = Number(parseSrtTime(match[1]).toFixed(3));
    const end = Number(parseSrtTime(match[2]).toFixed(3));
    const text = stripHtmlFormattingOnly(lines.slice(timeIdx + 1).join(' '));
    if (!text || end <= start) continue;

    cues.push({ text, start, end });
  }
  return cues;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , inPath, outPath] = process.argv;
  if (!inPath || !outPath) {
    console.error('Usage: node scripts/srt-to-hf-transcript.mjs <input.srt> <output.json>');
    process.exit(1);
  }
  const srt = fs.readFileSync(path.resolve(inPath), 'utf-8');
  const cues = convertSrtToTranscript(srt);
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(path.resolve(outPath), JSON.stringify(cues, null, 2) + '\n', 'utf-8');
  console.log(`[srt-to-hf] Wrote ${cues.length} cues -> ${outPath}`);
}
