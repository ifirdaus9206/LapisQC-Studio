'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Film,
  FolderArchive,
  Hash,
  Loader2,
  Lock,
  Play,
  Save,
  Sliders,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import {
  AspectRatioId,
  computePanelSchedule,
  formatClockSeconds,
  getSocialPlatformLabel,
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
import { RestoredArchivedVideo, RestoredPromoClip } from '@/lib/mediaVault';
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
  onRenderVideo: (panelNumber: 1 | 2 | 3 | 4) => Promise<boolean | void>;
  onClearClipVideo?: (panelNumber: 1 | 2 | 3 | 4) => void;
  onRenderAllVideos: () => Promise<void>;
  bgmUrl?: string | null;
  ttsBmUrl?: string | null;
  finalVideoUrl?: string | null;
  finalVideoResolution?: '720p' | '1080p';
  videoArchive?: RestoredArchivedVideo[];
  promoLibrary?: RestoredPromoClip[];
  lockedPromoId?: string | null;
  onSelectAndLockPromo?: (promoId: string) => Promise<void>;
  onDeletePromoFromLibrary?: (promoId: string) => Promise<void>;
  onRebuildPromo3FromQc?: () => Promise<void>;
  buildingSyncAll?: boolean;
  onBuildAllSyncMedia?: () => Promise<void>;
  onExportedFinalVideo?: (blob: Blob, resolution: '720p' | '1080p', mimeType: string) => Promise<void>;
  onDeleteFinalVideo?: () => void;
  onGoToVault?: () => void;
  onClearVault?: () => Promise<void>;
}

