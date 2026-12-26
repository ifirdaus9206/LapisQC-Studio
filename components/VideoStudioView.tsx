'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Film,
  Globe,
  Loader2,
  Lock,
  Play,
  Save,
  Sliders,
  Square,
} from 'lucide-react';
import {
  AspectRatioId,
  clampStr,
  computePanelSchedule,
  FIELD_LIMITS,
  formatClockSeconds,
  getSocialPlatformLabel,
  LanguageMode,
  ProjectRecord,
  SessionUploadedImage,
  SOCIAL_PLATFORMS,
  StoryPanelRecord,
  UiLang,
  VIDEO_DURATION_PRESETS,
  VideoQualityId,
} from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';
import { triggerDownload } from '@/lib/mediaClient';
import { RestoredArchivedVideo } from '@/lib/mediaVault';
import { PanelMediaAsset } from './ImageStudioView';
import { CapCutTimelineEditor } from './CapCutTimelineEditor';
import { AssetVaultRack } from './AssetVaultRack';

interface VideoStudioViewProps {
  project: ProjectRecord;
  panels: StoryPanelRecord[];
  panelMedia: Record<number, PanelMediaAsset>;
  logo: SessionUploadedImage | null;
  renderingPanels: Record<number, boolean>;
  videoError: string | null;
  lang: UiLang;
  onGoToImages: () => void;
  onUpdateProject: (patch: Partial<ProjectRecord>) => Promise<void>;
  onUpdatePanelDurations: (
    totalSeconds: number,
    durations: [number, number, number, number],
    platformId: string,
    aspectRatio: AspectRatioId
  ) => Promise<void>;
  onApplyVoiceoverScripts: (
    updates: Array<{ panelNumber: 1 | 2 | 3 | 4; voiceoverBm: string; voiceoverEn: string }>
  ) => Promise<void>;
  onRenderVideo: (panelNumber: 1 | 2 | 3 | 4) => Promise<void>;
  onRenderAllVideos: () => Promise<void>;
  bgmUrl?: string | null;
  ttsBmUrl?: string | null;
  finalVideoUrl?: string | null;
  finalVideoResolution?: '720p' | '1080p';
  videoArchive?: RestoredArchivedVideo[];
  buildingSyncAll?: boolean;
  onBuildAllSyncMedia?: () => Promise<void>;
  onExportedFinalVideo?: (blob: Blob, resolution: '720p' | '1080p', mimeType: string) => Promise<void>;
  onClearVault?: () => Promise<void>;
}

