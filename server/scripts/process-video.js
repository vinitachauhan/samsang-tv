// Transcode a video file to HLS and register it.
//
//   npm run video:process -w server -- --input movie.mp4 --key big-buck-bunny --title "Big Buck Bunny" \
//     [--sub "hi:Hindi:subs/hi.vtt" --sub "en:English:subs/en.vtt"] [--downloadable] [--license "CC BY 3.0"]
//
// Admins will do the same from the Admin panel upload screen in Phase 7.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { processVideo } from '../services/video.service.js';

const { values } = parseArgs({
  options: {
    input: { type: 'string' },
    key: { type: 'string' },
    title: { type: 'string' },
    sub: { type: 'string', multiple: true, default: [] },
    downloadable: { type: 'boolean', default: false },
    license: { type: 'string', default: '' },
  },
});

if (!values.input || !values.key) {
  console.error('Usage: --input <file> --key <slug> [--title "..."] [--sub "lang:Label:file.vtt"] [--downloadable] [--license "..."]');
  process.exit(1);
}
const input = path.resolve(values.input);
if (!fs.existsSync(input)) {
  console.error(`File not found: ${input}`);
  process.exit(1);
}

const subtitles = values.sub.map((s) => {
  const [lang, label, ...file] = s.split(':');
  const filePath = path.resolve(file.join(':'));
  if (!lang || !label || !fs.existsSync(filePath)) throw new Error(`Bad --sub "${s}" (expected lang:Label:path.vtt)`);
  return { lang, label, file: filePath };
});

if (!(await connectDB())) process.exit(1);
console.log(`[video] Processing ${path.basename(input)} → ${values.key}`);
const started = Date.now();
const timer = setInterval(async () => {
  const v = await mongoose.model('Video').findOne({ key: values.key }).lean();
  if (v) process.stdout.write(`\r[video] ${v.status} ${v.progress}%   `);
}, 2000);

try {
  const video = await processVideo(input, {
    key: values.key,
    title: values.title || values.key,
    subtitles,
    downloadable: values.downloadable,
    license: values.license,
  });
  clearInterval(timer);
  console.log(`\n[video] Ready in ${((Date.now() - started) / 1000).toFixed(1)}s: ${video.renditions.map((r) => `${r.height}p`).join(', ')}`
    + ` | audio: ${video.audioTracks.map((a) => a.name).join(', ') || 'none'} | subs: ${video.subtitles.map((s) => s.label).join(', ') || 'none'}`
    + ` | ${(video.sizeBytes / 1e6).toFixed(1)} MB`);
} catch (err) {
  clearInterval(timer);
  console.error(`\n[video] Failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
