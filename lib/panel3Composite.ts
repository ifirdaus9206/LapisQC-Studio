/**
 * Client-side pixel-exact compositor for Panel 3 (App Promo & How-To).
 * Composites the REAL live app screenshot inside a clean smartphone mockup
 * over the AI-generated style backdrop, with the official brand logo,
 * domain badge, and readable Bahasa Melayu how-to caption.
 */

export interface Panel3CompositeInput {
  backdropDataUrl: string;
  appScreenshotDataUrl: string;
  logoDataUrl?: string | null;
  appName: string;
  targetDomain: string;
  stepHeadline?: string;
  aspectRatio: '9:16' | '16:9';
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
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
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  alignTop = false
) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let offsetX = x;
  let offsetY = y;

  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
    offsetX = x - (drawW - w) / 2;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    offsetY = alignTop ? y : y - (drawH - h) / 2;
  }
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

export async function composeRealAppPromoPanel3(
  input: Panel3CompositeInput
): Promise<{ dataUrl: string; dataBase64: string; mimeType: 'image/png' }> {
  const isVertical = input.aspectRatio === '9:16';
  const width = isVertical ? 720 : 1280;
  const height = isVertical ? 1280 : 720;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // 1. Stylized AI backdrop
  try {
    const bg = await loadImage(input.backdropDataUrl);
    drawCover(ctx, bg, 0, 0, width, height);
  } catch {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#09142B');
    grad.addColorStop(1, '#1E293B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle dark vignette for crisp readability
  const overlay = ctx.createLinearGradient(0, 0, 0, height);
  overlay.addColorStop(0, 'rgba(9, 20, 43, 0.72)');
  overlay.addColorStop(0.5, 'rgba(9, 20, 43, 0.42)');
  overlay.addColorStop(1, 'rgba(9, 20, 43, 0.84)');
  ctx.fillStyle = overlay;
  ctx.fillRect(0, 0, width, height);

  // 2. Top Brand Header (Official Logo + App Name + Domain)
  const headerY = isVertical ? 44 : 28;
  const headerH = isVertical ? 96 : 78;
  const headerW = isVertical ? width - 72 : 520;
  const headerX = isVertical ? 36 : 48;

  ctx.save();
  drawRoundedRect(ctx, headerX, headerY, headerW, headerH, 24);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.stroke();

  let textStartX = headerX + 24;
  if (input.logoDataUrl) {
    try {
      const logoImg = await loadImage(input.logoDataUrl);
      const logoSize = headerH - 22;
      const logoX = headerX + 14;
      const logoY = headerY + 11;
      ctx.save();
      drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, logoSize / 2);
      ctx.clip();
      drawCover(ctx, logoImg, logoX, logoY, logoSize, logoSize);
      ctx.restore();
      textStartX = logoX + logoSize + 16;
    } catch {
      // skip logo if failed
    }
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${isVertical ? 26 : 23}px system-ui, -apple-system, sans-serif`;
  ctx.fillText((input.appName || 'Aplikasi Rasmi').slice(0, 28), textStartX, headerY + (isVertical ? 42 : 34));

  ctx.fillStyle = '#FACC15';
  ctx.font = `600 ${isVertical ? 19 : 16}px ui-monospace, SFMono-Regular, monospace`;
  const cleanDomain = (input.targetDomain || '').replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  ctx.fillText(cleanDomain.slice(0, 34), textStartX, headerY + (isVertical ? 72 : 60));
  ctx.restore();

  // 3. Sleek Modern Smartphone Frame with 100% REAL App Screenshot
  const phoneW = isVertical ? 430 : 300;
  const phoneH = isVertical ? 840 : 585;
  const phoneX = isVertical ? Math.round((width - phoneW) / 2) : width - phoneW - 72;
  const phoneY = isVertical ? 172 : Math.round((height - phoneH) / 2);

  // Drop shadow behind phone
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  drawRoundedRect(ctx, phoneX, phoneY, phoneW, phoneH, 46);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.restore();

  // Metallic phone border
  ctx.save();
  drawRoundedRect(ctx, phoneX, phoneY, phoneW, phoneH, 46);
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.stroke();

  // Inner screen clip with REAL pixel-exact screenshot
  const pad = 12;
  const screenX = phoneX + pad;
  const screenY = phoneY + pad;
  const screenW = phoneW - pad * 2;
  const screenH = phoneH - pad * 2;

  drawRoundedRect(ctx, screenX, screenY, screenW, screenH, 36);
  ctx.clip();

  try {
    const shot = await loadImage(input.appScreenshotDataUrl);
    drawCover(ctx, shot, screenX, screenY, screenW, screenH, true);
  } catch {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(screenX, screenY, screenW, screenH);
  }

  // Subtle top Dynamic Island notch
  const notchW = Math.round(screenW * 0.28);
  const notchH = 18;
  drawRoundedRect(ctx, screenX + (screenW - notchW) / 2, screenY + 10, notchW, notchH, 9);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fill();
  ctx.restore();

  // 4. Bottom (or Left on 16:9) Crisp "Paparan Sebenar App · Cara Guna" Callout Card
  const cardX = isVertical ? 36 : 48;
  const cardW = isVertical ? width - 72 : 520;
  const cardH = isVertical ? 190 : 280;
  const cardY = isVertical ? height - cardH - 42 : 148;

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.stroke();

  // Badge
  ctx.fillStyle = '#38BDF8';
  ctx.font = `700 ${isVertical ? 18 : 17}px system-ui, -apple-system, sans-serif`;
  ctx.fillText('✓ PAPARAN SEBENAR APP · CARA GUNA', cardX + 24, cardY + 38);

  // Wrapped headline text
  const headline = (
    input.stepHeadline ||
    `Buka ${cleanDomain || input.appName} & cuba percuma dalam beberapa saat!`
  ).trim();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${isVertical ? 24 : 25}px system-ui, -apple-system, sans-serif`;

  const words = headline.split(/\s+/);
  const maxLineW = cardW - 48;
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxLineW && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  lines.slice(0, 3).forEach((line, idx) => {
    ctx.fillText(line, cardX + 24, cardY + 78 + idx * (isVertical ? 34 : 36));
  });
  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png');
  const dataBase64 = dataUrl.replace(/^data:image\/png;base64,/, '');
  return { dataUrl, dataBase64, mimeType: 'image/png' };
}