type BottomDrawerTab = 'clips' | 'settings' | 'vault' | 'hashtags';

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
  onClearClipVideo,
  onRenderAllVideos,
  bgmUrl,
  ttsBmUrl,
  finalVideoUrl,
  finalVideoResolution,
  videoArchive,
  promoLibrary = [],
  lockedPromoId = null,
  onSelectAndLockPromo,
  onDeletePromoFromLibrary,
  onRebuildPromo3FromQc,
  buildingSyncAll,
  onBuildAllSyncMedia,
  onExportedFinalVideo,
  onDeleteFinalVideo,
  onGoToVault,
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

  const [selectedPlatform, setSelectedPlatform] = useState<string>(project.socialPlatform || 'tiktok');
  const [aspectDraft, setAspectDraft] = useState<AspectRatioId>(project.aspectRatio);
  const [clipDurations, setClipDurations] = useState<[number, number, number, number]>(initialDurations);
  const [savingSetup, setSavingSetup] = useState(false);

  const [playingSeq, setPlayingSeq] = useState(false);
  // Lalai suara asli watak dalam video (bukan suara latar!) supaya lelaki/kucing bercakap terus dari mulutnya
  const [previewAudioSource, setPreviewAudioSource] = useState<'tts' | 'character' | 'muted'>('character');
  const [previewTtsSpeed, setPreviewTtsSpeed] = useState<number>(1.0);
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const [seqIndex, setSeqIndex] = useState(0);
  const [elapsedInClip, setElapsedInClip] = useState(0);
  const [bottomTab, setBottomTab] = useState<BottomDrawerTab>('settings');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingClipNum, setEditingClipNum] = useState<1 | 2 | 3 | 4 | null>(null);
  const [clipScriptDraft, setClipScriptDraft] = useState('');
  const [savingClipScript, setSavingClipScript] = useState(false);

  const liveTotalSeconds = clipDurations[0] + clipDurations[1] + clipDurations[2] + clipDurations[3];
  const liveSchedule = useMemo(
    () => computePanelSchedule(liveTotalSeconds, clipDurations),
    [liveTotalSeconds, clipDurations]
  );

  const platformLabel = getSocialPlatformLabel(selectedPlatform, lang);
  const allHaveKeyframes = [1, 2, 3, 4].every((n) => Boolean(panelMedia[n]?.dataBase64));
  const anyRendering = Object.values(renderingPanels).some(Boolean);
  const renderedCount = [1, 2, 3, 4].filter((n) => Boolean(panelMedia[n]?.videoUrl)).length;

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

  // Sync ONLY 1 clean voice track (default TTS BM) + soft BGM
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

  const activePanel = panels[seqIndex] ?? panels[0];
  const activeMedia = activePanel ? panelMedia[activePanel.panelNumber] : undefined;
  const activeScheduleSlot = liveSchedule[seqIndex];
  const elapsedBeforeCurrent = liveSchedule
    .slice(0, seqIndex)
    .reduce((acc, s) => acc + s.durationSeconds, 0);
  const currentTotalSec = Math.min(liveTotalSeconds, elapsedBeforeCurrent + elapsedInClip);
  const playbackPct =
    liveTotalSeconds > 0 ? Math.min(100, Math.round((currentTotalSec / liveTotalSeconds) * 100)) : 0;
  // Semua promosi video & tera air guna domain rasmi kumpulan Bersama FZ
  const domainDisplay = 'fzhab.online';
  const tp = project.tiktokPack;

  async function handleSaveTiming() {
    setSavingSetup(true);
    try {
      await onUpdatePanelDurations(liveTotalSeconds, clipDurations, selectedPlatform, aspectDraft);
    } finally {
      setSavingSetup(false);
    }
  }

  function copyValue(key: string, val: string) {
    navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
  }

  return (
    <div className="space-y-4">
      {/* 1 RUANG KERJA EDITOR GELAP TUNGGAL GAYA OPENCUT / CAPCUT */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0B0E14] text-slate-100 shadow-2xl">
        {/* TOP BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0F131C] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
              <Sparkles className="h-3 w-3" />
              OPENCUT × AI
            </span>
            <span className="text-sm font-semibold text-white">
              {project.appName || 'Studio Video FZ'}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              · {platformLabel} · {aspectDraft} · {renderedCount}/4 Klip
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
              {renderedCount}/4 Klip Siap
            </span>
          </div>
        </div>

        {videoError && (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-red-900/70 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{videoError}</span>
          </div>
        )}

        {/* LANGKAH 1: 1 KOTAK SAHAJA — BINA VIDEO 1 -> 4 SATU PERSATU + EDIT / JANA BALIK 1 KLIP */}
        <div className="mx-4 mt-4 rounded-xl border border-indigo-500/40 bg-[#121723] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div>
              <p className="text-xs font-bold text-white">
                1️⃣ Langkah 1 · Bina Video 1 → 4 Satu Persatu ({renderedCount}/4 Siap)
              </p>
              <p className="text-[11px] text-slate-400">
                Guna 360p semasa menguji cerita supaya jimat kos — tukar ke 720p bila sudah puas hati.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 p-1">
                {(['360p', '720p'] as VideoQualityId[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void onUpdateProject({ videoQuality: q })}
                    className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                      project.videoQuality === q
                        ? q === '360p'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {q === '360p' ? '360p (Jimat)' : '720p (HD)'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!allHaveKeyframes || anyRendering}
                onClick={onRenderAllVideos}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-bold text-white shadow hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
              >
                {anyRendering ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                <span>Bina Video 1 → 4 Satu Persatu</span>
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-nowrap gap-2.5 overflow-x-auto pb-1.5 snap-x">
            {([1, 2, 3, 4] as const).map((n) => {
              const panel = panels.find((p) => p.panelNumber === n);
              const media = panelMedia[n];
              const isRendering = Boolean(renderingPanels[n]);
              const isEditingThis = editingClipNum === n;
              return (
                <div
                  key={n}
                  className="w-[175px] shrink-0 snap-start rounded-xl border border-slate-700/80 bg-[#0B0E14] p-2"
                >
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-bold text-white">Video {n}</span>
                    <span className={media?.videoUrl ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
                      {media?.videoUrl ? 'MP4 ✓' : media?.dataUrl ? 'Imej' : 'Kosong'}
                    </span>
                  </div>
                  <div className="relative aspect-[9/16] w-full overflow-hidden rounded-lg bg-black">
                    {media?.videoUrl ? (
                      <video src={media.videoUrl} controls playsInline className="h-full w-full object-cover" />
                    ) : media?.dataUrl ? (
                      <img src={media.dataUrl} alt={`Video ${n}`} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] text-slate-500">
                        Belum ada imej
                      </div>
                    )}
                    {isRendering && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/75 text-white">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span className="text-[10px]">Menjana...</span>
                      </div>
                    )}
                  </div>

                  {isEditingThis && (
                    <div className="mt-2 space-y-1.5">
                      <textarea
                        rows={2}
                        value={clipScriptDraft}
                        onChange={(e) => setClipScriptDraft(e.target.value)}
                        placeholder="Edit ayat suara babak ini..."
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-white outline-none focus:border-indigo-500"
                      />
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={savingClipScript}
                          onClick={async () => {
                            if (!panel) return;
                            setSavingClipScript(true);
                            try {
                              await onApplyVoiceoverScripts([
                                {
                                  panelNumber: n,
                                  voiceoverBm: clipScriptDraft.trim(),
                                  voiceoverEn: panel.voiceoverEn || clipScriptDraft.trim(),
                                },
                              ]);
                              setEditingClipNum(null);
                            } finally {
                              setSavingClipScript(false);
                            }
                          }}
                          className="flex-1 rounded bg-emerald-600 py-1 text-[10px] font-bold text-white hover:bg-emerald-500"
                        >
                          {savingClipScript ? '...' : 'Simpan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingClipNum(null)}
                          className="rounded bg-slate-700 px-2 py-1 text-[10px] text-slate-200"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-2 flex gap-1">
                    <button
                      type="button"
                      disabled={!(media?.dataBase64 || media?.dataUrl) || isRendering}
                      onClick={() => onRenderVideo(n)}
                      className="inline-flex h-7 flex-1 items-center justify-center rounded bg-indigo-600 px-1.5 text-[10px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 whitespace-nowrap"
                    >
                      {media?.videoUrl ? '🔄 Jana Balik' : 'Jana Video'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingClipNum(isEditingThis ? null : n);
                        setClipScriptDraft(panel?.voiceoverBm || panel?.captionBm || '');
                      }}
                      className="inline-flex h-7 items-center justify-center rounded border border-slate-700 bg-slate-800 px-2 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      Edit
                    </button>
                    {media?.videoUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => triggerDownload(media.videoUrl!, `video-${n}.mp4`)}
                          className="inline-flex h-7 items-center justify-center rounded border border-emerald-700 bg-emerald-950/60 px-1.5 text-emerald-300 hover:bg-emerald-900"
                          aria-label={`Muat turun Video ${n}`}
                          title="Muat turun MP4"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                        {onClearClipVideo && (
                          <button
                            type="button"
                            onClick={() => onClearClipVideo(n)}
                            className="inline-flex h-7 items-center justify-center rounded border border-red-800 bg-red-950/70 px-1.5 text-red-300 hover:bg-red-900"
                            aria-label={`Padam Video ${n}`}
                            title="Padam video ini supaya boleh betulkan"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {/* SIMPANAN VIDEO 3 PROMOSI (PILIH & KUNCI — KEKAL GUNA SELAGI TAK UBAH AUDIT QC) */}
          {(promoLibrary.length > 0 || onRebuildPromo3FromQc) && (
            <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-950/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-amber-300">
                    🔒 Simpanan Video 3 Promosi ({promoLibrary.length} Tersimpan)
                  </p>
                  <p className="text-[10px] text-amber-200/80">
                    Video 3 yang dikunci terus digunakan automatik untuk setiap cerita baharu selagi anda tidak ubah gambar di Audit QC.
                  </p>
                </div>
                {onRebuildPromo3FromQc && (
                  <button
                    type="button"
                    disabled={Boolean(renderingPanels[3])}
                    onClick={() => void onRebuildPromo3FromQc()}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Bina Video 3 Baharu (Dari Audit QC)</span>
                  </button>
                )}
              </div>

              {promoLibrary.length > 0 && (
                <div className="mt-2.5 flex flex-nowrap gap-2 overflow-x-auto pb-1 snap-x">
                  {promoLibrary.map((promo, idx) => {
                    const isLocked = promo.id === lockedPromoId;
                    return (
                      <div
                        key={promo.id}
                        className={`w-[165px] shrink-0 snap-start rounded-lg border p-2 ${
                          isLocked
                            ? 'border-emerald-400 bg-emerald-950/40'
                            : 'border-slate-700 bg-slate-900/80'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between text-[10px]">
                          <span className="font-bold text-white truncate">
                            Promo #{promoLibrary.length - idx}
                          </span>
                          {isLocked && (
                            <span className="rounded bg-emerald-500 px-1.5 py-0.5 font-bold text-slate-950">
                              🔒 Kunci
                            </span>
                          )}
                        </div>
                        <video
                          src={promo.videoUrl}
                          controls
                          playsInline
                          className="aspect-[9/16] max-h-[140px] w-full rounded bg-black object-cover"
                        />
                        <div className="mt-1.5 flex gap-1">
                          {onSelectAndLockPromo && (
                            <button
                              type="button"
                              onClick={() => void onSelectAndLockPromo(promo.id)}
                              className={`flex-1 rounded py-1 text-[10px] font-bold ${
                                isLocked
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-indigo-600 text-white hover:bg-indigo-500'
                              }`}
                            >
                              {isLocked ? '✓ Dikunci' : 'Pilih & Kunci'}
                            </button>
                          )}
                          {onDeletePromoFromLibrary && (
                            <button
                              type="button"
                              onClick={() => void onDeletePromoFromLibrary(promo.id)}
                              className="rounded border border-red-800 bg-red-950/70 px-1.5 text-red-300 hover:bg-red-900"
                              aria-label="Padam video promosi"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 1 BUTANG BESAR DI BAWAH: SAMBUNG KEEMPAT-EMPAT JADI 1 VIDEO */}
          <div className="mt-3 flex flex-col items-center gap-1.5 border-t border-slate-800 pt-3">
            {renderedCount < 4 && (
              <p className="text-[11px] font-semibold text-amber-300">
                ⚠️ Baru {renderedCount}/4 klip ada video MP4 — sila pastikan semua 4 (termasuk Video 4) siap sebelum sambung!
              </p>
            )}
            <button
              type="button"
              disabled={renderedCount < 4}
              onClick={() => {
                const el = document.getElementById('capcut-export-btn') as HTMLButtonElement | null;
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  el.click();
                }
              }}
              className="inline-flex min-h-[44px] w-full max-w-[440px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400 disabled:opacity-40"
            >
              <Film className="h-4 w-4" />
              <span>
                {renderedCount === 4
                  ? '2️⃣ Langkah 2 · Sambung 4 Video Jadi 1 Video Lengkap'
                  : `2️⃣ Langkah 2 · Tunggu 4/4 Video Siap (${renderedCount}/4)`}
              </span>
            </button>
          </div>
        </div>

        {/* CENTER MONITOR (1 SKRIN PRATONTON TUNGGAL DENGAN 1 SUARA BERSIH — TENGAH KEMAS DI TELEFON) */}
        <div className="p-4 flex flex-col items-center">
          <div className="min-w-0 w-full flex flex-col items-center">
            <div
              className={`w-full overflow-hidden rounded-xl border border-slate-700/80 bg-black shadow-lg ${
                aspectDraft === '16:9' ? 'max-w-[460px]' : 'max-w-[260px]'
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
                    alt={`Babak ${activePanel?.panelNumber ?? 1}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-6 text-center text-xs text-slate-500">
                    {lang === 'bm'
                      ? 'Tekan "⚡ Bina Semua Serentak" di atas untuk jana 4 video, suara BM & muzik.'
                      : 'Click "⚡ Build All Sync" above to render 4 clips, voice & music.'}
                  </div>
                )}

                {logo && (
                  <img
                    src={logo.previewUrl}
                    alt="Logo"
                    referrerPolicy="no-referrer"
                    className="absolute right-2.5 top-2.5 h-8 w-8 rounded-lg bg-white/90 object-contain p-1 shadow"
                  />
                )}

                {activePanel && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-3">
                    <p className="font-mono text-[10px] text-cyan-300">
                      Babak {activePanel.panelNumber} · {activeScheduleSlot?.timeRange} · {domainDisplay}
                    </p>
                    <p className="mt-0.5 text-xs font-bold leading-snug text-white">
                      {lang === 'bm' ? activePanel.onScreenTextBm || activePanel.captionBm : activePanel.onScreenTextEn}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Playback Bar tepat di bawah Monitor */}
            <div className="mt-3 flex w-full max-w-[460px] flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2">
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
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                {playingSeq ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{playingSeq ? 'Henti' : 'Main Semua'}</span>
              </button>

              <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                {formatClockSeconds(currentTotalSec)} / {formatClockSeconds(liveTotalSeconds)}
              </span>

              <div className="flex items-center gap-1 rounded-lg bg-slate-950 p-0.5">
                {(
                  [
                    { id: 'tts', label: '🎙️ TTS BM' },
                    { id: 'character', label: '🗣️ Watak' },
                    { id: 'muted', label: '🔇' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreviewAudioSource(opt.id)}
                    className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                      previewAudioSource === opt.id
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                {previewAudioSource === 'tts' && (
                  <select
                    value={previewTtsSpeed}
                    onChange={(e) => setPreviewTtsSpeed(Number(e.target.value))}
                    aria-label="Kelajuan suara"
                    className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[10px] text-white"
                  >
                    <option value={0.85}>0.85x</option>
                    <option value={1.0}>1.0x</option>
                    <option value={1.15}>1.15x</option>
                    <option value={1.25}>1.25x</option>
                  </select>
                )}
              </div>
            </div>

            <div className="mt-2 h-1.5 w-full max-w-[460px] overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-cyan-400 transition-all duration-300"
                style={{ width: `${playingSeq ? playbackPct : Math.round(((seqIndex + 1) / 4) * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Hidden synced audio players */}
        {bgmUrl && <audio ref={bgmAudioRef} src={bgmUrl} loop preload="auto" className="hidden" />}
        {ttsBmUrl && <audio ref={ttsAudioRef} src={ttsBmUrl} preload="auto" className="hidden" />}
      </div>

      {/* GARIS MASA PRO MULTI-TREK + EKSPORT 1 VIDEO (TERUS DI BAWAH MONITOR) */}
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
          onDeleteFinalVideo={onDeleteFinalVideo}
          onGoToVault={onGoToVault}
        />
      )}

      {/* TETAPAN PLATFORM & ARKIB RINGKAS (TANPA DUPLIKASI KOTAK KLIP 1-4) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3 dark:border-slate-800">
          {(
            [
              { id: 'settings', label: '⚙️ Platform & Tempoh', icon: Sliders },
              { id: 'vault', label: `📅 Arkib & Fail (${videoArchive?.length ?? 0})`, icon: FolderArchive },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setBottomTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                bottomTab === t.id
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: KLIP 1-4 MELINTANG (----) */}
        {bottomTab === 'clips' && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Leret kiri ↔ kanan untuk jana semula atau muat turun mana-mana klip berasingan.
              </p>
              <button
                type="button"
                disabled={!allHaveKeyframes || anyRendering}
                onClick={onRenderAllVideos}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {anyRendering ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Film className="h-3.5 w-3.5" />}
                <span>Jana Semua 4 Klip</span>
              </button>
            </div>
            <div className="flex flex-nowrap gap-3 overflow-x-auto pb-2 snap-x">
              {panels.map((panel, idx) => {
                const n = panel.panelNumber as 1 | 2 | 3 | 4;
                const media = panelMedia[n];
                const isRendering = Boolean(renderingPanels[n]);
                const slot = liveSchedule[idx];
                return (
                  <div
                    key={n}
                    className="w-[230px] shrink-0 snap-start overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="relative aspect-[9/16] w-full bg-black">
                      {media?.videoUrl ? (
                        <video src={media.videoUrl} controls playsInline className="h-full w-full object-cover" />
                      ) : media?.dataUrl ? (
                        <img src={media.dataUrl} alt={`Babak ${n}`} className="h-full w-full object-cover" />
                      ) : null}
                      {isRendering && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-white">
                          <Loader2 className="h-5 w-5 animate-spin" />
                          <span className="text-[11px]">Menjana Babak {n}...</span>
                        </div>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Babak {n} · {slot?.durationSeconds ?? panel.durationSeconds}s
                      </p>
                      <div className="mt-2 flex gap-1.5">
                        <button
                          type="button"
                          disabled={!media?.dataBase64 || isRendering}
                          onClick={() => onRenderVideo(n)}
                          className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded bg-[#2563EB] text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          {media?.videoUrl ? 'Ulang' : 'Jana'}
                        </button>
                        {media?.videoUrl && (
                          <button
                            type="button"
                            onClick={() => triggerDownload(media.videoUrl!, `babak-${n}.mp4`)}
                            className="inline-flex h-7 items-center justify-center rounded border border-emerald-300 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-800"
                          >
                            <Download className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: PLATFORM, NISBAH & TEMPOH */}
        {bottomTab === 'settings' && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap gap-2">
              {SOCIAL_PLATFORMS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlatform(p.id);
                    setAspectDraft(p.defaultRatio);
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    selectedPlatform === p.id
                      ? 'border-[#2563EB] bg-blue-50 text-[#2563EB] dark:bg-blue-950/50 dark:text-blue-400'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {lang === 'bm' ? p.labelBm : p.labelEn}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {VIDEO_DURATION_PRESETS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    const sched = computePanelSchedule(sec);
                    setClipDurations([
                      sched[0].durationSeconds,
                      sched[1].durationSeconds,
                      sched[2].durationSeconds,
                      sched[3].durationSeconds,
                    ]);
                  }}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-xs ${
                    liveTotalSeconds === sec
                      ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {sec}s
                </button>
              ))}

              <div className="ml-auto flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {(['360p', '720p'] as VideoQualityId[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onUpdateProject({ videoQuality: q })}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold ${
                      project.videoQuality === q ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={savingSetup}
                onClick={handleSaveTiming}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {savingSetup ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>Simpan Tetapan</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: ARKIB & FAIL */}
        {bottomTab === 'vault' && onClearVault && (
          <div className="mt-4">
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
          </div>
        )}

        {/* TAB 4: KAPSYEN & HASHTAG */}
        {bottomTab === 'hashtags' && tp && (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {[
              { key: 'caption', label: `Kapsyen ${platformLabel}`, value: `${tp.captionBm}\n\n${tp.hashtags}` },
              { key: 'pinned', label: 'Komen Pinned → Domain', value: tp.pinnedCommentBm },
              { key: 'bio', label: 'Ayat Bio / Pautan', value: tp.bioLineBm },
            ].map((item) => (
              <div key={item.key} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => copyValue(item.key, item.value)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB]"
                  >
                    {copiedKey === item.key ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === item.key ? 'Disalin' : 'Salin'}</span>
                  </button>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-400">{item.value}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
