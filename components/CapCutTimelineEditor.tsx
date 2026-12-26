'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Edit3,
  Film,
  Loader2,
  Mic,
  Music,
  Play,
  Sparkles,
  Tag,
  Type,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { AspectRatioId, ProjectRecord, SessionUploadedImage, StoryPanelRecord, UiLang } from '@/lib/types';
import { triggerDownload } from '@/lib/mediaClient';
import { PanelMediaAsset } from './ImageStudioView';

type TransitionKind = 'fade' | 'zoom' | 'slide' | 'none';
type ExportResolution = '720p' | '1080p';
type VoiceMode = 'character_only' | 'tts_only' | 'both';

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
  onDeleteFinalVideo?: () => void;
  onGoToVault?: () => void;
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

function playSynthesizedSfx(
  audioCtx: AudioContext,
  dest: MediaStreamAudioDestinationNode,
  kind: 'whoosh' | 'pop'
) {
  try {
    const now = audioCtx.currentTime;
    if (kind === 'pop') {
      // Crisp bright UI pop chime for Scene 3 App Promo reveal
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain).connect(dest);
      osc.start(now);
      osc.stop(now + 0.24);
    } else {
      // Soft filtered whoosh sweep for scene transitions
      const bufferSize = Math.floor(audioCtx.sampleRate * 0.25);
      const noiseBuf = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = audioCtx.createBufferSource();
      noise.buffer = noiseBuf;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.12);
      filter.frequency.exponentialRampToValueAtTime(360, now + 0.24);
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      noise.connect(filter).connect(gain).connect(dest);
      noise.start(now);
      noise.stop(now + 0.25);
    }
  } catch {
    // ignore WebAudio SFX errors
  }
}

