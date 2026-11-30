import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play, Pause, RotateCcw, RotateCw, Volume2, Volume1, VolumeX, Maximize, Minimize, Settings,
  PictureInPicture2, Subtitles, SkipForward, Download, Loader2, AlertCircle, ArrowLeft,
} from 'lucide-react';
import SettingsMenu from './SettingsMenu';
import AdBreak from './AdBreak';
import { fetchAd, getAdConfig } from '../../services/adsService';
import {
  SEEK_STEP, formatTime, loadPrefs, qualityLabel, qualityOptions, sameLang, savePrefs, trackLabel,
} from './playerUtils';

const HIDE_AFTER_MS = 3000;
const NEXT_COUNTDOWN = 5;
const isHls = (src) => /\.m3u8(\?|$)/i.test(src || '');

/**
 * Samsang TV video player.
 * Features: HLS (hls.js / native Safari), quality 360p-1080p + Auto, speed, subtitles,
 * audio language, ±10s, volume, fullscreen, Picture-in-Picture, resume, keyboard
 * shortcuts, double-tap seek, auto-play next episode, licence-gated download, live mode.
 */
export default function VideoPlayer({
  src, title, subtitle, poster, startAt = 0, live = false, autoPlay = true,
  onSave, onEnded, next, downloadUrl, onBack, ads = false,
}) {
  const wrapRef = useRef(null);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const hideTimer = useRef(null);
  const lastTap = useRef({ t: 0, side: null });
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const nextRef = useRef(next);
  // ---- ad breaks (pre / mid / post-roll). Content waits while an ad plays.
  const [adBreak, setAdBreak] = useState(null); // { ad, then }
  const adActive = useRef(false);
  const holdForPreRoll = useRef(ads && !live);
  const adCfg = useRef({ enabled: false });
  const nextMidAt = useRef(Infinity);
  const startAd = useCallback(async (placement, then) => {
    const ad = await fetchAd(placement);
    if (!ad?.videoUrl) return then();
    adActive.current = true;
    videoRef.current?.pause();
    setAdBreak({ ad, then });
    return undefined;
  }, []);
  const endAd = useCallback(() => {
    const then = adBreak?.then;
    adActive.current = false;
    setAdBreak(null);
    then?.();
  }, [adBreak]);
  nextRef.current = next;
  const prefs = useRef(loadPrefs());

  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [waiting, setWaiting] = useState(true);
  const [error, setError] = useState('');
  const [volume, setVolume] = useState(prefs.current.volume);
  const [muted, setMuted] = useState(prefs.current.muted);
  const [rate, setRate] = useState(prefs.current.rate);
  const [levels, setLevels] = useState([]);
  const [manualLevel, setManualLevel] = useState(-1);
  const [playingLevel, setPlayingLevel] = useState(-1);
  const [subTracks, setSubTracks] = useState([]);
  const [subTrack, setSubTrack] = useState(-1);
  const [audioTracks, setAudioTracks] = useState([]);
  const [audioTrack, setAudioTrack] = useState(-1);
  const [fullscreen, setFullscreen] = useState(false);
  const [pip, setPip] = useState(false);
  const [showUI, setShowUI] = useState(true);
  const [menu, setMenu] = useState(null); // null | 'main' | 'quality' | ...
  const [flash, setFlash] = useState(null); // centre feedback icon
  const [hover, setHover] = useState(null); // seek-bar hover { x, time }
  const [countdown, setCountdown] = useState(null);
  const [ended, setEnded] = useState(false);

  // --------------------------------------------------------------- source loading
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return undefined;
    setError('');
    setWaiting(true);
    setEnded(false);
    setCountdown(null);
    setLevels([]);
    setSubTracks([]);
    setAudioTracks([]);
    setManualLevel(-1);
    let cancelled = false;
    let hls;

    const applySubtitlePref = (tracks, setter) => {
      const want = prefs.current.subLang;
      const match = want ? tracks.find((t) => sameLang(t.lang, want)) : null;
      setter(match ? match.id : -1);
    };

    let detachNative = null;
    const playNative = () => {
      // MP4 files, or native HLS (iPhone without Media Source Extensions)
      video.src = src;
      const onTracks = () => {
        const tt = [...video.textTracks].filter((t) => t.kind === 'subtitles' || t.kind === 'captions')
          .map((t, id) => ({ id, lang: t.language, label: trackLabel({ name: t.label, lang: t.language }) }));
        setSubTracks(tt);
        applySubtitlePref(tt, (id) => {
          [...video.textTracks].forEach((t, i) => { t.mode = i === id ? 'showing' : 'disabled'; });
          setSubTrack(id);
        });
        const at = video.audioTracks ? [...video.audioTracks].map((t, id) => ({ id, lang: t.language, label: trackLabel({ name: t.label, lang: t.language }) })) : [];
        setAudioTracks(at);
        setAudioTrack(video.audioTracks ? [...video.audioTracks].findIndex((t) => t.enabled) : -1);
      };
      video.addEventListener('loadedmetadata', onTracks);
      detachNative = () => {
        video.removeEventListener('loadedmetadata', onTracks);
        video.removeAttribute('src');
        video.load();
      };
    };

    if (!isHls(src)) {
      playNative();
      return () => detachNative?.();
    }

    // Prefer hls.js (full quality / audio / subtitle control); native HLS only as fallback
    import('hls.js').then(({ default: Hls }) => {
      if (cancelled) return;
      if (!Hls.isSupported()) {
        if (video.canPlayType('application/vnd.apple.mpegurl')) playNative();
        else setError('This browser does not support video streaming (HLS). Please use Chrome, Edge, Firefox or Safari.');
        return;
      }
      hls = new Hls({ capLevelToPlayerSize: true, startLevel: -1, ...(live ? { liveSyncDurationCount: 3 } : {}) });
      hlsRef.current = hls;
      let recovered = false;

      hls.on(Hls.Events.MANIFEST_PARSED, (_, d) => setLevels(d.levels.map((l) => ({ height: l.height, width: l.width, bitrate: l.bitrate }))));
      hls.on(Hls.Events.LEVEL_SWITCHED, (_, d) => setPlayingLevel(d.level));
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_, d) => {
        const tracks = d.audioTracks.map((t, id) => ({ id, lang: t.lang, label: trackLabel(t) }));
        setAudioTracks(tracks);
        const want = tracks.find((t) => sameLang(t.lang, prefs.current.audioLang));
        if (want && want.id !== hls.audioTrack) hls.audioTrack = want.id;
        setAudioTrack(hls.audioTrack);
      });
      hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, (_, d) => setAudioTrack(d.id));
      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_, d) => {
        const tracks = d.subtitleTracks.map((t, id) => ({ id, lang: t.lang, label: trackLabel(t) }));
        setSubTracks(tracks);
        applySubtitlePref(tracks, (id) => {
          hls.subtitleTrack = id;
          hls.subtitleDisplay = id !== -1;
          setSubTrack(id);
        });
      });
      hls.on(Hls.Events.SUBTITLE_TRACK_SWITCH, (_, d) => setSubTrack(d.id));
      hls.on(Hls.Events.ERROR, (_, d) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true;
          hls.recoverMediaError();
        } else if (d.type === Hls.ErrorTypes.NETWORK_ERROR && !recovered) {
          recovered = true;
          hls.startLoad();
        } else {
          setError(live ? 'This channel is not available right now. Please try again later.' : 'The video could not be loaded. Check your connection and refresh the page.');
          setWaiting(false);
        }
      });
      hls.loadSource(src);
      hls.attachMedia(video);
    });

    return () => {
      cancelled = true;
      hls?.destroy();
      hlsRef.current = null;
      detachNative?.();
    };
  }, [src, live]);

  useEffect(() => {
    if (!ads || live) return undefined;
    let alive = true;
    holdForPreRoll.current = true;
    getAdConfig().then(async (cfg) => {
      if (!alive) return;
      adCfg.current = cfg;
      const interval = (cfg.midRollIntervalMin || 20) * 60;
      nextMidAt.current = cfg.midRoll ? Math.max(interval, (startAt || 0) + interval) : Infinity;
      const play = () => {
        holdForPreRoll.current = false;
        const v = videoRef.current;
        if (autoPlay && v && v.readyState >= 1) v.play().catch(() => {});
      };
      if (cfg.preRoll) await startAd('pre-roll', play);
      else play();
    });
    return () => {
      alive = false;
    };
  }, [src, ads, live]); // eslint-disable-line react-hooks/exhaustive-deps

  // --------------------------------------------------------------- media events
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return undefined;
    v.volume = prefs.current.volume;
    v.muted = prefs.current.muted;
    v.playbackRate = prefs.current.rate;

    const save = () => !live && v.duration && onSaveRef.current?.(v.currentTime, v.duration);
    const on = {
      play: () => { setPlaying(true); setEnded(false); },
      pause: () => { setPlaying(false); save(); },
      seeked: () => v.paused && save(), // seeking while paused should still be remembered
      timeupdate: () => {
        setTime(v.currentTime);
        // mid-roll: once per interval boundary; seeking far ahead triggers at most one ad
        if (!adActive.current && v.currentTime >= nextMidAt.current && v.duration - v.currentTime > 60) {
          const interval = (adCfg.current.midRollIntervalMin || 20) * 60;
          nextMidAt.current = (Math.floor(v.currentTime / interval) + 1) * interval;
          startAd('mid-roll', () => v.play().catch(() => {}));
        }
      },
      durationchange: () => setDuration(v.duration),
      progress: () => v.buffered.length && setBuffered(v.buffered.end(v.buffered.length - 1)),
      waiting: () => setWaiting(true),
      playing: () => setWaiting(false),
      canplay: () => setWaiting(false),
      volumechange: () => { setVolume(v.volume); setMuted(v.muted); savePrefs({ volume: v.volume, muted: v.muted }); },
      ratechange: () => { setRate(v.playbackRate); savePrefs({ rate: v.playbackRate }); },
      enterpictureinpicture: () => setPip(true),
      leavepictureinpicture: () => setPip(false),
      ended: () => {
        setPlaying(false);
        save();
        const finish = () => { setEnded(true); onEndedRef.current?.(); };
        if (adCfg.current.postRoll && !adActive.current) startAd('post-roll', finish);
        else finish();
      },
      loadedmetadata: () => {
        setDuration(v.duration);
        if (!live && startAt > 5 && startAt < v.duration * 0.95) v.currentTime = startAt;
        if (autoPlay && !holdForPreRoll.current && !adActive.current) v.play().catch(() => setWaiting(false)); // autoplay can be blocked until user taps
      },
      error: () => !hlsRef.current && v.error && setError('The video could not be played.'),
    };
    Object.entries(on).forEach(([e, fn]) => v.addEventListener(e, fn));
    const tick = setInterval(() => !v.paused && save(), 5000);
    return () => {
      clearInterval(tick);
      save();
      Object.entries(on).forEach(([e, fn]) => v.removeEventListener(e, fn));
    };
  }, [src, live, startAt, autoPlay]);

  // --------------------------------------------------------------- next-episode countdown
  useEffect(() => {
    if (ended && nextRef.current) setCountdown(NEXT_COUNTDOWN);
  }, [ended]);
  useEffect(() => {
    if (countdown == null) return undefined;
    if (countdown <= 0) {
      setCountdown(null);
      nextRef.current?.onPlay();
      return undefined;
    }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  // --------------------------------------------------------------- actions
  const showFlash = (icon) => {
    setFlash({ icon, id: Date.now() });
  };
  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v || adActive.current) return;
    if (v.paused || v.ended) {
      v.play().catch(() => {});
      showFlash('play');
    } else {
      v.pause();
      showFlash('pause');
    }
  }, []);
  const seekBy = useCallback((delta) => {
    const v = videoRef.current;
    if (!v || live || !v.duration) return;
    v.currentTime = Math.min(Math.max(0, v.currentTime + delta), v.duration - 0.1);
    showFlash(delta > 0 ? 'fwd' : 'back');
  }, [live]);
  const seekTo = (t) => {
    const v = videoRef.current;
    if (v && Number.isFinite(t)) v.currentTime = t;
  };
  const setVol = useCallback((val) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = Math.min(1, Math.max(0, val));
    v.muted = v.volume === 0;
  }, []);
  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 0.5;
  }, []);
  const toggleFullscreen = useCallback(() => {
    const el = wrapRef.current;
    const v = videoRef.current;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else if (el?.requestFullscreen) el.requestFullscreen().catch(() => {});
    else v?.webkitEnterFullscreen?.(); // iOS Safari
  }, []);
  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v?.requestPictureInPicture();
    } catch { /* not allowed */ }
  }, []);
  const setQuality = (index) => {
    const hls = hlsRef.current;
    if (hls) hls.currentLevel = index; // -1 = auto
    setManualLevel(index);
    setMenu(null);
  };
  const setSpeed = (s) => {
    if (videoRef.current) videoRef.current.playbackRate = s;
    setMenu(null);
  };
  const setSubtitle = useCallback((id) => {
    const hls = hlsRef.current;
    const v = videoRef.current;
    if (hls) {
      hls.subtitleTrack = id;
      hls.subtitleDisplay = id !== -1;
    } else if (v) {
      [...v.textTracks].forEach((t, i) => { t.mode = i === id ? 'showing' : 'disabled'; });
    }
    setSubTrack(id);
    savePrefs({ subLang: id === -1 ? null : subTracks.find((t) => t.id === id)?.lang ?? null });
    setMenu(null);
  }, [subTracks]);
  const setAudio = (id) => {
    const hls = hlsRef.current;
    const v = videoRef.current;
    if (hls) hls.audioTrack = id;
    else if (v?.audioTracks) [...v.audioTracks].forEach((t, i) => { t.enabled = i === id; });
    setAudioTrack(id);
    savePrefs({ audioLang: audioTracks.find((t) => t.id === id)?.lang ?? null });
    setMenu(null);
  };
  const toggleSubtitles = useCallback(() => {
    if (!subTracks.length) return;
    if (subTrack !== -1) setSubtitle(-1);
    else setSubtitle((subTracks.find((t) => sameLang(t.lang, prefs.current.subLang)) ?? subTracks[0]).id);
  }, [subTracks, subTrack, setSubtitle]);

  // --------------------------------------------------------------- auto-hide controls
  const poke = useCallback(() => {
    setShowUI(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!videoRef.current?.paused) setShowUI(false);
    }, HIDE_AFTER_MS);
  }, []);
  useEffect(() => {
    if (!playing || menu) {
      setShowUI(true);
      clearTimeout(hideTimer.current);
    } else poke();
  }, [playing, menu, poke]);
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  useEffect(() => {
    if (!flash) return undefined;
    const t = setTimeout(() => setFlash(null), 600);
    return () => clearTimeout(t);
  }, [flash]);

  // --------------------------------------------------------------- keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      if (adActive.current) return; // no seeking / play-pause while an ad runs
      const tag = e.target.tagName;
      if (e.altKey || e.ctrlKey || e.metaKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.target.isContentEditable) return;
      const k = e.key.toLowerCase();
      const v = videoRef.current;
      const map = {
        ' ': togglePlay, k: togglePlay,
        arrowleft: () => seekBy(-SEEK_STEP), j: () => seekBy(-SEEK_STEP),
        arrowright: () => seekBy(SEEK_STEP), l: () => seekBy(SEEK_STEP),
        arrowup: () => v && setVol(v.volume + 0.1), arrowdown: () => v && setVol(v.volume - 0.1),
        m: toggleMute, f: toggleFullscreen, c: toggleSubtitles, i: togglePip,
        escape: () => setMenu(null),
      };
      if (map[k]) {
        if (k === ' ' && tag === 'BUTTON') return; // let the focused button handle Space
        e.preventDefault();
        map[k]();
        poke();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, seekBy, setVol, toggleMute, toggleFullscreen, toggleSubtitles, togglePip, poke]);

  // --------------------------------------------------------------- touch: tap / double-tap
  const onSurfacePointer = (e) => {
    if (menu) {
      setMenu(null);
      return;
    }
    if (e.pointerType === 'mouse') {
      togglePlay();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const side = e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
    const now = Date.now();
    if (now - lastTap.current.t < 300 && lastTap.current.side === side) {
      seekBy(side === 'left' ? -SEEK_STEP : SEEK_STEP);
      lastTap.current = { t: 0, side: null };
    } else {
      lastTap.current = { t: now, side };
      if (showUI) setShowUI(false);
      else poke();
    }
  };

  // --------------------------------------------------------------- seek bar
  const barRef = useRef(null);
  const dragging = useRef(false);
  const ratioAt = (clientX) => {
    const r = barRef.current.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width));
  };
  const onBarDown = (e) => {
    if (!duration) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekTo(ratioAt(e.clientX) * duration);
  };
  const onBarMove = (e) => {
    if (!duration) return;
    const ratio = ratioAt(e.clientX);
    setHover({ x: ratio * 100, time: ratio * duration });
    if (dragging.current) seekTo(ratio * duration);
  };
  const onBarUp = () => { dragging.current = false; };

  // --------------------------------------------------------------- render
  const qOpts = qualityOptions(levels);
  const autoLabel = playingLevel >= 0 && levels[playingLevel] ? qualityLabel(levels[playingLevel]) : '';
  const quality = {
    options: qOpts,
    manual: manualLevel,
    autoLabel,
    currentLabel: manualLevel === -1 ? `Auto${autoLabel ? ` (${autoLabel})` : ''}` : qOpts.find((q) => q.index === manualLevel)?.label,
    set: setQuality,
  };
  const subs = { tracks: subTracks, current: subTrack, currentLabel: subTrack === -1 ? 'Off' : subTracks.find((t) => t.id === subTrack)?.label, set: setSubtitle };
  const audio = { tracks: audioTracks, current: audioTrack, currentLabel: audioTracks.find((t) => t.id === audioTrack)?.label ?? '-', set: setAudio };
  const VolIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const pct = (n) => (duration ? `${Math.min(100, (n / duration) * 100)}%` : '0%');
  const btn = 'rounded-full p-2 text-white transition hover:bg-white/15 focus-visible:bg-white/15';
  const uiVisible = showUI || !playing || !!menu;

  return (
    <div
      ref={wrapRef}
      className={`group/player stv-player relative aspect-video w-full select-none overflow-hidden bg-black ${uiVisible ? 'controls-on' : 'cursor-none'} ${fullscreen ? 'h-full' : ''}`}
      onPointerMove={poke}
      data-testid="video-player"
    >
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video ref={videoRef} poster={poster} playsInline className="absolute inset-0 h-full w-full bg-black object-contain" />

      {/* click / tap surface */}
      <div className="absolute inset-0" onPointerUp={onSurfacePointer} onDoubleClick={(e) => e.pointerType !== 'touch' && toggleFullscreen()} />

      {/* loading / error / feedback */}
      {waiting && !error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><Loader2 size={52} className="animate-spin text-white/90" /></div>
      )}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 px-6 text-center">
          <AlertCircle size={40} className="text-red-400" />
          <p className="max-w-md text-sm text-slate-200">{error}</p>
        </div>
      )}
      {flash && (
        <div key={flash.id} className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="modal-pop flex items-center gap-1 rounded-full bg-black/60 p-4 text-white">
            {flash.icon === 'play' && <Play size={36} fill="currentColor" />}
            {flash.icon === 'pause' && <Pause size={36} fill="currentColor" />}
            {flash.icon === 'back' && <><RotateCcw size={30} /><span className="text-sm font-bold">10</span></>}
            {flash.icon === 'fwd' && <><span className="text-sm font-bold">10</span><RotateCw size={30} /></>}
          </span>
        </div>
      )}

      {adBreak && <AdBreak key={adBreak.ad.id + adBreak.ad.placement} ad={adBreak.ad} onDone={endAd} />}

      {/* next episode card */}
      {countdown != null && next && (
        <div className="absolute bottom-24 right-4 z-20 w-72 rounded-xl bg-ink-900/95 p-4 shadow-2xl ring-1 ring-white/10">
          <p className="text-xs text-slate-400">Next episode in {countdown}s</p>
          <p className="mt-1 line-clamp-2 font-semibold text-white">{next.label}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => { setCountdown(null); next.onPlay(); }} className="rounded-md bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-600">Play now</button>
            <button type="button" onClick={() => setCountdown(null)} className="rounded-md bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20">Cancel</button>
          </div>
        </div>
      )}

      {/* top bar */}
      <div className={`absolute inset-x-0 top-0 z-10 flex items-center gap-3 bg-gradient-to-b from-black/80 to-transparent px-3 pb-10 pt-3 transition-opacity sm:px-5 ${uiVisible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Back" className={btn}><ArrowLeft size={22} /></button>
        )}
        <div className="min-w-0">
          <p className="truncate font-display text-base font-bold text-white sm:text-lg">{title}</p>
          {subtitle && <p className="truncate text-xs text-slate-300 sm:text-sm">{subtitle}</p>}
        </div>
        {live && <span className="ml-auto inline-flex items-center gap-1.5 rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> LIVE</span>}
      </div>

      {/* settings menu */}
      {menu && (
        <div className="absolute bottom-20 right-3 z-30 max-h-[70%] w-64 overflow-y-auto rounded-xl bg-ink-900/95 p-1.5 shadow-2xl ring-1 ring-white/10 backdrop-blur">
          <SettingsMenu view={menu} setView={setMenu} quality={quality} speed={{ value: rate, set: setSpeed }} subtitles={subs} audio={audio} />
        </div>
      )}

      {/* bottom controls */}
      <div className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-3 pb-2 pt-12 transition-opacity sm:px-5 ${uiVisible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
        {!live && (
          <div
            ref={barRef}
            role="slider"
            tabIndex={0}
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration) || 0}
            aria-valuenow={Math.round(time)}
            aria-valuetext={`${formatTime(time)} of ${formatTime(duration)}`}
            className="group/bar relative flex h-5 cursor-pointer touch-none items-center"
            onPointerDown={onBarDown}
            onPointerMove={onBarMove}
            onPointerUp={onBarUp}
            onPointerLeave={() => setHover(null)}
          >
            <div className="relative h-1 w-full rounded-full bg-white/25 transition-all group-hover/bar:h-1.5">
              <div className="absolute inset-y-0 left-0 rounded-full bg-white/40" style={{ width: pct(buffered) }} />
              <div className="absolute inset-y-0 left-0 rounded-full bg-brand-500" style={{ width: pct(time) }} />
              <div className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-400 opacity-0 shadow transition group-hover/bar:opacity-100" style={{ left: pct(time) }} />
            </div>
            {hover && (
              <span className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-black/80 px-1.5 py-0.5 text-xs text-white" style={{ left: `${hover.x}%` }}>
                {formatTime(hover.time)}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-0.5 sm:gap-1">
          <button type="button" onClick={togglePlay} aria-label={playing ? 'Pause (k)' : 'Play (k)'} title={playing ? 'Pause (k)' : 'Play (k)'} className={btn}>
            {playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
          </button>
          {!live && (
            <>
              <button type="button" onClick={() => seekBy(-SEEK_STEP)} aria-label="10 seconds back (j)" title="10s peeche (j)" className={btn}><RotateCcw size={22} /></button>
              <button type="button" onClick={() => seekBy(SEEK_STEP)} aria-label="10 seconds forward (l)" title="10s aage (l)" className={btn}><RotateCw size={22} /></button>
            </>
          )}
          <div className="group/vol flex items-center">
            <button type="button" onClick={toggleMute} aria-label={muted ? 'Unmute (m)' : 'Mute (m)'} title="Mute (m)" className={btn}><VolIcon size={22} /></button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => setVol(Number(e.target.value))}
              aria-label="Volume"
              className="hidden h-1 w-0 cursor-pointer opacity-0 accent-brand-500 transition-all group-hover/vol:w-20 group-hover/vol:opacity-100 focus:w-20 focus:opacity-100 sm:block"
            />
          </div>
          {!live && (
            <span className="ml-1 whitespace-nowrap text-xs tabular-nums text-slate-200 sm:text-sm">
              {formatTime(time)} / {formatTime(duration)}
            </span>
          )}

          <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
            {next && (
              <button type="button" onClick={next.onPlay} aria-label="Next episode" title="Next episode" className={`${btn} hidden sm:inline-flex`}><SkipForward size={22} /></button>
            )}
            {downloadUrl && (
              <a href={downloadUrl} download aria-label="Download" title="Download (licence allows offline)" className={btn}><Download size={22} /></a>
            )}
            {subTracks.length > 0 && (
              <button type="button" onClick={toggleSubtitles} aria-label="Subtitles (c)" aria-pressed={subTrack !== -1} title="Subtitles (c)" className={`${btn} ${subTrack !== -1 ? 'text-brand-300' : ''}`}>
                <Subtitles size={22} />
              </button>
            )}
            <button type="button" onClick={() => setMenu((m) => (m ? null : 'main'))} aria-label="Settings" aria-expanded={!!menu} title="Settings" className={btn}>
              <Settings size={22} className={menu ? 'rotate-45 transition' : 'transition'} />
            </button>
            {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
              <button type="button" onClick={togglePip} aria-label="Picture in picture (i)" aria-pressed={pip} title="Picture-in-Picture (i)" className={btn}><PictureInPicture2 size={22} /></button>
            )}
            <button type="button" onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit full screen (f)' : 'Full screen (f)'} title="Full screen (f)" className={btn}>
              {fullscreen ? <Minimize size={22} /> : <Maximize size={22} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
