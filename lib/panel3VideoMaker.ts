'use client';

/**
 * Pixel-Exact Real App Screenshot Video Maker for Babak 3 (App Promo & Trust Proof).
 * Renders a smooth, high-trust 9:16 or 16:9 video directly from the user's REAL app
 * screenshots + logo + domain — ZERO AI UI hallucination, ZERO garbled text, RM0 API cost.
 */

export interface Panel3VideoInput {
  screenshotDataUrls: string[];
  logoDataUrl?: string | null;
  appName: string;
  targetDomain: string;
  aspectRatio: '9:16' | '16:9';
  durationSeconds?: number;
  steps?: Array<{ titleBm?: string; titleEn?: string; onScreenText?: string }>;
  fallbackCaption?: string;
  ttsAudioUrl?: string | null;
  bgmAudioUrl?: string | null;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load screenshot image'));
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderRealScreenshotPromoVideo(input: Panel3VideoInput): Promise<Blob> {
  const isVertical = input.aspectRatio !== '16:9';
  const width = isVertical ? 720 : 1280;
  const height = isVertical ? 1280 : 720;
  const durationMs = Math.max(4, Math.min(20, input.durationSeconds || 9)) * 1000;

  const uniqueShots = input.screenshotDataUrls.filter(Boolean).slice(0, 4);
  if (uniqueShots.length === 0) {
    throw new Error('Tiada tangkapan skrin app sebenar untuk Video 3.');
  }

  const loadedShots: HTMLImageElement[] = [];
  for (const url of uniqueShots) {
    try {
      loadedShots.push(await loadHtmlImage(url));
    } catch {
      // skip invalid shot
    }
  }
  if (loadedShots.length === 0) {
    throw new Error('Gagal memuatkan tangkapan skrin app sebenar.');
  }

  let logoImg: HTMLImageElement | null = null;
  if (input.logoDataUrl) {
    try {
      logoImg = await loadHtmlImage(input.logoDataUrl);
    } catch {
      logoImg = null;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak disokong pada pelayar ini.');

  const canvasStream = canvas.captureStream(30);
  const audioCtx = new AudioContext();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }
  const audioDest = audioCtx.createMediaStreamDestination();
  const tempAudios: HTMLAudioElement[] = [];

  // Mix BM TTS voiceover directly into Video 3
  let ttsEl: HTMLAudioElement | null = null;
  if (input.ttsAudioUrl) {
    try {
      ttsEl = document.createElement('audio');
      ttsEl.src = input.ttsAudioUrl;
      ttsEl.crossOrigin = 'anonymous';
      const ttsSrc = audioCtx.createMediaElementSource(ttsEl);
      const ttsGain = audioCtx.createGain();
      ttsGain.gain.value = 1.0;
      ttsSrc.connect(ttsGain).connect(audioDest);
      tempAudios.push(ttsEl);
    } catch {
      ttsEl = null;
    }
  }

  // Mix soft BGM directly into Video 3 (or gentle WebAudio ambient pad if no BGM file yet)
  let bgmEl: HTMLAudioElement | null = null;
  const fallbackOscs: OscillatorNode[] = [];
  if (input.bgmAudioUrl) {
    try {
      bgmEl = document.createElement('audio');
      bgmEl.src = input.bgmAudioUrl;
      bgmEl.crossOrigin = 'anonymous';
      bgmEl.loop = true;
      const bgmSrc = audioCtx.createMediaElementSource(bgmEl);
      const bgmGain = audioCtx.createGain();
      bgmGain.gain.value = 0.22;
      bgmSrc.connect(bgmGain).connect(audioDest);
      tempAudios.push(bgmEl);
    } catch {
      bgmEl = null;
    }
  } else {
    // Gentle warm ambient pad so Video 3 ALWAYS has clean background music even before BGM is generated
    try {
      const padGain = audioCtx.createGain();
      padGain.gain.value = 0.045;
      padGain.connect(audioDest);
      for (const freq of [261.63, 329.63, 392.0]) {
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        osc.connect(padGain);
        osc.start();
        fallbackOscs.push(osc);
      }
    } catch {
      // ignore
    }
  }

  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const mimeCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  const chosenMime =
    mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ||
    'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: chosenMime,
    videoBitsPerSecond: 3_500_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      tempAudios.forEach((el) => {
        el.pause();
        el.src = '';
      });
      fallbackOscs.forEach((osc) => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      });
      void audioCtx.close().catch(() => {});
      resolve(new Blob(chunks, { type: chosenMime }));
    };
    recorder.onerror = () => reject(new Error('Gagal merakam Video 3 tangkapan skrin sebenar.'));
  });

  const stepLabels = (input.steps || [])
    .map((s) => (s.onScreenText || s.titleBm || s.titleEn || '').trim())
    .filter(Boolean);
  const cleanDomain = (input.targetDomain || 'fzhab.online')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const cleanApp = (input.appName || 'Bersama FZ App').slice(0, 34);

  recorder.start(200);
  if (bgmEl) void bgmEl.play().catch(() => {});
  if (ttsEl) void ttsEl.play().catch(() => {});
  const startTime = performance.now();

  await new Promise<void>((resolve) => {
    function drawFrame(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);

      // Slide index across real screenshots
      const shotIdx = Math.min(
        loadedShots.length - 1,
        Math.floor(progress * loadedShots.length)
      );
      const localProgress = (progress * loadedShots.length) - shotIdx;
      const shot = loadedShots[shotIdx];

      // 1. Premium dark gradient background
      const bg = ctx!.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, '#0B1120');
      bg.addColorStop(0.5, '#131C31');
      bg.addColorStop(1, '#0F172A');
      ctx!.fillStyle = bg;
      ctx!.fillRect(0, 0, width, height);

      // 2. Top Verified App Header Bar (Logo + App Name + Trust Pill)
      const topPad = isVertical ? 48 : 28;
      if (logoImg) {
        const logoSize = isVertical ? 64 : 48;
        ctx!.save();
        drawRoundedRect(ctx!, 36, topPad, logoSize, logoSize, 16);
        ctx!.clip();
        ctx!.drawImage(logoImg, 36, topPad, logoSize, logoSize);
        ctx!.restore();
      }

      const textX = logoImg ? (isVertical ? 114 : 98) : 36;
      ctx!.fillStyle = '#F8FAFC';
      ctx!.font = `700 ${isVertical ? 30 : 24}px system-ui, -apple-system, sans-serif`;
      ctx!.fillText(cleanApp, textX, topPad + (isVertical ? 30 : 22));

      ctx!.fillStyle = '#34D399';
      ctx!.font = `600 ${isVertical ? 20 : 16}px system-ui, -apple-system, sans-serif`;
      ctx!.fillText(`✓ Paparan Sebenar App · ${cleanDomain}`, textX, topPad + (isVertical ? 58 : 44));

      // 3. Phone Frame with PIXEL-EXACT Real Screenshot + gentle smooth zoom (1.00 -> 1.04)
      const frameW = isVertical ? Math.round(width * 0.82) : Math.round(width * 0.42);
      const frameH = isVertical ? Math.round(height * 0.67) : Math.round(height * 0.72);
      const frameX = Math.round((width - frameW) / 2);
      const frameY = isVertical ? 152 : 104;

      // Outer glow & bezel
      ctx!.save();
      ctx!.shadowColor = 'rgba(56, 189, 248, 0.28)';
      ctx!.shadowBlur = 32;
      drawRoundedRect(ctx!, frameX - 8, frameY - 8, frameW + 16, frameH + 16, 36);
      ctx!.fillStyle = '#1E293B';
      ctx!.fill();
      ctx!.restore();

      ctx!.save();
      drawRoundedRect(ctx!, frameX, frameY, frameW, frameH, 28);
      ctx!.clip();
      ctx!.fillStyle = '#0F172A';
      ctx!.fillRect(frameX, frameY, frameW, frameH);

      // Fit screenshot cleanly (contain/cover balanced so NOTHING important is cropped)
      const zoom = 1 + localProgress * 0.035;
      const imgAspect = shot.naturalWidth / Math.max(1, shot.naturalHeight);
      const boxAspect = frameW / frameH;
      let drawW = frameW * zoom;
      let drawH = frameH * zoom;
      if (imgAspect > boxAspect) {
        drawW = frameW * zoom;
        drawH = (frameW / imgAspect) * zoom;
      } else {
        drawH = frameH * zoom;
        drawW = (frameH * imgAspect) * zoom;
      }
      const dx = frameX + (frameW - drawW) / 2;
      const dy = frameY + (frameH - drawH) / 2;
      ctx!.drawImage(shot, dx, dy, drawW, drawH);
      ctx!.restore();

      // Subtle border on phone screen
      drawRoundedRect(ctx!, frameX, frameY, frameW, frameH, 28);
      ctx!.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx!.lineWidth = 3;
      ctx!.stroke();

      // 4. Bottom Step Indicator & Domain CTA Pill
      const stepText =
        stepLabels[shotIdx] ||
        input.fallbackCaption ||
        `Skrin Sebenar ${shotIdx + 1}/${loadedShots.length} · Cuba Sekarang di ${cleanDomain}`;
      const pillY = frameY + frameH + (isVertical ? 36 : 20);
      const pillW = Math.round(width * 0.88);
      const pillH = isVertical ? 96 : 62;
      const pillX = Math.round((width - pillW) / 2);

      drawRoundedRect(ctx!, pillX, pillY, pillW, pillH, 20);
      ctx!.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx!.fill();
      ctx!.strokeStyle = 'rgba(52, 211, 153, 0.65)';
      ctx!.lineWidth = 2;
      ctx!.stroke();

      ctx!.fillStyle = '#FFFFFF';
      ctx!.font = `700 ${isVertical ? 24 : 19}px system-ui, -apple-system, sans-serif`;
      ctx!.textAlign = 'center';
      ctx!.fillText(
        stepText.slice(0, 52),
        width / 2,
        pillY + (isVertical ? 42 : 28)
      );

      ctx!.fillStyle = '#93C5FD';
      ctx!.font = `600 ${isVertical ? 20 : 16}px system-ui, -apple-system, sans-serif`;
      ctx!.fillText(
        `Layari ${cleanDomain} · Percuma Dicuba`,
        width / 2,
        pillY + (isVertical ? 76 : 50)
      );
      ctx!.textAlign = 'left';

      // Progress bar along bottom edge
      ctx!.fillStyle = 'rgba(255,255,255,0.15)';
      ctx!.fillRect(0, height - 8, width, 8);
      ctx!.fillStyle = '#34D399';
      ctx!.fillRect(0, height - 8, Math.round(width * progress), 8);

      if (elapsed < durationMs) {
        requestAnimationFrame(drawFrame);
      } else {
        recorder.stop();
        resolve();
      }
    }
    requestAnimationFrame(drawFrame);
  });

  return recordingDone;
}
