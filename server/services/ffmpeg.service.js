import { spawn } from 'node:child_process';
import fsp from 'node:fs/promises';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';
import { config } from '../config/env.js';

const FFMPEG = config.FFMPEG_PATH || ffmpegStatic;

// Standard ladder. Only renditions at or below the source height are produced.
export const LADDER = [
  { height: 360, bitrateKbps: 800, audioKbps: 96 },
  { height: 480, bitrateKbps: 1400, audioKbps: 128 },
  { height: 720, bitrateKbps: 2800, audioKbps: 128 },
  { height: 1080, bitrateKbps: 5000, audioKbps: 192 },
];

const LANG_NAMES = { hin: 'Hindi', eng: 'English', tam: 'Tamil', tel: 'Telugu', ben: 'Bengali', pan: 'Punjabi', mar: 'Marathi', kan: 'Kannada', mal: 'Malayalam', guj: 'Gujarati', bho: 'Bhojpuri', und: 'Original' };
export const langName = (code) => LANG_NAMES[code] ?? code;

function run(args, { onProgress, durationSec } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG, args, { windowsHide: true });
    let stderr = '';
    let buf = '';
    child.stderr.on('data', (d) => {
      stderr = (stderr + d).slice(-20000);
    });
    child.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        const m = line.match(/^out_time_us=(\d+)/);
        if (m && onProgress && durationSec) onProgress(Math.min(1, Number(m[1]) / 1e6 / durationSec));
      }
    });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(stderr) : reject(new Error(`ffmpeg exited with ${code}: ${stderr.split('\n').slice(-6).join(' ')}`))));
  });
}

