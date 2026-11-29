import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Video } from '../models/Video.js';
import { storage } from './storage.service.js';
import { addSubtitles, finalizeMaster, langName, makeDownload, makePoster, probe, transcodeHls } from './ffmpeg.service.js';

/**
 * Full pipeline: probe → HLS ladder (360p-1080p) → subtitles → poster → optional MP4
 * download → upload to storage (local or S3/R2). Progress and status are saved on the
 * Video document so the Admin panel (Phase 7) can show "Video Processing Status".
 *
 * opts: { key, title, subtitles: [{lang, label, file}], audioNames: {hin: 'Hindi'}, downloadable, license, createdBy }
 */
export async function processVideo(input, opts) {
  const prefix = `videos/${opts.key}`;
  const video = await Video.findOneAndUpdate(
    { key: opts.key },
    {
      $set: {
        title: opts.title, status: 'processing', progress: 0, error: null, prefix, storage: storage.name,
        downloadable: !!opts.downloadable, license: opts.license ?? '', createdBy: opts.createdBy,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  const work = await fsp.mkdtemp(path.join(os.tmpdir(), 'stv-'));
  let lastSaved = 0;
  const setProgress = async (p) => {
    const pct = Math.round(p);
    if (pct - lastSaved < 5 && pct < 100) return;
    lastSaved = pct;
    await Video.updateOne({ _id: video._id }, { progress: pct });
  };

  try {
    const info = await probe(input);
    const ladder = await transcodeHls(input, work, info, (f) => setProgress(f * 85));
    await finalizeMaster(work, info.audioLangs, opts.audioNames);
    const ptsOffset = await addSubtitles(work, opts.subtitles ?? [], info.durationSec, `${ladder[0].height}p`);
    await makePoster(input, path.join(work, 'poster.jpg'), info.durationSec);
    if (opts.downloadable) await makeDownload(input, path.join(work, 'download.mp4'), info);
    await setProgress(92);

    const sizeBytes = await storage.putDir(work, prefix);

    Object.assign(video, {
      status: 'ready',
      progress: 100,
      durationSec: Math.round(info.durationSec),
      sourceHeight: info.height,
      renditions: ladder.map((r) => ({ height: r.height, bitrateKbps: r.bitrateKbps })),
      audioTracks: info.audioLangs.map((lang) => ({ lang, name: opts.audioNames?.[lang] ?? langName(lang) })),
      subtitles: (opts.subtitles ?? []).map((s) => ({ lang: s.lang, label: s.label })),
      hasPoster: true,
      ptsOffset,
      sizeBytes,
      processedAt: new Date(),
    });
    await video.save();
    return video;
  } catch (err) {
    await Video.updateOne({ _id: video._id }, { status: 'failed', error: err.message.slice(0, 1000) });
    throw err;
  } finally {
    await fsp.rm(work, { recursive: true, force: true });
  }
}
