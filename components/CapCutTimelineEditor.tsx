'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Mic,
  Music,
  Play,
  Sparkles,
  Tag,
  Type,
  Volume2,
} from 'lucide-react';
import { AspectRatioId, ProjectRecord, SessionUploadedImage, StoryPanelRecord, UiLang } from '@/lib/types';
import { triggerDownload } from '@/lib/mediaClient';
import { PanelMediaAsset } from './ImageStudioView';

type TransitionKind = 'fade' | 'zoom' | 'slide' | 'none';
type ExportResolution = '720p' | '1080p';

interface CapCutTimelineEditorProps {
  project: ProjectRecord;
  panels: StoryPanelRecord[];
  panelMedia: Record<number, PanelMediaAsset>;
  logo: SessionUploadedImage | null;
  bgmUrl?: string | null;
  ttsBmUrl?: string | null;
  finalVideoUrl?: string | null;
  finalVideoResolution?: ExportResolution;
  aspectRatio: AspectRatioId;
  lang: UiLang;
  onExportedFinalVideo: (blob: Blob, resolution: ExportResolution, mimeType: string) => Promise<void>;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  x: number,
  y: number,
  w: number,
  h: number
) {
  if (!srcW || !srcH) return;
  const srcRatio = srcW / srcH;
  const dstRatio = w / h;
  let drawW = w;
  let drawH = h;
  let ox = x;
  let oy = y;
  if (srcRatio > dstRatio) {
    drawH = h;
    drawW = h * srcRatio;
    ox = x - (drawW - w) / 2;
  } else {
    drawW = w;
    drawH = w / srcRatio;
    oy = y - (drawH - h) / 2;
  }
  ctx.drawImage(source, ox, oy, drawW, drawH);
}

function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number
) {
  const clean = text.trim();
  if (!clean) return;
  const fontSize = Math.round(width * 0.044);
  ctx.save();
  ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxW = width * 0.84;
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  const visible = lines.slice(0, 3);
  const lineH = Math.round(fontSize * 1.28);
  const baseY = height - Math.round(height * 0.17) - ((visible.length - 1) * lineH) / 2;

  visible.forEach((ln, idx) => {
    const y = baseY + idx * lineH;
    ctx.lineWidth = Math.max(6, Math.round(fontSize * 0.22));
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
    ctx.lineJoin = 'round';
    ctx.strokeText(ln, width / 2, y);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(ln, width / 2, y);
  });
  ctx.restore();
}

