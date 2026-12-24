'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatClockSeconds, UiLang } from '@/lib/types';
import { triggerDownload } from '@/lib/mediaClient';

export interface WaveformSceneSlot {
  panelNumber: 1 | 2 | 3 | 4;
  durationSeconds: number;
  startSec: number;
  endSec: number;
  timeRange: string;
  voiceoverBm: string;
  voiceoverEn: string;
}

interface VoiceoverWaveformPlayerProps {
  ttsBmUrl: string | null;
  ttsEnUrl: string | null;
  bgmAudioUrl: string | null;
  scenes: WaveformSceneSlot[];
  totalSeconds: number;
  lang: UiLang;
  onSynthesizeRequested?: (targetLang: 'bm' | 'en') => void;
  synthesizingBm?: boolean;
  synthesizingEn?: boolean;
}

const BAR_COUNT = 88;
const SPEEDS = [0.85, 1, 1.15, 1.25] as const;

function buildScriptCadenceEnvelope(scenes: WaveformSceneSlot[], activeTrack: 'bm' | 'en'): number[] {
  const totalDur = Math.max(
    1,
    scenes.reduce((sum, s) => sum + Math.max(1, s.durationSeconds), 0)
  );
  const bars: number[] = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    const t = ((i + 0.5) / BAR_COUNT) * totalDur;
    const slot =
      scenes.find((s) => t >= s.startSec && t < s.endSec) ?? scenes[scenes.length - 1];
    const text = (activeTrack === 'bm' ? slot?.voiceoverBm : slot?.voiceoverEn) ?? '';
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const density = Math.min(1, words / Math.max(4, (slot?.durationSeconds ?? 9) * 2.6));
    const localProgress = slot
      ? (t - slot.startSec) / Math.max(1, slot.durationSeconds)
      : 0.5;
    // Gentle speech phrase contour with short pauses near scene boundaries
    const edgeFade =
      localProgress < 0.06 || localProgress > 0.94 ? 0.25 : 1;
    const phraseWave = 0.55 + 0.45 * Math.abs(Math.sin(i * 0.63 + (slot?.panelNumber ?? 1) * 1.3));
    const amp = Math.max(0.12, Math.min(0.95, (0.22 + density * 0.72) * phraseWave * edgeFade));
    bars.push(Number(amp.toFixed(3)));
  }
  return bars;
}