// Reads duration, resolution and audio streams from ffmpeg's banner (no ffprobe needed).
export async function probe(input) {
  const full = await run(['-hide_banner', '-i', input, '-f', 'null', '-t', '0', '-']).catch((e) => e.message);
  const out = full.split(/\nStream mapping:|\nOutput #0/)[0]; // only the *input* description
  const d = out.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const v = out.match(/Stream #\d+:\d+(?:\[\w+\])?(?:\((\w+)\))?: Video: [^\n]*?(\d{2,5})x(\d{2,5})/);
  if (!d || !v) throw new Error('Input is not a readable video file');
  const audio = [...out.matchAll(/Stream #\d+:\d+(?:\[\w+\])?(?:\((\w+)\))?: Audio:/g)].map((m) => m[1] || 'und');
  return {
    durationSec: Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]),
    width: Number(v[2]),
    height: Number(v[3]),
    audioLangs: audio,
  };
}

// Transcode to multi-bitrate HLS with separate audio renditions (one per language).
export async function transcodeHls(input, outDir, info, onProgress) {
  const ladder = LADDER.filter((r) => r.height <= info.height);
  if (!ladder.length) ladder.push({ ...LADDER[0], height: info.height - (info.height % 2) });

  const split = `[0:v]split=${ladder.length}${ladder.map((_, i) => `[s${i}]`).join('')};`
    + ladder.map((r, i) => `[s${i}]scale=-2:${r.height}[o${i}]`).join(';');

  const args = ['-hide_banner', '-y', '-i', input, '-filter_complex', split];
  ladder.forEach((r, i) => {
    args.push('-map', `[o${i}]`, `-c:v:${i}`, 'libx264', `-b:v:${i}`, `${r.bitrateKbps}k`,
      `-maxrate:v:${i}`, `${Math.round(r.bitrateKbps * 1.07)}k`, `-bufsize:v:${i}`, `${r.bitrateKbps * 1.5}k`);
  });
  info.audioLangs.forEach((_, i) => args.push('-map', `0:a:${i}`));

  const streams = ladder.map((r, i) => `v:${i},${info.audioLangs.length ? 'agroup:aud,' : ''}name:${r.height}p`);
  info.audioLangs.forEach((lang, i) => streams.push(`a:${i},agroup:aud,language:${lang},name:audio_${lang}_${i}${i === 0 ? ',default:yes' : ''}`));

  args.push(
    '-preset', 'veryfast', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-sc_threshold', '0',
    '-force_key_frames', 'expr:gte(t,n_forced*2)',
    '-c:a', 'aac', '-b:a', '128k', '-ac', '2',
    '-f', 'hls', '-hls_time', '6', '-hls_playlist_type', 'vod', '-hls_flags', 'independent_segments',
    '-hls_segment_filename', path.join(outDir, '%v', 'seg_%04d.ts'),
    '-master_pl_name', 'master.m3u8',
    '-var_stream_map', streams.join(' '),
    '-progress', 'pipe:1', '-nostats',
    path.join(outDir, '%v', 'index.m3u8'),
  );
  await run(args, { onProgress, durationSec: info.durationSec });
  return ladder;
}

// Cleans the FFmpeg master playlist: forward-slash URIs (Windows writes "360p\index.m3u8")
// and readable audio track names ("Hindi" instead of "audio_4").
export async function finalizeMaster(outDir, audioLangs, audioNames = {}) {
  const masterPath = path.join(outDir, 'master.m3u8');
  let text = await fsp.readFile(masterPath, 'utf8');
  text = text.replace(/\\/g, '/');
  text = text.replace(/^(#EXT-X-MEDIA:TYPE=AUDIO,[^\n]*?)NAME="[^"]*"([^\n]*?LANGUAGE="(\w+)")/gm, (m, a, b, lang) => `${a}NAME="${audioNames[lang] ?? langName(lang)}"${b}`);
  await fsp.writeFile(masterPath, text);
}

// Offset of the first video PTS, needed so WebVTT cues line up with MPEG-TS segments.
export async function firstPts(segment) {
  const out = await run(['-hide_banner', '-i', segment, '-f', 'null', '-t', '0', '-']).catch((e) => e.message);
  const m = out.match(/start: ([d.]+)/);
  return Math.round((m ? Number(m[1]) : 1.4) * 90000);
}

// WebVTT + its one-entry playlist for an HLS subtitle rendition.
export function subtitleFiles(vttText, lang, pts, durationSec) {
  const clean = String(vttText).replace(/^﻿/, '').replace(/\r\n/g, '\n');
  if (!/^WEBVTT/.test(clean)) throw new Error('Subtitle files must be in WebVTT (.vtt) format');
  const vtt = clean.replace(/^WEBVTT[^\n]*\n(X-TIMESTAMP-MAP[^\n]*\n)?/, `WEBVTT\nX-TIMESTAMP-MAP=MPEGTS:${pts},LOCAL:00:00:00.000\n`);
  const dur = Math.ceil(durationSec);
  const m3u8 = `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:${dur}\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXTINF:${dur}.0,\n${lang}.vtt\n#EXT-X-ENDLIST\n`;
  return { vtt, m3u8 };
}

// Rewrites the subtitle part of a master playlist for the given list [{lang, label}].
export function patchMasterSubtitles(masterText, subs) {
  const lines = masterText.split('\n').filter((l) => !l.startsWith('#EXT-X-MEDIA:TYPE=SUBTITLES'));
  const media = subs.map((s) => `#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="${s.label.replace(/"/g, '')}",LANGUAGE="${s.lang}",AUTOSELECT=YES,DEFAULT=NO,URI="subs/${s.lang}.m3u8"`);
  const out = [];
  let inserted = false;
  for (let line of lines) {
    if (line.startsWith('#EXT-X-STREAM-INF')) {
      if (!inserted) {
        out.push(...media);
        inserted = true;
      }
      line = line.replace(/,SUBTITLES="[^"]*"/, '');
      if (subs.length && line.includes('RESOLUTION=')) line += ',SUBTITLES="subs"';
    }
    out.push(line);
  }
  return out.join('\n');
}

// Adds WebVTT subtitle renditions to a freshly transcoded folder. Returns the PTS offset.
export async function addSubtitles(outDir, subtitles, durationSec, firstVideoDir) {
  const pts = await firstPts(path.join(outDir, firstVideoDir, 'seg_0000.ts'));
  if (!subtitles.length) return pts;
  await fsp.mkdir(path.join(outDir, 'subs'), { recursive: true });
  for (const s of subtitles) {
    const files = subtitleFiles(await fsp.readFile(s.file, 'utf8'), s.lang, pts, durationSec);
    await fsp.writeFile(path.join(outDir, 'subs', `${s.lang}.vtt`), files.vtt);
    await fsp.writeFile(path.join(outDir, 'subs', `${s.lang}.m3u8`), files.m3u8);
  }
  const masterPath = path.join(outDir, 'master.m3u8');
  await fsp.writeFile(masterPath, patchMasterSubtitles(await fsp.readFile(masterPath, 'utf8'), subtitles));
  return pts;
}

export async function makePoster(input, outFile, durationSec) {
  await run(['-hide_banner', '-y', '-ss', String(Math.max(0, durationSec * 0.1).toFixed(2)), '-i', input, '-frames:v', '1', '-vf', 'scale=-2:720', '-q:v', '3', outFile]);
}

// Single-file MP4 (max 720p) for licences that allow offline viewing.
export async function makeDownload(input, outFile, info) {
  const h = Math.min(720, info.height - (info.height % 2));
  await run(['-hide_banner', '-y', '-i', input, '-map', '0:v:0', '-map', '0:a:0?', '-vf', `scale=-2:${h}`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', outFile]);
}

// WebP copies of an uploaded image at the given widths (skips widths larger than the source).
// Returns the widths that were written.
export async function makeWebpVariants(input, outBase, widths) {
  const info = await run(['-hide_banner', '-i', input, '-f', 'null', '-t', '0', '-']).catch((e) => e.message);
  const m = info.match(/Video: [^\n]*?(\d{2,5})x(\d{2,5})/);
  const srcW = m ? Number(m[1]) : Infinity;
  const done = [];
  let lastTarget = 0;
  for (const w of widths) {
    const target = Math.min(w, srcW);
    if (target === lastTarget) break; // already have a copy at the source width
    lastTarget = target;
    await run(['-hide_banner', '-y', '-i', input, '-vf', `scale=${target}:-2`, '-c:v', 'libwebp', '-quality', '80', '-compression_level', '4', `${outBase}-${w}.webp`]);
    done.push(w);
  }
  return done;
}