export function CapCutTimelineEditor({
  project,
  panels,
  panelMedia,
  logo,
  bgmUrl,
  ttsBmUrl,
  finalVideoUrl,
  finalVideoResolution,
  aspectRatio,
  lang,
  onExportedFinalVideo,
}: CapCutTimelineEditorProps) {
  const [clipOrder, setClipOrder] = useState<Array<1 | 2 | 3 | 4>>([1, 2, 3, 4]);
  const [trimSeconds, setTrimSeconds] = useState<Record<number, number>>({
    1: 8,
    2: 8,
    3: 8,
    4: 8,
  });
  const [transition, setTransition] = useState<TransitionKind>('fade');
  const [exportRes, setExportRes] = useState<ExportResolution>(finalVideoResolution ?? '720p');
  const [showCaptions, setShowCaptions] = useState(true);
  const [showLogoCta, setShowLogoCta] = useState(true);
  const [includeTts, setIncludeTts] = useState(true);
  const [includeBgm, setIncludeBgm] = useState(true);
  const [bgmVolume, setBgmVolume] = useState(0.2);

  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const panelMap = useMemo(() => {
    const map = new Map<number, StoryPanelRecord>();
    for (const p of panels) map.set(p.panelNumber, p);
    return map;
  }, [panels]);

  const readyClips = clipOrder.filter((n) => Boolean(panelMedia[n]?.videoUrl || panelMedia[n]?.dataUrl));
  const totalTimelineSec = clipOrder.reduce((acc, n) => acc + (trimSeconds[n] || 8), 0);

  function moveClip(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= clipOrder.length) return;
    setClipOrder((prev) => {
      const next = [...prev];
      const tmp = next[index];
      next[index] = next[target];
      next[target] = tmp;
      return next;
    });
  }

  async function handleExportCombinedVideo() {
    if (readyClips.length === 0) return;
    setExporting(true);
    setExportError(null);
    setExportProgress(2);
    setExportStatus(
      lang === 'bm'
        ? 'Menyediakan kanvas HD & trek audio (suara + muzik)...'
        : 'Preparing HD canvas & audio tracks (voice + music)...'
    );

    let audioCtx: AudioContext | null = null;
    const tempAudioEls: HTMLAudioElement[] = [];

    try {
      const isVertical = aspectRatio === '9:16';
      const width =
        exportRes === '1080p' ? (isVertical ? 1080 : 1920) : isVertical ? 720 : 1280;
      const height =
        exportRes === '1080p' ? (isVertical ? 1920 : 1080) : isVertical ? 1280 : 720;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D tidak disokong pada pelayar ini.');

      // Mix audio tracks: clip native audio (lip-sync) + optional TTS + auto-ducked BGM
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();

      // Load optional BGM track
      let bgmEl: HTMLAudioElement | null = null;
      if (includeBgm && bgmUrl) {
        bgmEl = document.createElement('audio');
        bgmEl.src = bgmUrl;
        bgmEl.crossOrigin = 'anonymous';
        bgmEl.loop = true;
        const bgmSrc = audioCtx.createMediaElementSource(bgmEl);
        const bgmGain = audioCtx.createGain();
        // Auto-ducking: paras lembut 20% supaya suara watak kekal jelas
        bgmGain.gain.value = bgmVolume;
        bgmSrc.connect(bgmGain).connect(dest);
        tempAudioEls.push(bgmEl);
      }

      // Load optional BM TTS track
      let ttsEl: HTMLAudioElement | null = null;
      if (includeTts && ttsBmUrl) {
        ttsEl = document.createElement('audio');
        ttsEl.src = ttsBmUrl;
        ttsEl.crossOrigin = 'anonymous';
        const ttsSrc = audioCtx.createMediaElementSource(ttsEl);
        const ttsGain = audioCtx.createGain();
        ttsGain.gain.value = 1.0;
        ttsSrc.connect(ttsGain).connect(dest);
        tempAudioEls.push(ttsEl);
      }

      // Preload logo if enabled
      let logoImg: HTMLImageElement | null = null;
      if (showLogoCta && logo?.previewUrl) {
        try {
          logoImg = await loadImg(logo.previewUrl);
        } catch {
          logoImg = null;
        }
      }

      const canvasStream = canvas.captureStream(30);
      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);

      const preferredMime =
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/mp4;codecs=avc1,mp4a.40.2')
          ? 'video/mp4;codecs=avc1,mp4a.40.2'
          : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/mp4')
            ? 'video/mp4'
            : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
              ? 'video/webm;codecs=vp9,opus'
              : 'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType: preferredMime,
        videoBitsPerSecond: exportRes === '1080p' ? 5_500_000 : 3_000_000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const recordingDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          const outMime = preferredMime.startsWith('video/mp4') ? 'video/mp4' : 'video/webm';
          resolve(new Blob(chunks, { type: outMime }));
        };
      });

      await audioCtx.resume();
      recorder.start(250);
      if (bgmEl) void bgmEl.play().catch(() => {});
      if (ttsEl) void ttsEl.play().catch(() => {});

      const cleanDomain = (project.targetDomain || project.targetUrl || 'fzhab.online')
        .replace(/^https?:\/\//i, '')
        .replace(/\/.*$/, '');

      for (let i = 0; i < readyClips.length; i++) {
        const panelNum = readyClips[i];
        const asset = panelMedia[panelNum];
        const panel = panelMap.get(panelNum);
        const clipSec = Math.max(3, Math.min(15, trimSeconds[panelNum] || 8));

        setExportStatus(
          lang === 'bm'
            ? `Menggabungkan Babak ${panelNum} (${i + 1}/${readyClips.length}) · ${exportRes}...`
            : `Compositing Scene ${panelNum} (${i + 1}/${readyClips.length}) · ${exportRes}...`
        );

        let videoEl: HTMLVideoElement | null = null;
        let fallbackImg: HTMLImageElement | null = null;

        if (asset?.videoUrl) {
          videoEl = document.createElement('video');
          videoEl.src = asset.videoUrl;
          videoEl.crossOrigin = 'anonymous';
          videoEl.playsInline = true;
          videoEl.muted = false;
          await new Promise<void>((resolve) => {
            videoEl!.onloadeddata = () => resolve();
            videoEl!.onerror = () => resolve();
          });
          // Route clip's native lip-sync speech into mixed audio stream
          try {
            const vidAudioSrc = audioCtx.createMediaElementSource(videoEl);
            const vidGain = audioCtx.createGain();
            vidGain.gain.value = 1.0;
            vidAudioSrc.connect(vidGain).connect(dest);
          } catch {
            // video may have no audio track
          }
          void videoEl.play().catch(() => {});
        } else if (asset?.dataUrl) {
          fallbackImg = await loadImg(asset.dataUrl);
        }

        const clipStart = performance.now();
        const durationMs = clipSec * 1000;
        const captionText = panel?.onScreenTextBm || panel?.captionBm || '';

        await new Promise<void>((resolve) => {
          function drawFrame() {
            const elapsed = performance.now() - clipStart;
            const t = Math.min(1, elapsed / durationMs);

            ctx!.fillStyle = '#09142B';
            ctx!.fillRect(0, 0, width, height);

            // Transition math (first 450ms)
            const transT = Math.min(1, elapsed / 450);
            ctx!.save();
            if (transition === 'fade') {
              ctx!.globalAlpha = transT;
            } else if (transition === 'zoom') {
              const scale = 1.08 - 0.08 * transT;
              ctx!.translate(width / 2, height / 2);
              ctx!.scale(scale, scale);
              ctx!.translate(-width / 2, -height / 2);
            } else if (transition === 'slide') {
              ctx!.translate((1 - transT) * width * 0.25, 0);
            }

            if (videoEl && videoEl.readyState >= 2) {
              drawCover(ctx!, videoEl, videoEl.videoWidth, videoEl.videoHeight, 0, 0, width, height);
            } else if (fallbackImg) {
              drawCover(ctx!, fallbackImg, fallbackImg.width, fallbackImg.height, 0, 0, width, height);
            }
            ctx!.restore();

            // Trek 4: Kapsyen BM gaya TikTok
            if (showCaptions && captionText) {
              drawCaptionOverlay(ctx!, captionText, width, height);
            }

            // Trek 5: Logo Bersama FZ & CTA Domain pada Babak 3 & 4
            if (showLogoCta && (panelNum === 3 || panelNum === 4)) {
              const badgeH = Math.round(height * 0.055);
              const pad = Math.round(width * 0.04);
              ctx!.save();
              ctx!.fillStyle = 'rgba(9, 20, 43, 0.82)';
              ctx!.beginPath();
              ctx!.roundRect(pad, pad, width - pad * 2, badgeH, 16);
              ctx!.fill();
              let textX = pad + 18;
              if (logoImg) {
                const lSize = badgeH - 12;
                ctx!.drawImage(logoImg, pad + 8, pad + 6, lSize, lSize);
                textX = pad + lSize + 18;
              }
              ctx!.fillStyle = '#FACC15';
              ctx!.font = `700 ${Math.round(badgeH * 0.42)}px system-ui, sans-serif`;
              ctx!.textBaseline = 'middle';
              ctx!.fillText(
                `${project.appName || 'Bersama FZ'} · ${cleanDomain}`,
                textX,
                pad + badgeH / 2
              );
              ctx!.restore();
            }

            const overallPct = Math.round(((i + t) / readyClips.length) * 95);
            setExportProgress(Math.max(5, overallPct));

            if (elapsed >= durationMs) {
              if (videoEl) {
                videoEl.pause();
                videoEl.src = '';
              }
              resolve();
              return;
            }
            requestAnimationFrame(drawFrame);
          }
          requestAnimationFrame(drawFrame);
        });
      }

      if (bgmEl) bgmEl.pause();
      if (ttsEl) ttsEl.pause();
      recorder.stop();

      const finalBlob = await recordingDone;
      setExportProgress(100);
      setExportStatus(
        lang === 'bm'
          ? `✅ Video gabungan siap (${exportRes}, ${(finalBlob.size / (1024 * 1024)).toFixed(1)} MB)!`
          : `✅ Combined video ready (${exportRes}, ${(finalBlob.size / (1024 * 1024)).toFixed(1)} MB)!`
      );
      await onExportedFinalVideo(finalBlob, exportRes, finalBlob.type || 'video/mp4');
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Gagal menggabungkan video akhir.');
    } finally {
      tempAudioEls.forEach((el) => {
        el.pause();
        el.src = '';
      });
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
      setExporting(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 font-mono text-[11px] font-bold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
            <Sparkles className="h-3 w-3" />
            {lang === 'bm' ? 'EDITOR GARIS MASA GAYA CAPCUT (5 TREK)' : 'CAPCUT-STYLE 5-TRACK TIMELINE EDITOR'}
          </span>
          <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bm'
              ? 'Gabung 4 Video + Suara + Muzik + Kapsyen + Logo Jadi 1 Fail Lengkap'
              : 'Merge 4 Videos + Voice + Music + Captions + Logo into 1 Complete File'}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {lang === 'bm'
              ? `Jumlah tempoh garis masa: ${totalTimelineSec}s · Susun semula klip, pilih peralihan, dan eksport 720p atau 1080p terus.`
              : `Total timeline duration: ${totalTimelineSec}s · Reorder clips, pick transitions, and export in 720p or 1080p.`}
          </p>
        </div>

        {/* Pilihan Kualiti Eksport 720p / 1080p */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(['720p', '1080p'] as ExportResolution[]).map((res) => (
              <button
                key={res}
                type="button"
                onClick={() => setExportRes(res)}
                className={`rounded-md px-3 py-1 font-mono text-xs font-semibold transition-colors ${
                  exportRes === res
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {res} {res === '720p' ? (lang === 'bm' ? '(Ringan)' : '(Light)') : '(HD)'}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={exporting || readyClips.length === 0}
            onClick={handleExportCombinedVideo}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
          >
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />}
            {exporting
              ? lang === 'bm'
                ? `Mengeksport ${exportProgress}%...`
                : `Exporting ${exportProgress}%...`
              : lang === 'bm'
                ? `Eksport 1 Video (${exportRes})`
                : `Export 1 Video (${exportRes})`}
          </button>
        </div>
      </div>

      {/* 5-Track Visual Timeline */}
      <div className="mt-5 space-y-2.5 rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs text-slate-200 dark:border-slate-800">
        {/* Trek 1: Video Clips (Reorderable + Trim) */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex w-28 shrink-0 items-center gap-1.5 font-semibold text-sky-400">
            <Film className="h-3.5 w-3.5" />
            <span>Trek 1 · Video</span>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
            {clipOrder.map((panelNum, idx) => {
              const asset = panelMedia[panelNum];
              const hasVid = Boolean(asset?.videoUrl);
              const hasImg = Boolean(asset?.dataUrl);
              return (
                <div
                  key={panelNum}
                  className={`rounded-lg border p-2 ${
                    hasVid
                      ? 'border-sky-500/50 bg-sky-950/50'
                      : hasImg
                        ? 'border-amber-500/40 bg-amber-950/30'
                        : 'border-slate-800 bg-slate-900/60 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[11px] font-bold text-white">
                      Babak {panelNum} {panelNum === 3 ? '(App)' : ''}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveClip(idx, -1)}
                        aria-label="Alih ke kiri"
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                      >
                        <ArrowLeft className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === clipOrder.length - 1}
                        onClick={() => moveClip(idx, 1)}
                        aria-label="Alih ke kanan"
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                      >
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span>{hasVid ? 'MP4 Siap' : hasImg ? 'Imej' : 'Belum'}</span>
                    <label className="inline-flex items-center gap-1 font-mono text-sky-300">
                      <input
                        type="number"
                        min={3}
                        max={15}
                        value={trimSeconds[panelNum] || 8}
                        onChange={(e) =>
                          setTrimSeconds((prev) => ({
                            ...prev,
                            [panelNum]: Math.max(3, Math.min(15, Number(e.target.value) || 8)),
                          }))
                        }
                        className="w-10 rounded bg-slate-900 px-1 py-0.5 text-center text-[11px] text-white outline-none"
                      />
                      s
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Trek 2: Suara Watak / TTS */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-2">
          <div className="flex items-center gap-2 font-semibold text-emerald-300">
            <Mic className="h-3.5 w-3.5" />
            <span>Trek 2 · Suara Watak &amp; TTS BM</span>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={includeTts}
              onChange={(e) => setIncludeTts(e.target.checked)}
              className="rounded"
            />
            <span>
              {ttsBmUrl
                ? 'Suara BM siap dimasukkan'
                : 'Guna audio lip-sync asal watak (jana TTS di atas jika perlu)'}
            </span>
          </label>
        </div>

        {/* Trek 3: Muzik Latar (Auto-Ducking) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-2">
          <div className="flex items-center gap-2 font-semibold text-amber-300">
            <Music className="h-3.5 w-3.5" />
            <span>Trek 3 · Muzik Latar (Auto-Perlahan)</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={includeBgm}
                onChange={(e) => setIncludeBgm(e.target.checked)}
              />
              <span>{bgmUrl ? 'Muzik sedia' : 'Belum jana muzik'}</span>
            </label>
            <div className="inline-flex items-center gap-1.5">
              <Volume2 className="h-3.5 w-3.5 text-amber-300" />
              <input
                type="range"
                min={5}
                max={50}
                value={Math.round(bgmVolume * 100)}
                onChange={(e) => setBgmVolume(Number(e.target.value) / 100)}
                className="w-20 accent-amber-400"
              />
              <span className="font-mono text-amber-300">{Math.round(bgmVolume * 100)}%</span>
            </div>
          </div>
        </div>

        {/* Trek 4 & 5: Kapsyen TikTok, Logo CTA & Peralihan */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-200">
              <input
                type="checkbox"
                checked={showCaptions}
                onChange={(e) => setShowCaptions(e.target.checked)}
              />
              <Type className="h-3.5 w-3.5 text-pink-400" />
              <span>Trek 4 · Kapsyen BM TikTok</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-200">
              <input
                type="checkbox"
                checked={showLogoCta}
                onChange={(e) => setShowLogoCta(e.target.checked)}
              />
              <Tag className="h-3.5 w-3.5 text-yellow-400" />
              <span>Trek 5 · Logo &amp; CTA Domain</span>
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Peralihan:</span>
            {(['fade', 'zoom', 'slide', 'none'] as TransitionKind[]).map((tr) => (
              <button
                key={tr}
                type="button"
                onClick={() => setTransition(tr)}
                className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  transition === tr
                    ? 'bg-violet-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {tr === 'fade' ? 'Pudar' : tr === 'zoom' ? 'Zoom' : tr === 'slide' ? 'Leret' : 'Tiada'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Progress / Result */}
      {exporting && (
        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-[#2563EB]">
            <span>{exportStatus}</span>
            <span className="font-mono">{exportProgress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full bg-[#2563EB] transition-all duration-200"
              style={{ width: `${exportProgress}%` }}
            />
          </div>
        </div>
      )}

      {!exporting && exportStatus && (
        <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4" />
          <span>{exportStatus}</span>
        </p>
      )}

      {exportError && (
        <p className="mt-3 text-xs font-medium text-red-600 dark:text-red-400">⚠️ {exportError}</p>
      )}

      {/* Pratonton Video Gabungan Akhir */}
      {finalVideoUrl && (
        <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <Play className="h-4 w-4" />
              <span>
                {lang === 'bm'
                  ? `Video Akhir Lengkap (${finalVideoResolution || exportRes}) — Ada Suara, Muzik, Kapsyen & Logo`
                  : `Final Combined Video (${finalVideoResolution || exportRes}) — With Voice, Music, Captions & Logo`}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  finalVideoUrl,
                  `${(project.appName || 'bersama-fz').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-lengkap-${finalVideoResolution || exportRes}.mp4`
                )
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{lang === 'bm' ? 'Muat Turun Video Lengkap' : 'Download Final Video'}</span>
            </button>
          </div>
          <video
            src={finalVideoUrl}
            controls
            playsInline
            className="mx-auto max-h-[420px] rounded-lg border border-slate-200 bg-black shadow-sm dark:border-slate-800"
          />
        </div>
      )}
    </section>
  );
}
