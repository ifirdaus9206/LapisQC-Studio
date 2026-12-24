import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, formatGeminiError } from '@/lib/gemini';
import { VISUAL_STYLES } from '@/lib/types';

export const maxDuration = 120;

const requestSchema = z.object({
  prompt: z.string().min(1).max(1800),
  style: z.enum(['cinematic', 'comic', 'photorealistic', 'stylized3d']),
  aspectRatio: z.enum(['9:16', '16:9']).default('9:16'),
  panelNumber: z.number().int().min(1).max(4),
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

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());
    const styleObj = VISUAL_STYLES.find((s) => s.id === body.style) ?? VISUAL_STYLES[0];

    const composedPrompt = `${body.prompt}. Style direction: ${styleObj.promptHint}. Composition framed cleanly for ${body.aspectRatio} vertical/horizontal TikTok storytelling with negative space at the bottom for clean captions. Do not render messy or garbled words.`;

    const hasRefs = Boolean(
      body.panelNumber === 3 && (body.referenceLogo || body.referenceScreenshot)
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
            ...(body.referenceScreenshot
              ? [
                  {
                    type: 'image' as const,
                    mime_type: body.referenceScreenshot.mimeType,
                    data: body.referenceScreenshot.dataBase64,
                  },
                ]
              : []),
            {
              type: 'text' as const,
              text: `Using the attached brand logo and app interface screenshot cleanly inside a modern floating smartphone mockup, create this commercial promo scene: ${composedPrompt}`,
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