export function VideoStudioView({
  project,
  panels,
  panelMedia,
  logo,
  renderingPanels,
  videoError,
  lang,
  onGoToImages,
  onUpdateProject,
  onUpdatePanelDurations,
  onApplyVoiceoverScripts,
  onRenderVideo,
  onRenderAllVideos,
  bgmUrl,
  ttsBmUrl,
  finalVideoUrl,
  finalVideoResolution,
  videoArchive,
  buildingSyncAll,
  onBuildAllSyncMedia,
  onExportedFinalVideo,
  onClearVault,
}: VideoStudioViewProps) {
  const initialTotal = project.targetVideoDurationSeconds ?? 36;
  const initialDurations = useMemo<[number, number, number, number]>(() => {
    if (panels.length === 4) {
      return [
        panels[0].durationSeconds || 9,
        panels[1].durationSeconds || 9,
        panels[2].durationSeconds || 9,
        panels[3].durationSeconds || 9,
      ];
    }
    const sched = computePanelSchedule(initialTotal);
    return [
      sched[0].durationSeconds,
      sched[1].durationSeconds,
      sched[2].durationSeconds,
      sched[3].durationSeconds,
    ];
  }, [panels, initialTotal]);

  const [selectedPlatform, setSelectedPlatform] = useState<string>(
    project.socialPlatform || 'tiktok'
  );
  const [customPlatformText, setCustomPlatformText] = useState<string>(() => {
    const raw = project.socialPlatform || 'tiktok';
    const isPreset = SOCIAL_PLATFORMS.some((p) => p.id === raw);
    return isPreset ? '' : raw;
  });
  const [aspectDraft, setAspectDraft] = useState<AspectRatioId>(project.aspectRatio);
  const [clipDurations, setClipDurations] = useState<[number, number, number, number]>(
    initialDurations
  );
  const [savingConfig, setSavingConfig] = useState(false);

  const [playingSeq, setPlayingSeq] = useState(false);
  // 1 suara sahaja pada satu masa ('character' = suara watak video, 'tts' = suara pembaca BM, 'muted' = bisu)
  const [previewAudioSource, setPreviewAudioSource] = useState<'character' | 'tts' | 'muted'>('character');
  const [previewTtsSpeed, setPreviewTtsSpeed] = useState<number>(1.0);
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const [seqIndex, setSeqIndex] = useState(0);
  const [elapsedInClip, setElapsedInClip] = useState(0);
  const [promptView, setPromptView] = useState<LanguageMode>('both');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const liveTotalSeconds =
    clipDurations[0] + clipDurations[1] + clipDurations[2] + clipDurations[3];

  const liveSchedule = useMemo(
    () => computePanelSchedule(liveTotalSeconds, clipDurations),
    [liveTotalSeconds, clipDurations]
  );

  const effectivePlatformId = customPlatformText.trim()
    ? clampStr(customPlatformText, FIELD_LIMITS.socialPlatform)
    : selectedPlatform;
  const platformLabel = getSocialPlatformLabel(effectivePlatformId, lang);

  useEffect(() => {
    if (!playingSeq) return;
    const tick = setInterval(() => {
      setElapsedInClip((sec) => {
        const currentClipDur = Math.max(2, liveSchedule[seqIndex]?.durationSeconds ?? 9);
        if (sec >= currentClipDur - 1) {
          setSeqIndex((prev) => {
            if (prev >= 3) {
              setPlayingSeq(false);
              return 0;
            }
            return prev + 1;
          });
          return 0;
        }
        return sec + 1;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [playingSeq, seqIndex, liveSchedule]);

  // Sync ONLY 1 clean voice track (never both native video voice + TTS at the same time!) + soft BGM
  useEffect(() => {
    const bgmEl = bgmAudioRef.current;
    const ttsEl = ttsAudioRef.current;
    const isMutedAll = previewAudioSource === 'muted';
    const playTtsOnly = previewAudioSource === 'tts';

    if (bgmEl) {
      bgmEl.muted = isMutedAll;
      bgmEl.volume = 0.22;
      if (playingSeq && bgmUrl && !isMutedAll) {
        if (seqIndex === 0 && elapsedInClip === 0) bgmEl.currentTime = 0;
        void bgmEl.play().catch(() => {});
      } else {
        bgmEl.pause();
      }
    }
    if (ttsEl) {
      ttsEl.muted = !playTtsOnly;
      ttsEl.volume = 1.0;
      ttsEl.playbackRate = previewTtsSpeed;
      if (playingSeq && ttsBmUrl && playTtsOnly) {
        if (seqIndex === 0 && elapsedInClip === 0) ttsEl.currentTime = 0;
        void ttsEl.play().catch(() => {});
      } else {
        ttsEl.pause();
      }
    }
  }, [playingSeq, previewAudioSource, previewTtsSpeed, bgmUrl, ttsBmUrl, seqIndex, elapsedInClip]);

  if (!project.gateImagesApproved) {
    return (
      <div className="bento-card bento-hero-tint p-10 text-center">
        <Lock className="mx-auto h-8 w-8 text-amber-600 dark:text-amber-400" />
        <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
          {pick(UI_COPY.video.lockedTitle, lang)}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {pick(UI_COPY.studio.needAllImages, lang)}
        </p>
        <button
          type="button"
          onClick={onGoToImages}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-[#4F46E5] px-5 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
        >
          {pick(UI_COPY.video.goToImages, lang)}
        </button>
      </div>
    );
  }

  function handleApplyTotalSeconds(nextTotal: number) {
    const safe = Math.max(8, Math.min(300, Math.round(nextTotal || 36)));
    const sched = computePanelSchedule(safe);
    setClipDurations([
      sched[0].durationSeconds,
      sched[1].durationSeconds,
      sched[2].durationSeconds,
      sched[3].durationSeconds,
    ]);
  }

  function handleClipDurationChange(idx: 0 | 1 | 2 | 3, val: number) {
    const clamped = Math.max(2, Math.min(120, Math.round(val || 2)));
    setClipDurations((prev) => {
      const next: [number, number, number, number] = [...prev];
      next[idx] = clamped;
      return next;
    });
  }

  function handleSelectPresetPlatform(presetId: string) {
    setSelectedPlatform(presetId);
    setCustomPlatformText('');
    const preset = SOCIAL_PLATFORMS.find((p) => p.id === presetId);
    if (preset) {
      setAspectDraft(preset.defaultRatio);
    }
  }

  async function handleSaveStudioConfig() {
    setSavingConfig(true);
    try {
      await onUpdatePanelDurations(
        Math.max(8, Math.min(300, liveTotalSeconds)),
        clipDurations,
        effectivePlatformId,
        aspectDraft
      );
    } finally {
      setSavingConfig(false);
    }
  }

  function handleCopy(key: string, text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  const activePanel = panels[seqIndex] ?? panels[0];
  const activeScheduleSlot = liveSchedule[seqIndex] ?? liveSchedule[0];
  const activeMedia = activePanel ? panelMedia[activePanel.panelNumber] : undefined;
  const tp = project.tiktokPack;
  const domainDisplay = project.targetDomain || project.targetUrl;
  const renderedCount = [1, 2, 3, 4].filter((n) => Boolean(panelMedia[n]?.videoUrl)).length;
  const renderedSeconds = [1, 2, 3, 4].reduce(
    (sum, n, i) => sum + (panelMedia[n]?.videoUrl ? liveSchedule[i].durationSeconds : 0),
    0
  );
  const anyRendering = Object.values(renderingPanels).some(Boolean);
  const allHaveKeyframes = [1, 2, 3, 4].every((n) => Boolean(panelMedia[n]?.dataBase64));

  const elapsedBeforeCurrent = liveSchedule
    .slice(0, seqIndex)
    .reduce((sum, s) => sum + s.durationSeconds, 0);
  const totalElapsedSec = elapsedBeforeCurrent + elapsedInClip;
  const playbackPct =
    liveTotalSeconds > 0 ? Math.min(100, Math.round((totalElapsedSec / liveTotalSeconds) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Multi-Platform & Freely Adjustable Video Duration Controller */}
      <section className="bento-card bento-hero-tint p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Sliders className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
              {lang === 'bm'
                ? `Studio Video ${platformLabel} · ${liveTotalSeconds} Saat (Boleh Dilaras)`
                : `${platformLabel} Video Studio · ${liveTotalSeconds}s (Adjustable Duration)`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bm'
                ? 'Pilih TikTok atau mana-mana platform media sosial lain, dan laraskan panjang video (8s – 300s) atau panjang setiap klip secara bebas.'
                : 'Target TikTok or any social media platform, and freely adjust total video duration (8s – 300s) or fine-tune each scene length.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onBuildAllSyncMedia && (
              <button
                type="button"
                disabled={Boolean(buildingSyncAll)}
                onClick={onBuildAllSyncMedia}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
              >
                {buildingSyncAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Film className="h-3.5 w-3.5" />
                )}
                {buildingSyncAll
                  ? lang === 'bm'
                    ? '⚡ Menjana Video + Suara + Muzik...'
                    : '⚡ Building Video + Voice + Music...'
                  : lang === 'bm'
                    ? '⚡ Bina Serentak (4 Video + Suara + Muzik)'
                    : '⚡ Build All Sync (4 Videos + Voice + Music)'}
              </button>
            )}
            <button
              type="button"
              disabled={savingConfig}
              onClick={handleSaveStudioConfig}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              {savingConfig ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {pick(UI_COPY.video.saveDurationBtn, lang)}
            </button>
          </div>
        </div>

        {/* Row 1: Platform Presets + Custom Platform + Aspect Ratio */}
        <div className="mt-5 grid gap-5 border-t border-slate-200 pt-5 lg:grid-cols-12 dark:border-slate-800">
          <div className="lg:col-span-7">
            <label className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
              <Globe className="h-3.5 w-3.5 text-[#2563EB]" />
              {pick(UI_COPY.video.platformLabel, lang)}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SOCIAL_PLATFORMS.map((p) => {
                const active = !customPlatformText.trim() && selectedPlatform === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPresetPlatform(p.id)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#2563EB] bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {lang === 'bm' ? p.labelBm : p.labelEn}
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <input
                type="text"
                maxLength={FIELD_LIMITS.socialPlatform}
                value={customPlatformText}
                onChange={(e) => setCustomPlatformText(e.target.value)}
                placeholder={pick(UI_COPY.video.customPlatformPlaceholder, lang)}
                className="h-9 min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {(['9:16', '16:9'] as AspectRatioId[]).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectDraft(ratio)}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                      aspectDraft === ratio
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Row 1 Right: Freely Adjustable Duration Controls */}
          <div className="lg:col-span-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {pick(UI_COPY.video.durationLabel, lang)}
              </label>
              <span className="font-mono text-xs font-semibold text-[#2563EB] tabular-nums dark:text-blue-400">
                {liveTotalSeconds}s ({formatClockSeconds(liveTotalSeconds)})
              </span>
            </div>

            {/* Quick Duration Presets */}
            <div className="flex flex-wrap gap-1.5">
              {VIDEO_DURATION_PRESETS.map((sec) => {
                const active = liveTotalSeconds === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => handleApplyTotalSeconds(sec)}
                    className={`rounded-md border px-2.5 py-1 font-mono text-xs font-medium transition-colors tabular-nums ${
                      active
                        ? 'border-[#2563EB] bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>

            {/* Slider + Exact Numeric Input */}
            <div className="mt-3 flex items-center gap-3">
              <input
                type="range"
                min={8}
                max={300}
                step={1}
                value={Math.min(300, Math.max(8, liveTotalSeconds))}
                onChange={(e) => handleApplyTotalSeconds(Number(e.target.value))}
                aria-label="Total video duration slider"
                className="h-2 flex-1 cursor-pointer accent-[#2563EB]"
              />
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={8}
                  max={300}
                  value={liveTotalSeconds}
                  onChange={(e) => handleApplyTotalSeconds(Number(e.target.value))}
                  aria-label="Exact total duration in seconds"
                  className="h-8 w-16 rounded-md border border-slate-200 bg-white px-2 text-right font-mono text-xs text-slate-900 tabular-nums outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <span className="font-mono text-xs text-slate-500">s</span>
              </div>
            </div>

            {/* Per-Scene Fine Duration Overrides */}
            <div className="mt-3 grid grid-cols-4 gap-2">
              {([0, 1, 2, 3] as const).map((idx) => (
                <div
                  key={idx}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-800 dark:bg-slate-950"
                >
                  <span className="block font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {lang === 'bm' ? `Klip ${idx + 1}` : `Clip ${idx + 1}`}
                  </span>
                  <div className="mt-0.5 flex items-center gap-1">
                    <input
                      type="number"
                      min={2}
                      max={120}
                      value={clipDurations[idx]}
                      onChange={(e) => handleClipDurationChange(idx, Number(e.target.value))}
                      aria-label={`Clip ${idx + 1} duration seconds`}
                      className="w-full bg-transparent font-mono text-xs font-semibold text-slate-900 tabular-nums outline-none dark:text-slate-100"
                    />
                    <span className="font-mono text-[10px] text-slate-400">s</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Quality Toolbar + Dynamic Sequence Preview Player */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'bm'
                ? `Pratonton Turutan ${platformLabel} (${formatClockSeconds(liveTotalSeconds)})`
                : `${platformLabel} Sequence Preview (${formatClockSeconds(liveTotalSeconds)})`}
            </h3>
            <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              gemini-omni-1.2-flash · {aspectDraft} · {renderedCount}/4 MP4 ({renderedSeconds}s/
              {liveTotalSeconds}s) · {domainDisplay}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(['360p', '720p'] as VideoQualityId[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdateProject({ videoQuality: q })}
                  className={`rounded-md px-3 py-1 font-mono text-xs font-medium transition-colors tabular-nums ${
                    project.videoQuality === q
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {q === '360p'
                    ? pick(UI_COPY.video.draftQuality, lang)
                    : pick(UI_COPY.video.tiktokQuality, lang)}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={!allHaveKeyframes || anyRendering}
              onClick={onRenderAllVideos}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              {anyRendering ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Film className="h-3.5 w-3.5" />
              )}
              {lang === 'bm'
                ? `Jana Semua 4 Klip (${liveTotalSeconds}s)`
                : `Render All 4 Clips (${liveTotalSeconds}s)`}
            </button>

            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
              {(
                [
                  { id: 'character', label: lang === 'bm' ? '🗣️ Watak' : '🗣️ Actor' },
                  { id: 'tts', label: lang === 'bm' ? '🎙️ TTS BM' : '🎙️ BM TTS' },
                  { id: 'muted', label: lang === 'bm' ? '🔇 Bisu' : '🔇 Mute' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreviewAudioSource(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    previewAudioSource === opt.id
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              {previewAudioSource === 'tts' && (
                <select
                  value={previewTtsSpeed}
                  onChange={(e) => setPreviewTtsSpeed(Number(e.target.value))}
                  aria-label="Kelajuan suara TTS"
                  className="ml-1 rounded-md border border-slate-300 bg-white px-1.5 py-1 font-mono text-[11px] text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value={0.85}>0.85x</option>
                  <option value={1.0}>1.0x</option>
                  <option value={1.15}>1.15x</option>
                  <option value={1.25}>1.25x</option>
                </select>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (playingSeq) {
                  setPlayingSeq(false);
                } else {
                  setSeqIndex(0);
                  setElapsedInClip(0);
                  setPlayingSeq(true);
                }
              }}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
            >
              {playingSeq ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playingSeq
                ? pick(UI_COPY.video.stopSequence, lang)
                : lang === 'bm'
                  ? `Main Turutan ${liveTotalSeconds}s`
                  : `Play ${liveTotalSeconds}s Sequence`}
            </button>
          </div>
        </div>

        {/* Dynamic Total Duration Progress Bar */}
        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            <span>
              {formatClockSeconds(totalElapsedSec)} / {formatClockSeconds(liveTotalSeconds)}
            </span>
            <span>
              {lang === 'bm'
                ? `Babak ${seqIndex + 1}/4 (${activeScheduleSlot?.timeRange ?? ''})`
                : `Scene ${seqIndex + 1}/4 (${activeScheduleSlot?.timeRange ?? ''})`}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full bg-[#2563EB] transition-all duration-300"
              style={{
                width: `${playingSeq ? playbackPct : Math.round(((activeScheduleSlot?.endSec ?? 9) / Math.max(1, liveTotalSeconds)) * 100)}%`,
              }}
            />
          </div>
        </div>

        {/* Continuous Sequence Preview */}
        {activePanel && (
          <div className="mt-6 grid gap-6 md:grid-cols-2 lg:items-center">
            <div
              className={`mx-auto w-full overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-800 ${
                aspectDraft === '16:9' ? 'max-w-[440px]' : 'max-w-[300px]'
              }`}
            >
              <div
                className={`relative w-full overflow-hidden ${
                  aspectDraft === '16:9' ? 'aspect-video' : 'aspect-[9/16]'
                }`}
              >
                {activeMedia?.videoUrl ? (
                  <video
                    key={activeMedia.videoUrl}
                    src={activeMedia.videoUrl}
                    autoPlay
                    muted={previewAudioSource !== 'character'}
                    playsInline
                    loop
                    controls={!playingSeq}
                    className="h-full w-full object-cover"
                  />
                ) : activeMedia?.dataUrl ? (
                  <img
                    src={activeMedia.dataUrl}
                    alt={`Clip ${activePanel.panelNumber}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : null}

                {logo && (
                  <img
                    src={logo.previewUrl}
                    alt="Brand logo overlay"
                    referrerPolicy="no-referrer"
                    className="absolute right-3 top-3 h-9 w-9 rounded-lg bg-white/90 object-contain p-1 shadow"
                  />
                )}

                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4">
                  <p className="font-mono text-[10px] text-white/80 tabular-nums">
                    {platformLabel} · {activeScheduleSlot?.timeRange ?? activePanel.timeRange} ·{' '}
                    {domainDisplay}
                  </p>
                  <p className="mt-1 text-sm font-semibold leading-snug text-white">
                    {lang === 'bm' ? activePanel.onScreenTextBm : activePanel.onScreenTextEn}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                  {lang === 'bm'
                    ? `Garis Masa 00:00 → ${formatClockSeconds(liveTotalSeconds)}`
                    : `Timeline 00:00 → ${formatClockSeconds(liveTotalSeconds)}`}
                </p>
                <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
                  {(['bm', 'en', 'both'] as LanguageMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPromptView(m)}
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        promptView === m
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                          : 'text-slate-500'
                      }`}
                    >
                      {m === 'both' ? 'BM+EN' : m.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              {panels.map((p, idx) => {
                const isActive = seqIndex === idx;
                const slot = liveSchedule[idx];
                const hasVid = Boolean(panelMedia[p.panelNumber]?.videoUrl);
                return (
                  <button
                    key={p.panelNumber}
                    type="button"
                    onClick={() => {
                      setPlayingSeq(false);
                      setElapsedInClip(0);
                      setSeqIndex(idx);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left text-xs transition-colors ${
                      isActive
                        ? 'border-[#2563EB] bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                        {slot?.timeRange ?? p.timeRange} ({slot?.durationSeconds ?? p.durationSeconds}
                        s) · {lang === 'bm' ? `Klip ${p.panelNumber}` : `Clip ${p.panelNumber}`}
                      </p>
                      <p className="mt-0.5 truncate text-slate-500 dark:text-slate-400">
                        {lang === 'bm' ? p.captionBm : p.captionEn}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-[11px] font-medium ${
                        hasVid
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {hasVid ? 'MP4' : 'PNG'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Hidden synced audio players for BGM & TTS during Sequential Preview */}
        {bgmUrl && <audio ref={bgmAudioRef} src={bgmUrl} loop preload="auto" className="hidden" />}
        {ttsBmUrl && <audio ref={ttsAudioRef} src={ttsBmUrl} preload="auto" className="hidden" />}
      </section>

      {/* Gaya CapCut Web (capcut.com): Garis Masa Melintang + Eksport 1 Video TERUS DI BAWAH MONITOR */}
      {onExportedFinalVideo && (
        <CapCutTimelineEditor
          project={project}
          panels={panels}
          panelMedia={panelMedia}
          logo={logo}
          bgmUrl={bgmUrl}
          ttsBmUrl={ttsBmUrl}
          finalVideoUrl={finalVideoUrl}
          finalVideoResolution={finalVideoResolution}
          aspectRatio={aspectDraft}
          lang={lang}
          onExportedFinalVideo={onExportedFinalVideo}
        />
      )}

      {videoError && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{videoError}</span>
        </div>
      )}

      {/* Per-Clip Render & Download Grid with Bilingual Motion Prompts */}
      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {panels.map((panel, idx) => {
          const media = panelMedia[panel.panelNumber];
          const slot = liveSchedule[idx];
          const dur = slot?.durationSeconds ?? panel.durationSeconds ?? 9;
          const isRendering = Boolean(renderingPanels[panel.panelNumber]);
          return (
            <div
              key={panel.panelNumber}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'bm' ? `Klip ${panel.panelNumber}` : `Clip ${panel.panelNumber}`}
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                    {slot?.timeRange ?? panel.timeRange} ({dur}s)
                  </span>
                </div>

                <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {(promptView === 'bm' || promptView === 'both') && panel.videoMotionPromptBm && (
                    <p className="line-clamp-3">
                      <strong className="text-slate-800 dark:text-slate-200">BM:</strong>{' '}
                      {panel.videoMotionPromptBm}
                    </p>
                  )}
                  {(promptView === 'en' || promptView === 'both') && (
                    <p className="line-clamp-3">
                      <strong className="text-slate-800 dark:text-slate-200">EN:</strong>{' '}
                      {panel.videoMotionPrompt}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={isRendering || !media?.dataBase64}
                  onClick={() => onRenderVideo(panel.panelNumber)}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                >
                  {isRendering ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {lang === 'bm' ? `Menjana ${dur}s...` : `Rendering ${dur}s...`}
                    </>
                  ) : (
                    <>
                      <Film className="h-3.5 w-3.5" />
                      {lang === 'bm' ? `Jadikan Video (${dur}s)` : `Render Clip (${dur}s)`}
                    </>
                  )}
                </button>
                <div className="flex gap-2">
                  {media?.dataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(media.dataUrl, `lapisqc-panel-${panel.panelNumber}.png`)
                      }
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3 w-3" />
                      PNG
                    </button>
                  )}
                  {media?.videoUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          media.videoUrl!,
                          `lapisqc-${effectivePlatformId.toLowerCase().replace(/[^a-z0-9]/g, '-')}-clip-${panel.panelNumber}-${dur}s.mp4`
                        )
                      }
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      <Download className="h-3 w-3" />
                      MP4
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Fasa 4: Peti Hasil Rapi Mengikut Projek */}
      {onClearVault && (
        <AssetVaultRack
          project={project}
          panelMedia={panelMedia}
          bgmUrl={bgmUrl}
          ttsBmUrl={ttsBmUrl}
          finalVideoUrl={finalVideoUrl}
          finalVideoResolution={finalVideoResolution}
          videoArchive={videoArchive}
          lang={lang}
          onClearVault={onClearVault}
        />
      )}

      {/* Multi-Platform Social Media Funnel Post Pack */}
      {tp && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {pick(UI_COPY.video.tiktokPackTitle, lang)} · {platformLabel}
            </h3>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {liveTotalSeconds}s · {aspectDraft}
            </span>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {[
              {
                key: 'caption',
                label:
                  lang === 'bm'
                    ? `Kapsyen ${platformLabel}`
                    : `${platformLabel} Caption`,
                value: `${lang === 'bm' ? tp.captionBm : tp.captionEn}\n\n${tp.hashtags}`,
              },
              {
                key: 'pinned',
                label: lang === 'bm' ? 'Komen Pinned → Domain' : 'Pinned Comment → Domain',
                value: lang === 'bm' ? tp.pinnedCommentBm : tp.pinnedCommentEn,
              },
              {
                key: 'bio',
                label:
                  lang === 'bm'
                    ? `Ayat Bio / Pautan ${platformLabel}`
                    : `${platformLabel} Bio / Link Line`,
                value: `${lang === 'bm' ? tp.bioLineBm : tp.bioLineEn} · ${domainDisplay}`,
              },
            ].map((item) => (
              <div
                key={item.key}
                className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {item.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(item.key, item.value)}
                    className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {copiedKey === item.key ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        {pick(UI_COPY.video.copied, lang)}
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        {pick(UI_COPY.video.copy, lang)}
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
