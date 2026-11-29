import fsp from 'node:fs/promises';
import { Video } from '../models/Video.js';
import { processVideo } from './video.service.js';

// In-process FIFO queue: one FFmpeg job at a time so uploads can't overload the server.
// Progress / status live on the Video document (Admin → Videos shows them live).
// For heavy production use, move this to a worker (BullMQ + Redis) on a separate machine.
const jobs = [];
let running = false;

async function runNext() {
  if (running || !jobs.length) return;
  running = true;
  const job = jobs.shift();
  try {
    await processVideo(job.input, job.opts);
    console.log(`[video-queue] ready: ${job.opts.key}`);
  } catch (err) {
    console.error(`[video-queue] failed: ${job.opts.key} - ${err.message}`);
  } finally {
    await Promise.all([job.input, ...(job.opts.subtitles ?? []).map((s) => s.file)].map((f) => fsp.rm(f, { force: true })));
    running = false;
    setImmediate(runNext);
  }
}

export async function enqueueVideo(input, opts) {
  await Video.findOneAndUpdate(
    { key: opts.key },
    { $set: { title: opts.title, status: 'queued', progress: 0, error: null, prefix: `videos/${opts.key}`, downloadable: !!opts.downloadable, license: opts.license ?? '', createdBy: opts.createdBy } },
    { upsert: true, setDefaultsOnInsert: true },
  );
  jobs.push({ input, opts });
  setImmediate(runNext);
  return jobs.length + (running ? 1 : 0);
}

export const queueLength = () => jobs.length + (running ? 1 : 0);

// Jobs don't survive a restart: mark anything left mid-way as failed so admins can re-upload.
export async function failInterruptedJobs() {
  const r = await Video.updateMany({ status: { $in: ['queued', 'processing'] } }, { status: 'failed', error: 'Processing stopped because the server restarted. Please upload the video again.' });
  if (r.modifiedCount) console.warn(`[video-queue] ${r.modifiedCount} interrupted job(s) marked failed`);
}