async function decodeWaveformPeaks(audioUrl: string, barCount: number): Promise<number[]> {
  const response = await fetch(audioUrl);
  const arrayBuffer = await response.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channelData = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
    const rawPeaks: number[] = [];
    let maxPeak = 0.001;

    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(channelData.length, start + blockSize);
      let sumSq = 0;
      let peak = 0;
      for (let j = start; j < end; j++) {
        const abs = Math.abs(channelData[j]);
        if (abs > peak) peak = abs;
        sumSq += abs * abs;
      }
      const rms = Math.sqrt(sumSq / Math.max(1, end - start));
      // Blend RMS and peak for a natural vocal envelope
      const blended = rms * 0.65 + peak * 0.35;
      if (blended > maxPeak) maxPeak = blended;
      rawPeaks.push(blended);
    }

    return rawPeaks.map((v) => Math.max(0.08, Math.min(1, v / maxPeak)));
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function VoiceoverWaveformPlayer({
  ttsBmUrl,
  ttsEnUrl,
  bgmAudioUrl,
  scenes,
  totalSeconds,
  lang,
  onSynthesizeRequested,
  synthesizingBm = false,
  synthesizingEn = false,
}: VoiceoverWaveformPlayerProps) {
  const [selectedTrack, setSelectedTrack] = useState<'bm' | 'en'>(() => {
    if (lang === 'bm' && ttsBmUrl) return 'bm';
    if (lang === 'en' && ttsEnUrl) return 'en';
    if (ttsBmUrl) return 'bm';
    if (ttsEnUrl) return 'en';
    return lang;
  });

  // Resolve effective active URL cleanly (auto-fall back if only one language is synthesized)
  const activeTrack: 'bm' | 'en' =
    selectedTrack === 'bm'
      ? ttsBmUrl || !ttsEnUrl
        ? 'bm'
        : 'en'
      : ttsEnUrl || !ttsBmUrl
        ? 'en'
        : 'bm';
  const activeUrl = activeTrack === 'bm' ? ttsBmUrl : ttsEnUrl;

  const [decodedPeaks, setDecodedPeaks] = useState<{ url: string; peaks: number[] } | null>(null);
  const [decodingUrl, setDecodingUrl] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [muted, setMuted] = useState(false);
  const [layerBgm, setLayerBgm] = useState(true);
  const [bgmVolume, setBgmVolume] = useState(0.22);

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoverProgress, setHoverProgress] = useState<number | null>(null);

  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const waveformBoxRef = useRef<HTMLDivElement | null>(null);

  // Decode real acoustic peaks whenever activeUrl changes
  useEffect(() => {
    if (!activeUrl) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setDecodingUrl(activeUrl);
        setIsPlaying(false);
        setCurrentTime(0);
      }
    });

    decodeWaveformPeaks(activeUrl, BAR_COUNT)
      .then((peaks) => {
        if (!cancelled) {
          setDecodedPeaks({ url: activeUrl, peaks });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDecodedPeaks(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDecodingUrl((curr) => (curr === activeUrl ? null : curr));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeUrl]);

  // Smooth rAF playhead sync while playing
  useEffect(() => {
    if (!isPlaying) return;
    let frameId = 0;
    const tick = () => {
      const el = voiceAudioRef.current;
      if (el) {
        setCurrentTime(el.currentTime);
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [isPlaying]);

  const fallbackBars = useMemo(
    () => buildScriptCadenceEnvelope(scenes, activeTrack),
    [scenes, activeTrack]
  );

  const bars =
    activeUrl && decodedPeaks?.url === activeUrl ? decodedPeaks.peaks : fallbackBars;
  const hasRealAudio = Boolean(activeUrl);
  const isDecoding = Boolean(activeUrl && decodingUrl === activeUrl);

  const effectiveDuration = audioDuration > 0 ? audioDuration : Math.max(1, totalSeconds);
  const progress = effectiveDuration > 0 ? Math.min(1, currentTime / effectiveDuration) : 0;

  // Map current playback progress onto the 4-scene campaign storyboard
  const mappedStoryboardSec = progress * Math.max(1, totalSeconds);
  const activeScene = useMemo(() => {
    return (
      scenes.find((s) => mappedStoryboardSec >= s.startSec && mappedStoryboardSec < s.endSec) ??
      scenes[scenes.length - 1] ??
      null
    );
  }, [scenes, mappedStoryboardSec]);

  function syncBgmToPlayhead(targetSec: number, shouldPlay: boolean) {
    const bgm = bgmAudioRef.current;
    if (!bgm || !bgmAudioUrl) return;
    if (!layerBgm) {
      bgm.pause();
      return;
    }
    bgm.volume = muted ? 0 : bgmVolume;
    if (bgm.duration && Number.isFinite(bgm.duration) && bgm.duration > 0) {
      bgm.currentTime = targetSec % bgm.duration;
    }
    if (shouldPlay) {
      void bgm.play().catch(() => {});
    } else {
      bgm.pause();
    }
  }

  function handleTogglePlay() {
    const el = voiceAudioRef.current;
    if (!el || !activeUrl) return;
    if (isPlaying) {
      el.pause();
      bgmAudioRef.current?.pause();
      setIsPlaying(false);
    } else {
      el.playbackRate = playbackRate;
      el.muted = muted;
      if (el.duration && el.currentTime >= el.duration - 0.05) {
        el.currentTime = 0;
        setCurrentTime(0);
      }
      void el.play().then(() => {
        setIsPlaying(true);
        syncBgmToPlayhead(el.currentTime, true);
      }).catch(() => {});
    }
  }

  function seekToRatio(ratio: number) {
    const clamped = Math.max(0, Math.min(1, ratio));
    const el = voiceAudioRef.current;
    const dur = el?.duration && Number.isFinite(el.duration) ? el.duration : effectiveDuration;
    const nextSec = clamped * dur;
    setCurrentTime(nextSec);
    if (el && activeUrl) {
      el.currentTime = nextSec;
      syncBgmToPlayhead(nextSec, isPlaying);
    }
  }

  function handleSkip(deltaSec: number) {
    const el = voiceAudioRef.current;
    const dur = el?.duration && Number.isFinite(el.duration) ? el.duration : effectiveDuration;
    const nextSec = Math.max(0, Math.min(dur, currentTime + deltaSec));
    setCurrentTime(nextSec);
    if (el && activeUrl) {
      el.currentTime = nextSec;
      syncBgmToPlayhead(nextSec, isPlaying);
    }
  }

  function handleJumpToScene(slot: WaveformSceneSlot) {
    const ratio = slot.startSec / Math.max(1, totalSeconds);
    seekToRatio(ratio);
  }

  function ratioFromPointer(clientX: number): number {
    const rect = waveformBoxRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!hasRealAudio) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsScrubbing(true);
    seekToRatio(ratioFromPointer(e.clientX));
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const ratio = ratioFromPointer(e.clientX);
    setHoverProgress(ratio);
    if (isScrubbing && hasRealAudio) {
      seekToRatio(ratio);
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (isScrubbing) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setIsScrubbing(false);
    }
  }

  function handleChangeSpeed(rate: number) {
    setPlaybackRate(rate);
    if (voiceAudioRef.current) {
      voiceAudioRef.current.playbackRate = rate;
    }
  }

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    if (voiceAudioRef.current) voiceAudioRef.current.muted = next;
    if (bgmAudioRef.current) bgmAudioRef.current.volume = next ? 0 : bgmVolume;
  }

  function handleToggleLayerBgm() {
    const next = !layerBgm;
    setLayerBgm(next);
    if (!next) {
      bgmAudioRef.current?.pause();
    } else if (isPlaying && bgmAudioRef.current && bgmAudioUrl) {
      bgmAudioRef.current.volume = muted ? 0 : bgmVolume;
      void bgmAudioRef.current.play().catch(() => {});
    }
  }

  const hoverSec = hoverProgress !== null ? hoverProgress * effectiveDuration : null;
  const hoverScene = useMemo(() => {
    if (hoverProgress === null) return null;
    const t = hoverProgress * Math.max(1, totalSeconds);
    return (
      scenes.find((s) => t >= s.startSec && t < s.endSec) ?? scenes[scenes.length - 1] ?? null
    );
  }, [hoverProgress, scenes, totalSeconds]);

  return (
    <div className="bento-hero-tint rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0D1424]">
      {/* Hidden native audio elements driven by the interactive waveform deck */}
      {activeUrl && (
        <audio
          key={activeUrl}
          ref={voiceAudioRef}
          src={activeUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setAudioDuration(d);
          }}
          onEnded={() => {
            setIsPlaying(false);
            bgmAudioRef.current?.pause();
          }}
          className="hidden"
        />
      )}
      {bgmAudioUrl && (
        <audio
          key={bgmAudioUrl}
          ref={bgmAudioRef}
          src={bgmAudioUrl}
          loop
          preload="metadata"
          className="hidden"
        />
      )}

      {/* Top Deck Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300">
            <Mic className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'bm'
                ? 'Pemain Pratonton Gelombang Audio Suara Latar (Interaktif)'
                : 'Interactive Voiceover Audio Waveform Preview Player'}
            </p>
            <p className="font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
              {hasRealAudio
                ? isDecoding
                  ? lang === 'bm'
                    ? 'Mengekstrak puncak gelombang WAV...'
                    : 'Decoding WAV acoustic waveform peaks...'
                  : `${activeTrack === 'bm' ? 'BM (ms-MY)' : 'EN (en-US)'} · WAV · ${formatClockSeconds(effectiveDuration)}`
                : lang === 'bm'
                  ? `Pratonton anggaran rentak skrip ${totalSeconds}s · Jana WAV untuk audio sebenar`
                  : `Estimated ${totalSeconds}s script cadence preview · Synthesize WAV for live audio`}
            </p>
          </div>
        </div>

        {/* Language Track Switcher + Download */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-lg bg-slate-200/80 p-0.5 dark:bg-slate-800/90">
            {(
              [
                { id: 'bm', label: 'BM WAV', ready: Boolean(ttsBmUrl) },
                { id: 'en', label: 'EN WAV', ready: Boolean(ttsEnUrl) },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  voiceAudioRef.current?.pause();
                  bgmAudioRef.current?.pause();
                  setIsPlaying(false);
                  setCurrentTime(0);
                  setSelectedTrack(t.id);
                }}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-[10px] font-semibold transition-colors whitespace-nowrap ${
                  activeTrack === t.id
                    ? 'bg-white text-[#4F46E5] shadow-xs dark:bg-slate-900 dark:text-indigo-300'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t.label}
                {t.ready ? ' ✓' : ''}
              </button>
            ))}
          </div>

          {activeUrl && (
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  activeUrl,
                  `lapisqc-voiceover-${activeTrack}-${totalSeconds}s.wav`
                )
              }
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:text-[#4F46E5] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-3 w-3" />
              WAV
            </button>
          )}
        </div>
      </div>

      {/* Interactive Scrubbing Waveform Canvas (SVG) */}
      <div className="mt-3">
        <div
          ref={waveformBoxRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => setHoverProgress(null)}
          role="slider"
          aria-label="Voiceover audio waveform scrubber"
          aria-valuemin={0}
          aria-valuemax={Math.round(effectiveDuration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onKeyDown={(e) => {
            if (!hasRealAudio) return;
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              handleSkip(2);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              handleSkip(-2);
            } else if (e.key === ' ') {
              e.preventDefault();
              handleTogglePlay();
            }
          }}
          className={`relative select-none overflow-hidden rounded-lg border border-slate-200 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900 ${
            hasRealAudio ? 'cursor-pointer' : 'cursor-default'
          }`}
        >
          {/* Hover Timestamp Tooltip */}
          {hoverProgress !== null && hoverSec !== null && (
            <div
              className="pointer-events-none absolute top-1.5 z-10 -translate-x-1/2 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-white shadow dark:bg-slate-100 dark:text-slate-900"
              style={{ left: `${Math.max(8, Math.min(92, hoverProgress * 100))}%` }}
            >
              {formatClockSeconds(hoverSec)}
              {hoverScene ? ` · C${hoverScene.panelNumber}` : ''}
            </div>
          )}

          {/* Scene Divider Overlays */}
          <div className="pointer-events-none absolute inset-x-3 inset-y-2">
            {scenes.slice(1).map((slot) => {
              const leftPct = (slot.startSec / Math.max(1, totalSeconds)) * 100;
              return (
                <div
                  key={slot.panelNumber}
                  style={{ left: `${leftPct}%` }}
                  className="absolute bottom-0 top-0 border-l border-dashed border-slate-300/90 dark:border-slate-700"
                />
              );
            })}
          </div>

          {/* High-DPI SVG Waveform Bars */}
          <svg
            viewBox={`0 0 ${BAR_COUNT * 6} 72`}
            preserveAspectRatio="none"
            className="h-20 w-full"
            aria-hidden="true"
          >
            {bars.map((amp, idx) => {
              const barRatio = (idx + 0.5) / BAR_COUNT;
              const isPlayed = hasRealAudio && barRatio <= progress;
              const isHovered = hoverProgress !== null && barRatio <= hoverProgress && !isPlayed;
              const barH = Math.max(6, amp * 62);
              const y = (72 - barH) / 2;
              return (
                <rect
                  key={idx}
                  x={idx * 6 + 1}
                  y={y}
                  width={3.6}
                  height={barH}
                  rx={1.8}
                  fill={
                    isPlayed
                      ? '#4F46E5'
                      : isHovered
                        ? '#A5B4FC'
                        : hasRealAudio
                          ? '#CBD5E1'
                          : '#E2E8F0'
                  }
                  className={
                    !isPlayed && !isHovered
                      ? hasRealAudio
                        ? 'dark:fill-slate-700'
                        : 'dark:fill-slate-800'
                      : ''
                  }
                />
              );
            })}

            {/* Live Playhead Needle */}
            {hasRealAudio && (
              <line
                x1={progress * BAR_COUNT * 6}
                y1={2}
                x2={progress * BAR_COUNT * 6}
                y2={70}
                stroke="#4F46E5"
                strokeWidth={2.2}
              />
            )}
          </svg>

          {/* Clickable 4-Scene Timeline Segment Strip */}
          <div className="mt-2 flex w-full gap-1">
            {scenes.map((slot) => {
              const widthPct = (slot.durationSeconds / Math.max(1, totalSeconds)) * 100;
              const isCurrent = activeScene?.panelNumber === slot.panelNumber;
              return (
                <button
                  key={slot.panelNumber}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleJumpToScene(slot);
                  }}
                  style={{ width: `${widthPct}%` }}
                  className={`truncate rounded-md px-1.5 py-0.5 text-left font-mono text-[10px] transition-colors ${
                    isCurrent && hasRealAudio
                      ? 'bg-indigo-50 font-semibold text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                  }`}
                >
                  C{slot.panelNumber} · {slot.timeRange}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Synchronized Script Cue Bar */}
      {activeScene && (
        <div className="mt-2.5 flex items-start justify-between gap-3 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-[#111827]">
          <div className="min-w-0">
            <span className="font-mono text-[10px] font-semibold text-[#4F46E5] dark:text-indigo-400">
              {lang === 'bm' ? `Klip ${activeScene.panelNumber}` : `Clip ${activeScene.panelNumber}`}{' '}
              ({activeScene.timeRange}) · {activeTrack.toUpperCase()}
            </span>
            <p className="mt-0.5 leading-relaxed text-slate-700 dark:text-slate-300">
              {(activeTrack === 'bm' ? activeScene.voiceoverBm : activeScene.voiceoverEn) ||
                (lang === 'bm' ? 'Tiada skrip suara latar untuk klip ini.' : 'No voiceover text for this clip.')}
            </p>
          </div>
        </div>
      )}

      {/* Transport & Speed Controls */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {hasRealAudio ? (
            <>
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={isDecoding}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#4F46E5] px-3.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
              >
                {isDecoding ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {isPlaying
                  ? lang === 'bm'
                    ? 'Jeda'
                    : 'Pause'
                  : lang === 'bm'
                    ? 'Main'
                    : 'Play'}
              </button>

              <button
                type="button"
                onClick={() => handleSkip(-5)}
                aria-label="Back 5 seconds"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleSkip(5)}
                aria-label="Forward 5 seconds"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => seekToRatio(0)}
                aria-label="Restart from 00:00"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <span className="font-mono text-xs font-medium text-slate-700 tabular-nums dark:text-slate-300">
                {formatClockSeconds(currentTime)} / {formatClockSeconds(effectiveDuration)}
              </span>
            </>
          ) : (
            onSynthesizeRequested && (
              <button
                type="button"
                disabled={activeTrack === 'bm' ? synthesizingBm : synthesizingEn}
                onClick={() => onSynthesizeRequested(activeTrack)}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#4F46E5] px-3.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {(activeTrack === 'bm' ? synthesizingBm : synthesizingEn) ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
                {lang === 'bm'
                  ? `Jana Audio ${activeTrack.toUpperCase()} untuk Gelombang Sebenar`
                  : `Synthesize ${activeTrack.toUpperCase()} Audio for Live Waveform`}
              </button>
            )
          )}
        </div>

        {/* Speed + Mute + Synced BGM Ducking */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-lg bg-slate-200/75 p-0.5 dark:bg-slate-800/90">
            {SPEEDS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => handleChangeSpeed(spd)}
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-medium ${
                  playbackRate === spd
                    ? 'bg-white text-[#4F46E5] shadow-xs dark:bg-slate-900 dark:text-indigo-300'
                    : 'text-slate-500'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          {bgmAudioUrl && (
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={handleToggleLayerBgm}
                className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold ${
                  layerBgm ? 'text-[#4F46E5] dark:text-indigo-400' : 'text-slate-400'
                }`}
              >
                <Music className="h-3 w-3" />
                BGM
              </button>
              {layerBgm && (
                <input
                  type="range"
                  min={0.05}
                  max={0.7}
                  step={0.05}
                  value={bgmVolume}
                  aria-label="Background music volume"
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setBgmVolume(v);
                    if (bgmAudioRef.current && !muted) bgmAudioRef.current.volume = v;
                  }}
                  className="h-1 w-14 accent-[#4F46E5]"
                />
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
