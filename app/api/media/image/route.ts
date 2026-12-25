import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, formatGeminiError, isSafeHttpUrl } from '@/lib/gemini';
import { VISUAL_STYLES } from '@/lib/types';

export const maxDuration = 120;

const styleNormalizer = z.preprocess((val) => {
  const raw = String(val ?? '').toLowerCase().trim();
  if (raw === '3d' || raw === 'stylized3d' || raw === 'stylized_3d') return 'stylized3d';
  if (raw === 'photo' || raw === 'photorealistic') return 'photorealistic';
  if (raw === 'comic') return 'comic';
  return 'cinematic';
}, z.enum(['cinematic', 'comic', 'photorealistic', 'stylized3d']));

const requestSchema = z.object({
  prompt: z.string().min(1).max(1800),
  style: styleNormalizer,
  aspectRatio: z.enum(['9:16', '16:9']).default('9:16'),
  panelNumber: z.number().int().min(1).max(4),
  targetUrl: z.string().max(500).optional(),
  referenceLogo: z
    .object({
      mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
      dataBase64: z.string().min(1).max(4_000_000),
    })
    .optional(),
  referenceScreenshot: z
    .object({
      mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
      dataBase64: z.string().min(1).max(6_000_000),
    })
    .optional(),
});

async function captureLiveAppScreenshot(targetUrl: string): Promise<{
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  dataBase64: string;
} | null> {
  try {
    const clean = /^https?:\/\//i.test(targetUrl.trim())
      ? targetUrl.trim()
      : `https://${targetUrl.trim()}`;
    if (!isSafeHttpUrl(clean)) return null;
    const res = await fetch(
      `https://image.thum.io/get/width/430/crop/844/noanimate/${clean}`,
      {
        headers: { 'User-Agent': 'LapisQC-Panel3Capture/1.0' },
        signal: AbortSignal.timeout(12_000),
      }
    );
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    const mimeType =
      ct === 'image/jpeg' || ct === 'image/webp' || ct === 'image/png' ? ct : 'image/png';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < 2000 || buf.byteLength > 5_000_000) return null;
    return { mimeType, dataBase64: buf.toString('base64') };
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());
    const styleObj = VISUAL_STYLES.find((s) => s.id === body.style) ?? VISUAL_STYLES[0];

    const composedPrompt = `${body.prompt}. Style direction: ${styleObj.promptHint}. Composition framed cleanly for ${body.aspectRatio} vertical/horizontal TikTok storytelling with negative space at the bottom for clean captions. Do not render messy or garbled words.`;

    // Untuk Imej 3 (Panel Promosi & Cara Guna App), auto-tangkap layar aplikasi sebenar jika tiada tangkapan skrin dimuat naik
    let effectiveScreenshot = body.referenceScreenshot;
    if (body.panelNumber === 3 && !effectiveScreenshot && body.targetUrl) {
      effectiveScreenshot = (await captureLiveAppScreenshot(body.targetUrl)) ?? undefined;
    }

    const hasRefs = Boolean(
      body.panelNumber === 3 && (body.referenceLogo || effectiveScreenshot)
    );

    const interaction = await ai.interactions.create({
      model: 'gemini-3.1-flash-lite-image',
      input: hasRefs
        ? [
            ...(body.referenceLogo
              ? [
                  {
                    type: 'image' as const,
                    mime_type: body.referenceLogo.mimeType,
                    data: body.referenceLogo.dataBase64,
                  },
                ]
              : []),
            ...(effectiveScreenshot
              ? [
                  {
                    type: 'image' as const,
                    mime_type: effectiveScreenshot.mimeType,
                    data: effectiveScreenshot.dataBase64,
                  },
                ]
              : []),
            {
              type: 'text' as const,
              text: `Using the attached official brand logo and real live app screenshot cleanly displayed inside a sleek modern smartphone mockup being demonstrated in-hand (showing clearly how to use the app screen step-by-step), create this high-trust commercial promo scene: ${composedPrompt}`,
            },
          ]
        : composedPrompt,
      response_format: {
        type: 'image',
        aspect_ratio: body.aspectRatio,
      },
      store: false,
    });

    const img = interaction.output_image;
    if (!img?.data) {
      throw new Error(`No image returned by model (status: ${interaction.status ?? 'unknown'})`);
    }

    const mimeType = img.mime_type || 'image/png';
    return NextResponse.json({
      mimeType,
      dataBase64: img.data,
      dataUrl: `data:${mimeType};base64,${img.data}`,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}