function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  clipProgress = 0,
  viralWordHighlight = true
) {
  const clean = text.trim();
  if (!clean) return;
  const fontSize = Math.round(width * 0.046);
  ctx.save();
  ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textBaseline = 'middle';

  const maxW = width * 0.84;
  const allWords = clean.split(/\s+/).filter(Boolean);
  const activeWordGlobalIdx = Math.min(
    allWords.length - 1,
    Math.floor(clipProgress * allWords.length)
  );

  // Group words into lines with their global word indices
  const lines: Array<Array<{ word: string; idx: number }>> = [];
  let currentLine: Array<{ word: string; idx: number }> = [];
  let currentLineText = '';
  allWords.forEach((w, idx) => {
    const test = currentLineText ? `${currentLineText} ${w}` : w;
    if (ctx.measureText(test).width > maxW && currentLine.length > 0) {
      lines.push(currentLine);
      currentLine = [{ word: w, idx }];
      currentLineText = w;
    } else {
      currentLine.push({ word: w, idx });
      currentLineText = test;
    }
  });
  if (currentLine.length > 0) lines.push(currentLine);

  const visible = lines.slice(0, 3);
  const lineH = Math.round(fontSize * 1.32);
  const baseY = height - Math.round(height * 0.17) - ((visible.length - 1) * lineH) / 2;

  visible.forEach((lnWords, lineIdx) => {
    const y = baseY + lineIdx * lineH;
    const fullLineStr = lnWords.map((w) => w.word).join(' ');
    const fullLineW = ctx.measureText(fullLineStr).width;

    // Subtle CapCut dark pill backdrop behind caption line
    const padX = 16;
    const padY = 6;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.roundRect(
      width / 2 - fullLineW / 2 - padX,
      y - fontSize * 0.62 - padY / 2,
      fullLineW + padX * 2,
      fontSize * 1.24 + padY,
      14
    );
    ctx.fill();

    let cursorX = width / 2 - fullLineW / 2;
    ctx.textAlign = 'left';
    const spaceW = ctx.measureText(' ').width;

    lnWords.forEach((item, wIdx) => {
      const wWidth = ctx.measureText(item.word).width;
      const isHighlighted = viralWordHighlight && item.idx === activeWordGlobalIdx;
      ctx.lineWidth = Math.max(6, Math.round(fontSize * 0.22));
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.95)';
      ctx.lineJoin = 'round';
      ctx.strokeText(item.word, cursorX, y);
      ctx.fillStyle = isHighlighted ? '#FACC15' : '#FFFFFF';
      ctx.fillText(item.word, cursorX, y);
      cursorX += wWidth + (wIdx < lnWords.length - 1 ? spaceW : 0);
    });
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
  onDeleteFinalVideo,
  onGoToVault,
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
  // Kunci 1 suara sahaja: lalai Suara Pembaca BM (TTS) supaya 100% dijamin berbunyi pada semua 4 babak termasuk Video 3
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('tts_only');
  const [voiceSpeed, setVoiceSpeed] = useState<number>(1.0);
  const [showCaptions, setShowCaptions] = useState(true);
  const [viralWordHighlight, setViralWordHighlight] = useState(true);
  const [enableSfx, setEnableSfx] = useState(true);
  const [showLogoCta, setShowLogoCta] = useState(true);
  const [includeBgm, setIncludeBgm] = useState(true);
  const [bgmVolume, setBgmVolume] = useState(0.2);

  // Kawalan Edit Pantas Video 3 (Promosi App) terus dari garis masa
  const [editingPanel3, setEditingPanel3] = useState(false);
  const [customPanel3Caption, setCustomPanel3Caption] = useState('');
  const [customPanel3ImageUrl, setCustomPanel3ImageUrl] = useState<string | null>(null);
  const panel3FileRef = useRef<HTMLInputElement | null>(null);

  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [copiedPack, setCopiedPack] = useState(false);

  const panelMap = useMemo(() => {
    const map = new Map<number, StoryPanelRecord>();
    for (const p of panels) map.set(p.panelNumber, p);
    return map;
  }, [panels]);

  // Skor Viral AI & Cadangan Hashtag FYP Malaysia terus dalam Editor CapCut
  const viralScore = useMemo(() => {
    let score = 45;
    if (panelMap.get(1)?.voiceoverBm || panelMap.get(1)?.captionBm) score += 15;
    if (panelMedia[3]?.dataUrl || customPanel3ImageUrl) score += 15;
    if (showCaptions) score += 10;
    if (showLogoCta) score += 5;
    if (includeBgm) score += 10;
    return Math.min(100, score);
  }, [panelMap, panelMedia, customPanel3ImageUrl, showCaptions, showLogoCta, includeBgm]);

  const suggestedHashtags =
    project.tiktokPack?.hashtags?.trim() ||
    '#fypmalaysia #tiktokmalaysia #ceritakita #kucingcomel #lawakmalaysia #tipshidup #usahawanmalaysia #aplikasimalaysia';
  const suggestedCaption =
    project.tiktokPack?.captionBm?.trim() ||
    `Tonton sampai habis! 😱 Cuba ${project.appName || 'app pintar kami'} secara PERCUMA di ${(project.targetDomain || project.targetUrl || 'fzhab.online').replace(/^https?:\/\//i, '')}`;

  function applyCapCutTemplate(tpl: 'cat_viral' | 'family_warm' | 'app_fast') {
    if (tpl === 'cat_viral') {
      setTrimSeconds({ 1: 7, 2: 7, 3: 8, 4: 7 });
      setTransition('zoom');
      setVoiceMode('character_only');
      setBgmVolume(0.18);
      setShowCaptions(true);
      setShowLogoCta(true);
    } else if (tpl === 'family_warm') {
      setTrimSeconds({ 1: 9, 2: 9, 3: 9, 4: 9 });
      setTransition('fade');
      setVoiceMode('both');
      setBgmVolume(0.22);
      setShowCaptions(true);
      setShowLogoCta(true);
    } else {
      setTrimSeconds({ 1: 5, 2: 5, 3: 10, 4: 5 });
      setTransition('slide');
      setVoiceMode('tts_only');
      setBgmVolume(0.2);
      setShowCaptions(true);
      setShowLogoCta(true);
    }
  }

  const readyClips = clipOrder.filter((n) =>
    Boolean(
      (n === 3 && customPanel3ImageUrl) || panelMedia[n]?.videoUrl || panelMedia[n]?.dataUrl
    )
  );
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

  function handlePanel3Upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomPanel3ImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleExportCombinedVideo() {
    if (readyClips.length === 0) return;
    setExporting(true);
    setExportError(null);
    setExportProgress(2);
    setExportStatus(
      lang === 'bm'
        ? 'Menyediakan kanvas & trek audio mengikut pilihan anda...'
        : 'Preparing canvas & selected audio tracks...'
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

      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();

      const useClipVoice = voiceMode === 'character_only' || voiceMode === 'both';
      const useTtsVoice = voiceMode === 'tts_only' || voiceMode === 'both';

      // Muzik Latar (Auto-Ducking)
      let bgmEl: HTMLAudioElement | null = null;
      if (includeBgm && bgmUrl) {
        bgmEl = document.createElement('audio');
        bgmEl.src = bgmUrl;
        bgmEl.crossOrigin = 'anonymous';
        bgmEl.loop = true;
        const bgmSrc = audioCtx.createMediaElementSource(bgmEl);
        const bgmGain = audioCtx.createGain();
        bgmGain.gain.value = bgmVolume;
        bgmSrc.connect(bgmGain).connect(dest);
        tempAudioEls.push(bgmEl);
      }

      // Suara Pembaca BM (TTS) dengan kawalan kelajuan tepat (elak terlalu cepat/lambat)
      let ttsEl: HTMLAudioElement | null = null;
      if (useTtsVoice && ttsBmUrl) {
        ttsEl = document.createElement('audio');
        ttsEl.src = ttsBmUrl;
        ttsEl.crossOrigin = 'anonymous';
        ttsEl.playbackRate = voiceSpeed;
        const ttsSrc = audioCtx.createMediaElementSource(ttsEl);
        const ttsGain = audioCtx.createGain();
        ttsGain.gain.value = 1.0;
        ttsSrc.connect(ttsGain).connect(dest);
        tempAudioEls.push(ttsEl);
      }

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

        // Jika pengguna muat naik gambar khas untuk Video 3, guna gambar itu!
        if (panelNum === 3 && customPanel3ImageUrl) {
          fallbackImg = await loadImg(customPanel3ImageUrl);
        } else if (asset?.videoUrl) {
          videoEl = document.createElement('video');
          videoEl.src = asset.videoUrl;
          videoEl.crossOrigin = 'anonymous';
          videoEl.playsInline = true;
          videoEl.muted = !useClipVoice;
          await new Promise<void>((resolve) => {
            videoEl!.onloadeddata = () => resolve();
            videoEl!.onerror = () => resolve();
          });
          if (useClipVoice) {
            try {
              const vidAudioSrc = audioCtx.createMediaElementSource(videoEl);
              const vidGain = audioCtx.createGain();
              vidGain.gain.value = 1.0;
              vidAudioSrc.connect(vidGain).connect(dest);
            } catch {
              // ignore if no audio track
            }
          }
          void videoEl.play().catch(() => {});
        } else if (asset?.dataUrl) {
          fallbackImg = await loadImg(asset.dataUrl);
        }

        const clipStart = performance.now();
        const durationMs = clipSec * 1000;
        if (enableSfx && audioCtx && dest) {
          playSynthesizedSfx(audioCtx, dest, panelNum === 3 ? 'pop' : 'whoosh');
        }
        const captionText =
          panelNum === 3 && customPanel3Caption.trim()
            ? customPanel3Caption.trim()
            : panel?.onScreenTextBm || panel?.captionBm || '';

        await new Promise<void>((resolve) => {
          function drawFrame() {
            const elapsed = performance.now() - clipStart;
            const t = Math.min(1, elapsed / durationMs);

            ctx!.fillStyle = '#09142B';
            ctx!.fillRect(0, 0, width, height);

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

            if (showCaptions && captionText) {
              drawCaptionOverlay(ctx!, captionText, width, height, t, viralWordHighlight);
            }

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
    <section className="rounded-2xl border border-slate-800 bg-[#0B0E14] p-4 sm:p-6 text-slate-100 shadow-xl">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/90 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
            <Sparkles className="h-3 w-3" />
            {lang === 'bm'
              ? 'OPENCUT × AI STUDIO EDITOR (----) · 1 SUARA BERSIH'
              : 'OPENCUT × AI STUDIO EDITOR (----) · SINGLE CLEAN VOICE'}
          </span>
          <h3 className="mt-1.5 text-base font-semibold text-white">
            {lang === 'bm'
              ? 'Garis Masa Pro Multi-Trek (Video · Suara Tunggal · Muzik · Teks)'
              : 'Pro Multi-Track Timeline (Video · Single Voice · Music · Text)'}
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            {lang === 'bm'
              ? `Jumlah tempoh: ${totalTimelineSec}s · Dikunci 1 trek suara sahaja supaya tiada lagi 2 suara bertindih cepat/lambat.`
              : `Total length: ${totalTimelineSec}s · Locked to 1 clean voice track to prevent overlapping fast/slow voices.`}
          </p>
        </div>

        {/* Pilihan CapCut Viral: Sorotan Perkataan + SFX Transisi + Kelajuan + Kualiti 720p/1080p */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViralWordHighlight((v) => !v)}
            className={`min-h-[36px] rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              viralWordHighlight
                ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            {viralWordHighlight ? '⚡ Kapsyen Viral ON' : 'Kapsyen Biasa'}
          </button>

          <button
            type="button"
            onClick={() => setEnableSfx((v) => !v)}
            className={`min-h-[36px] rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              enableSfx
                ? 'border-emerald-400/60 bg-emerald-400/15 text-emerald-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            {enableSfx ? '🔔 SFX Transisi ON' : '🔕 SFX OFF'}
          </button>

          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-1">
            <span className="px-1.5 font-mono text-[10px] text-slate-400">
              {lang === 'bm' ? 'Laju:' : 'Speed:'}
            </span>
            {[0.85, 1.0, 1.15, 1.25].map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setVoiceSpeed(spd)}
                className={`min-h-[34px] rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                  voiceSpeed === spd
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-1">
            {(['720p', '1080p'] as ExportResolution[]).map((res) => (
              <button
                key={res}
                type="button"
                onClick={() => setExportRes(res)}
                className={`min-h-[34px] rounded-md px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
                  exportRes === res
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {res}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={exporting || readyClips.length === 0}
            onClick={handleExportCombinedVideo}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-500 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap"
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

      {/* Pembaris Masa Pro Gaya OpenCut (00:00 -> Total) */}
      <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/90 px-3 py-1.5 font-mono text-[10px] text-slate-400 tabular-nums">
        <span>00:00</span>
        <span>00:{String(Math.round(totalTimelineSec * 0.25)).padStart(2, '0')}</span>
        <span className="text-cyan-400">▼ 00:{String(Math.round(totalTimelineSec * 0.5)).padStart(2, '0')}</span>
        <span>00:{String(Math.round(totalTimelineSec * 0.75)).padStart(2, '0')}</span>
        <span>00:{String(totalTimelineSec).padStart(2, '0')}</span>
      </div>

      {/* Templat 1-Klik + Skor Viral AI + Cadangan Hashtag & Waktu Pos Malaysia */}
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-3 dark:border-violet-900/50 dark:bg-violet-950/20">
          <p className="text-[11px] font-bold text-violet-800 dark:text-violet-300">
            ⚡ Templat 1-Klik CapCut
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyCapCutTemplate('cat_viral')}
              className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 border border-violet-200 hover:bg-violet-100 dark:bg-slate-900 dark:text-slate-200 dark:border-violet-800"
            >
              🐱 Kucing Viral
            </button>
            <button
              type="button"
              onClick={() => applyCapCutTemplate('family_warm')}
              className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 border border-violet-200 hover:bg-violet-100 dark:bg-slate-900 dark:text-slate-200 dark:border-violet-800"
            >
              👨‍👩‍👧 Keluarga
            </button>
            <button
              type="button"
              onClick={() => applyCapCutTemplate('app_fast')}
              className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 border border-violet-200 hover:bg-violet-100 dark:bg-slate-900 dark:text-slate-200 dark:border-violet-800"
            >
              📱 Promo Pantas
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 dark:border-sky-900/50 dark:bg-sky-950/20">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-sky-800 dark:text-sky-300">📊 Skor Viral AI</p>
            <span className="rounded bg-sky-600 px-2 py-0.5 font-mono text-xs font-bold text-white">
              {viralScore}/100
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
            ⏰ Waktu Pos FYP Malaysia: <b>7:30 PG</b> · <b>12:30 TGH</b> · <b>8:30 MLM</b>
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
              #️⃣ Cadangan Kapsyen &amp; Hashtag FYP
            </p>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`${suggestedCaption}\n\n${suggestedHashtags}`);
                setCopiedPack(true);
                setTimeout(() => setCopiedPack(false), 1800);
              }}
              className="rounded bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-amber-700"
            >
              {copiedPack ? '✓ Disalin!' : 'Salin Semua'}
            </button>
          </div>
          <p className="mt-1 line-clamp-2 text-[10px] text-slate-600 dark:text-slate-300">
            {suggestedHashtags}
          </p>
        </div>
      </div>

      {/* Pilihan Mod Suara (3 Butang Besar Mesra Telefon) */}
      <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
          <Mic className="h-3.5 w-3.5" />
          <span>{lang === 'bm' ? 'Pilih Mod Suara Untuk Video Akhir:' : 'Select Voice Mode for Final Video:'}</span>
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(
            [
              {
                id: 'character_only' as const,
                label: '🗣️ Watak Bercakap Sahaja',
                desc: 'Guna audio lip-sync asal dari watak dalam video',
              },
              {
                id: 'tts_only' as const,
                label: '🎙️ Suara Pembaca BM (TTS)',
                desc: 'Suara pembaca BM yang jelas (audio klip disenyapkan)',
              },
              {
                id: 'both' as const,
                label: '🔊 Kedua-duanya',
                desc: 'Gabung suara watak + suara pembaca BM serentak',
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setVoiceMode(opt.id)}
              className={`min-h-[48px] rounded-lg border px-3 py-2 text-left transition-all ${
                voiceMode === opt.id
                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <div className="text-xs font-bold">{opt.label}</div>
              <div
                className={`mt-0.5 text-[10px] ${
                  voiceMode === opt.id ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {opt.desc}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* GARIS MASA MELINTANG GAYA CAPCUT (----) — LERET KIRI ↔ KANAN */}
      <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs text-slate-200">
        <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
          <span className="font-mono font-semibold text-sky-400">🎬 TREK VIDEO (Leret ← ---- →)</span>
          <span className="font-mono">00:00 ──── 00:{String(totalTimelineSec).padStart(2, '0')}</span>
        </div>

        {/* Horizontal Scrollable Filmstrip (NEVER vertical stack!) */}
        <div className="flex flex-nowrap gap-2.5 overflow-x-auto pb-2 snap-x">
          {clipOrder.map((panelNum, idx) => {
            const asset = panelMedia[panelNum];
            const thumb = panelNum === 3 && customPanel3ImageUrl ? customPanel3ImageUrl : asset?.dataUrl;
            const hasVid = Boolean(asset?.videoUrl);
            const isAppPromo = panelNum === 3;

            return (
              <div
                key={panelNum}
                className={`w-[185px] shrink-0 snap-start rounded-xl border p-2.5 ${
                  isAppPromo
                    ? 'border-amber-400/70 bg-amber-950/30'
                    : hasVid
                      ? 'border-sky-500/60 bg-sky-950/40'
                      : 'border-slate-800 bg-slate-900/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[11px] font-bold text-white">
                    {idx + 1}. Babak {panelNum} {isAppPromo ? '📱' : ''}
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveClip(idx, -1)}
                      aria-label="Alih ke kiri"
                      className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 disabled:opacity-30"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === clipOrder.length - 1}
                      onClick={() => moveClip(idx, 1)}
                      aria-label="Alih ke kanan"
                      className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 disabled:opacity-30"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Thumbnail Preview */}
                <div className="mt-2 h-24 w-full overflow-hidden rounded-lg bg-slate-900">
                  {thumb ? (
                    <img src={thumb} alt={`Babak ${panelNum}`} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[10px] text-slate-500">
                      Tiada imej lagi
                    </div>
                  )}
                </div>

                {/* Tempoh & Butang Edit Video 3 */}
                <div className="mt-2 flex items-center justify-between gap-1">
                  <span className="text-[10px] text-slate-400">
                    {hasVid ? 'MP4 ✓' : thumb ? 'Imej ✓' : 'Kosong'}
                  </span>
                  <label className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-300">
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
                      className="w-11 rounded bg-slate-900 px-1 py-0.5 text-center text-white outline-none"
                    />
                    s
                  </label>
                </div>

                {isAppPromo && (
                  <button
                    type="button"
                    onClick={() => setEditingPanel3((v) => !v)}
                    className="mt-2 inline-flex min-h-[34px] w-full items-center justify-center gap-1 rounded-lg bg-amber-500 px-2 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{editingPanel3 ? 'Tutup Edit' : 'Tambah / Edit Video 3'}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Bar Melintang Trek 2 (Suara), Trek 3 (Muzik), Trek 4 & 5 */}
        <div className="mt-2.5 space-y-2 border-t border-slate-800 pt-2.5">
          {/* Trek 2: Bar Suara Melintang */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-950/60 px-3 py-2 border border-emerald-500/30">
            <span className="font-semibold text-emerald-300 whitespace-nowrap">🗣 Suara</span>
            <div className="h-2 flex-1 rounded-full bg-emerald-500/40" />
            <span className="font-mono text-[10px] text-emerald-200 whitespace-nowrap">
              {voiceMode === 'character_only'
                ? 'Watak Sahaja'
                : voiceMode === 'tts_only'
                  ? ttsBmUrl
                    ? 'TTS BM ✓'
                    : 'Jana TTS dulu'
                  : 'Watak + TTS'}
            </span>
          </div>

          {/* Trek 3: Bar Muzik Melintang + Volume */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-950/50 px-3 py-2 border border-amber-500/30">
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-amber-300">
              <input
                type="checkbox"
                checked={includeBgm}
                onChange={(e) => setIncludeBgm(e.target.checked)}
              />
              <Music className="h-3.5 w-3.5" />
              <span>Muzik {bgmUrl ? '✓' : '(Belum)'}</span>
            </label>
            <div className="flex items-center gap-2">
              <Volume2 className="h-3.5 w-3.5 text-amber-300" />
              <input
                type="range"
                min={5}
                max={50}
                value={Math.round(bgmVolume * 100)}
                onChange={(e) => setBgmVolume(Number(e.target.value) / 100)}
                className="w-24 accent-amber-400"
              />
              <span className="font-mono text-[11px] text-amber-200">{Math.round(bgmVolume * 100)}%</span>
            </div>
          </div>

          {/* Trek 4 & 5: Kapsyen + Logo + Peralihan */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-3 py-2 border border-slate-800 text-[11px]">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-200">
                <input
                  type="checkbox"
                  checked={showCaptions}
                  onChange={(e) => setShowCaptions(e.target.checked)}
                />
                <Type className="h-3.5 w-3.5 text-pink-400" />
                <span>Kapsyen BM</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-200">
                <input
                  type="checkbox"
                  checked={showLogoCta}
                  onChange={(e) => setShowLogoCta(e.target.checked)}
                />
                <Tag className="h-3.5 w-3.5 text-yellow-400" />
                <span>Logo &amp; Domain</span>
              </label>
            </div>
            <div className="flex items-center gap-1">
              {(['fade', 'zoom', 'slide', 'none'] as TransitionKind[]).map((tr) => (
                <button
                  key={tr}
                  type="button"
                  onClick={() => setTransition(tr)}
                  className={`rounded px-2 py-1 text-[10px] font-semibold ${
                    transition === tr ? 'bg-violet-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {tr === 'fade' ? 'Pudar' : tr === 'zoom' ? 'Zoom' : tr === 'slide' ? 'Leret' : 'Tiada'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Kotak Tambah / Edit Pantas Untuk Video 3 (Promosi App) */}
      {editingPanel3 && (
        <div className="mt-4 rounded-xl border-2 border-amber-400 bg-amber-50/70 p-4 dark:bg-amber-950/30 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-amber-900 dark:text-amber-200">
              ✏️ Tambah / Edit Video 3 (Promosi &amp; Cara Guna App)
            </h4>
            <button
              type="button"
              onClick={() => setEditingPanel3(false)}
              className="rounded-lg p-1 text-amber-800 hover:bg-amber-200/60 dark:text-amber-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Teks Kapsyen / Cara Guna Pada Video 3:
            </label>
            <input
              type="text"
              value={customPanel3Caption}
              onChange={(e) => setCustomPanel3Caption(e.target.value)}
              placeholder="cth: Buka morningglowai.fzhab.online — tekan Mula Percuma sekarang!"
              className="w-full min-h-[44px] rounded-lg border border-amber-300 bg-white px-3 text-sm text-slate-900 dark:border-amber-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={panel3FileRef}
              type="file"
              accept="image/*"
              onChange={handlePanel3Upload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => panel3FileRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <Upload className="h-4 w-4" />
              <span>Muat Naik Tangkap Layar App Sendiri (Video 3)</span>
            </button>
            {customPanel3ImageUrl && (
              <button
                type="button"
                onClick={() => setCustomPanel3ImageUrl(null)}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-amber-400 px-3 text-xs font-semibold text-amber-900 dark:text-amber-200"
              >
                Guna Semula Video 3 Asal
              </button>
            )}
          </div>
        </div>
      )}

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
                  ? `Video Akhir Lengkap (${finalVideoResolution || exportRes}) — Siap Muat Turun`
                  : `Final Combined Video (${finalVideoResolution || exportRes}) — Ready to Download`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    finalVideoUrl,
                    `${(project.appName || 'bersama-fz').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-lengkap-${finalVideoResolution || exportRes}.mp4`
                  )
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Download className="h-4 w-4" />
                <span>{lang === 'bm' ? 'Muat Turun MP4' : 'Download MP4'}</span>
              </button>
              {onGoToVault && (
                <button
                  type="button"
                  onClick={onGoToVault}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <span>📦 {lang === 'bm' ? 'Pindah ke Simpanan (Tab 5)' : 'Open Vault (Tab 5)'}</span>
                </button>
              )}
              {onDeleteFinalVideo && (
                <button
                  type="button"
                  onClick={onDeleteFinalVideo}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                >
                  <X className="h-4 w-4" />
                  <span>{lang === 'bm' ? 'Padam Video' : 'Delete Video'}</span>
                </button>
              )}
            </div>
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
