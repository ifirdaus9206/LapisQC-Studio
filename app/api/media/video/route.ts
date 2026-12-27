import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { mediaBetaAi, formatGeminiError } from '@/lib/gemini';
import { AI_MODELS, guardDailySpend } from '@/lib/aiRouter';

export const maxDuration = 300;

function sanitizeThirdPartyTerms(text: string): string {
  return text
    .replace(/\b(pixar|disney|studio ghibli|ghibli|makoto shinkai|aardman|wallace\s*&?\s*gromit|cartoon network|marvel|dc comics|netflix|snes|stardew valley)\b/gi, 'original stylized film')
    .replace(/\b(tiktok|capcut|instagram|youtube|facebook)\b/gi, 'short-form video')
    .replace(/\s+/g, ' ')
    .trim();
}

const requestSchema = z.object({
  imageBase64: z.string().min(1).max(8_000_000),
  imageMimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']).default('image/png'),
  motionPrompt: z.string().min(1).max(1400),
  spokenDialogueBm: z.string().max(800).optional().default(''),
  actorType: z.enum(['human', 'cat', 'cartoon3d']).optional().default('human'),
  characterBible: z.string().max(600).optional().default(''),
  panelNumber: z.number().int().min(1).max(4).optional().default(1),
  aspectRatio: z.enum(['9:16', '16:9']).default('9:16'),
  resolution: z.enum(['360p', '720p']).default('360p'),
  durationSeconds: z.number().int().min(2).max(120).default(9),
  platformLabel: z.string().max(60).optional().default('TikTok'),
});

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());
    const spend = guardDailySpend('video');
    if (!spend.allowed) {
      return NextResponse.json(
        { error: `Had keselamatan harian video AI (${spend.limit} klip) dicapai untuk melindungi baki akaun anda.` },
        { status: 429 }
      );
    }
    // Jimat kos ~35%: hadkan janaan klip API kepada 4-6s (cukup untuk 1 ayat dialog lengkap, jimat token video!)
    const nativeClipSeconds = Math.max(4, Math.min(6, body.durationSeconds));

    const dialogue = sanitizeThirdPartyTerms(body.spokenDialogueBm);
    const charDesc = sanitizeThirdPartyTerms(body.characterBible);
    const cleanMotionPrompt = sanitizeThirdPartyTerms(body.motionPrompt);
    const cleanPlatform = sanitizeThirdPartyTerms(body.platformLabel);
    const voiceConsistencyLock =
      body.actorType === 'cat'
        ? `LOCKED VOICE IDENTITY (MUST BE IDENTICAL ACROSS ALL 4 CLIPS): Use ONE consistent, cute, warm, friendly Malaysian talking-cat voice (steady mid-high playful pitch, clear Bahasa Malaysia pronunciation — NEVER harsh, NEVER switch to a different voice between clips!).`
        : `LOCKED VOICE IDENTITY (MUST BE IDENTICAL ACROSS ALL 4 CLIPS${charDesc ? ` — ${charDesc}` : ''}): Use the EXACT SAME warm, calm, friendly Malaysian conversational voice with identical pitch, tone, and speed across Video 1, 2, 3, and 4 (NEVER harsh/shouty, NEVER switch to a different speaker's voice between clips!). Match the exact speaker's gender shown in the reference image.`;

    const actorVoiceRule =
      body.actorType === 'cat'
        ? dialogue
          ? `CRITICAL TALKING CAT LIP-SYNC: ${voiceConsistencyLock} The cat shown in the reference image looks directly into the camera and SPEAKS this exact Bahasa Malaysia line directly from its own moving cat mouth with synchronized jaw/lip motion: "${dialogue}". STRICTLY NO off-screen human narrator and NO background voiceover!`
          : `${voiceConsistencyLock} The cat shown in the reference image looks directly into the camera and talks with expressive cat mouth lip-sync.`
        : dialogue
          ? `CRITICAL ON-SCREEN CHARACTER LIP-SYNC: ${voiceConsistencyLock} The exact character shown in the reference image looks straight into the camera and SPEAKS this exact Bahasa Malaysia line aloud from their own moving mouth with natural lip-sync: "${dialogue}". STRICTLY NO off-screen background narrator!`
          : `${voiceConsistencyLock} The exact character in the reference image looks into the camera and speaks directly from their moving mouth with natural lip-sync.`;

    const talkingDirective =
      body.panelNumber === 3
        ? dialogue
          ? `CRITICAL APP PROMO VIDEO WITH VOICE: ${voiceConsistencyLock} Smoothly animate and zoom into the real app promo frame shown in the reference image while that same warm, friendly Malaysian voice speaks this exact Bahasa Malaysia promo line aloud: "${dialogue}". Keep the app screen, logo, and fzhab.online crisp, sharp, and readable.`
          : `Smooth commercial smartphone showcase with gentle cinematic zoom highlighting the real app interface cleanly.`
        : actorVoiceRule;

    const fullPromptText = `${talkingDirective} ${cleanMotionPrompt}. Keep characters, colors, and style strictly consistent with the reference frame. Dynamic camera movement paced for ${cleanPlatform || 'short-form video'} (target scene ${body.durationSeconds}s).`;

    const buildPayload = (promptText: string) => ({
      model: AI_MODELS.VIDEO_OMNI,
      input: [
        {
          type: 'image' as const,
          mime_type: body.imageMimeType,
          data: body.imageBase64,
        },
        {
          type: 'text' as const,
          text: promptText,
        },
      ],
      background: false as const,
      store: false as const,
      stream: false as const,
      response_format: {
        type: 'video' as const,
        aspect_ratio: body.aspectRatio,
        duration: `${nativeClipSeconds}s`,
        resolution: body.resolution,
      },
    });

    const createVideoInteraction = (promptText: string) =>
      mediaBetaAi.interactions.create(buildPayload(promptText), {
        timeout: 300_000,
      });

    let interaction: Awaited<ReturnType<typeof createVideoInteraction>>;
    try {
      interaction = await createVideoInteraction(fullPromptText);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      if (/third.?party|blocked|400|safety|prohibited/i.test(msg)) {
        const safeFallbackPrompt = dialogue
          ? `Animate the character shown in the image smoothly speaking this exact Bahasa Malaysia line aloud from their mouth with natural lip-sync and gentle camera zoom: "${dialogue}". Keep the same character and art style.`
          : `Animate the character and scene shown in the image smoothly with natural facial expressions and gentle cinematic camera zoom.`;
        interaction = await createVideoInteraction(safeFallbackPrompt);
      } else {
        throw firstErr;
      }
    }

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
