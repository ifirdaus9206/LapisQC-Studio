import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { mediaBetaAi, formatGeminiError } from '@/lib/gemini';

export const maxDuration = 300;

const requestSchema = z.object({
  imageBase64: z.string().min(1).max(8_000_000),
  imageMimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']).default('image/png'),
  motionPrompt: z.string().min(1).max(1400),
  spokenDialogueBm: z.string().max(800).optional().default(''),
  actorType: z.enum(['human', 'cat', 'cartoon3d']).optional().default('human'),
  panelNumber: z.number().int().min(1).max(4).optional().default(1),
  aspectRatio: z.enum(['9:16', '16:9']).default('9:16'),
  resolution: z.enum(['360p', '720p']).default('360p'),
  durationSeconds: z.number().int().min(2).max(120).default(9),
  platformLabel: z.string().max(60).optional().default('TikTok'),
});

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());
    // Clamp native model clip render duration to reliable supported range while pacing for user's target clip length
    const nativeClipSeconds = Math.max(4, Math.min(10, body.durationSeconds));

    const dialogue = body.spokenDialogueBm.trim();
    const actorVoiceRule =
      body.actorType === 'cat'
        ? dialogue
          ? `CRITICAL TALKING CAT LIP-SYNC: The cat shown in the reference image looks directly into the camera and SPEAKS this exact Bahasa Malaysia line directly from its own moving cat mouth with a lively, expressive talking-cat voice and synchronized jaw/lip motion: "${dialogue}". STRICTLY NO off-screen human narrator and NO background voiceover!`
          : `The cat shown in the reference image looks directly into the camera and talks with expressive cat mouth lip-sync. STRICTLY NO off-screen narrator!`
        : dialogue
          ? `CRITICAL ON-SCREEN CHARACTER LIP-SYNC & VOICE GENDER LOCK: Inspect the exact character shown in the reference image — if the character is MALE, generate a natural Malaysian MALE voice speaking from his moving mouth; if FEMALE, generate a natural Malaysian FEMALE voice speaking from her moving mouth (NEVER mismatch gender!). The character looks straight into the camera and SPEAKS this exact Bahasa Malaysia line aloud from their own mouth with accurate lip-sync: "${dialogue}". STRICTLY NO off-screen background narrator!`
          : `The exact character in the reference image looks into the camera and speaks directly from their moving mouth with matching voice gender and natural lip-sync. STRICTLY NO off-screen narrator!`;

    const talkingDirective =
      body.panelNumber === 3
        ? dialogue
          ? `CRITICAL APP PROMO VIDEO WITH VOICE: Smoothly animate and zoom into the real app promo frame shown in the reference image while a clear, friendly, energetic Malaysian voice speaks this exact Bahasa Malaysia promo line aloud: "${dialogue}". Keep the app screen, logo, and fzhab.online crisp, sharp, and readable.`
          : `Smooth commercial smartphone showcase with gentle cinematic zoom highlighting the real app interface cleanly.`
        : actorVoiceRule;

    const interaction = await mediaBetaAi.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input: [
          {
            type: 'image',
            mime_type: body.imageMimeType,
            data: body.imageBase64,
          },
          {
            type: 'text',
            text: `${talkingDirective} ${body.motionPrompt}. Keep characters, colors, and style strictly consistent with the reference frame. Dynamic camera movement paced for ${body.platformLabel} (target scene ${body.durationSeconds}s).`,
          },
        ],
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: body.aspectRatio,
          duration: `${nativeClipSeconds}s`,
          resolution: body.resolution,
        },
      },
      { timeout: 300_000 }
    );

    const videoPart = interaction.output_video;
    let videoBuffer: Buffer;
    if (videoPart?.data) {
      videoBuffer = Buffer.from(videoPart.data, 'base64');
    } else if (videoPart?.uri) {
      const parsedUri = new URL(videoPart.uri);
      if (
        parsedUri.protocol !== 'https:' ||
        parsedUri.hostname !== 'generativelanguage.googleapis.com'
      ) {
        throw new Error(`Unexpected video output host: ${parsedUri.origin}`);
      }
      const upstream = await fetch(parsedUri, {
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
      });
      if (!upstream.ok) {
        throw new Error(`Video download failed: HTTP ${upstream.status}`);
      }
      videoBuffer = Buffer.from(await upstream.arrayBuffer());
    } else {
      throw new Error(
        `No video output returned (interaction status: ${interaction.status ?? 'unknown'})`
      );
    }

    return new NextResponse(new Uint8Array(videoBuffer), {
      status: 200,
      headers: {
        'Content-Type': videoPart?.mime_type || 'video/mp4',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}
