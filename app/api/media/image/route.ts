import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, formatGeminiError, isSafeHttpUrl } from '@/lib/gemini';
import { AI_MODELS, guardDailySpend } from '@/lib/aiRouter';
import { VISUAL_STYLES } from '@/lib/types';

export const maxDuration = 120;

const styleNormalizer = z.preprocess((val) => {
  const raw = String(val ?? '').toLowerCase().trim();
  if (raw === '3d' || raw === 'stylized3d' || raw === 'stylized_3d') return 'stylized3d';
  if (raw === 'photo' || raw === 'photorealistic') return 'photorealistic';
  if (raw === 'comic') return 'comic';
  if (raw === 'anime') return 'anime';
  if (raw === 'cyberpunk') return 'cyberpunk';
  if (raw === 'claymation') return 'claymation';
  if (raw === 'watercolor') return 'watercolor';
  if (raw === 'cartoon2d' || raw === 'cartoon') return 'cartoon2d';
  if (raw === 'pixelart' || raw === 'pixel') return 'pixelart';
  return 'cinematic';
}, z.enum(['cinematic', 'comic', 'photorealistic', 'stylized3d', 'anime', 'cyberpunk', 'claymation', 'watercolor', 'cartoon2d', 'pixelart']));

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
  referenceCharacterImage: z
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

const STRONG_STYLE_DIRECTIVES: Record<
  'cinematic' | 'comic' | 'photorealistic' | 'stylized3d' | 'anime' | 'cyberpunk' | 'claymation' | 'watercolor' | 'cartoon2d' | 'pixelart',
  string
> = {
  cinematic:
    'ANAMORPHIC HOLLYWOOD CINEMA FILM STILL, 35mm movie cinematography, moody dramatic teal-and-amber rim lighting, shallow cinema depth of field, subtle film grain, theatrical storytelling composition.',
  comic:
    'BOLD 2D COMIC BOOK / MANGA GRAPHIC NOVEL ILLUSTRATION, crisp black ink outlines, vibrant flat cel-shaded colors, dynamic comic action lines, expressive illustrated character art. STRICTLY 2D ILLUSTRATED COMIC ART — NOT a photograph and NOT 3D CGI.',
  photorealistic:
    'RAW CANDID REAL-LIFE DSLR / SMARTPHONE PHOTOGRAPH, natural Malaysian daylight, authentic real-world textures, candid documentary realism, sharp real camera lens look. STRICTLY REAL-LIFE PHOTO — NOT cartoon, NOT 3D animation, NOT illustration.',
  stylized3d:
    'ORIGINAL STYLIZED 3D ANIMATED FEATURE FILM RENDER, charming stylized 3D CGI character with big expressive glossy eyes, soft volumetric studio lighting, rich colorful 3D textures, playful animated movie aesthetic. STRICTLY 3D ANIMATED MOVIE STYLE — NOT 2D comic and NOT raw photo.',
  anime:
    'ORIGINAL LUMINOUS 2D JAPANESE ANIME FEATURE FILM STILL, hand-painted luminous 2D anime backgrounds, expressive large anime eyes, soft cel-shading, dramatic glowing sky. STRICTLY JAPANESE ANIME ART — NOT 3D CGI and NOT photo.',
  cyberpunk:
    'FUTURISTIC NEON CYBERPUNK SCI-FI SCENE, glowing electric cyan, magenta and purple neon rim lighting, sleek holographic atmosphere, dramatic night city reflections, ultra-modern viral energy.',
  claymation:
    'ORIGINAL HANDCRAFTED MINIATURE CLAYMATION STOP-MOTION FILM STILL, visible sculpted modeling clay texture, tiny handmade props, cozy miniature studio lights, super cute quirky stop-motion look.',
  watercolor:
    'WHIMSICAL HAND-PAINTED WATERCOLOR & GOUACHE STORYBOOK ILLUSTRATION, visible textured watercolor paper, soft warm pastel pigment washes, delicate hand-drawn ink outlines, heartwarming fairy-tale aesthetic.',
  cartoon2d:
    'ORIGINAL VIBRANT MODERN 2D TV CARTOON ANIMATION STILL, bold clean outlines, cheerful bright flat colors, hilarious expressive cartoon face. STRICTLY 2D CARTOON — NOT 3D CGI and NOT photo.',
  pixelart:
    'ORIGINAL RETRO 16-BIT INDIE VIDEO GAME PIXEL ART SCENE, crisp visible pixel grid, charming expressive pixel character, nostalgic vibrant retro pixel aesthetic. STRICTLY PIXEL ART.',
};

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());
    const spend = guardDailySpend('image');
    if (!spend.allowed) {
      return NextResponse.json(
        { error: `Had keselamatan harian imej (${spend.limit}) dicapai untuk elak bil tinggi.` },
        { status: 429 }
      );
    }
    const styleObj = VISUAL_STYLES.find((s) => s.id === body.style) ?? VISUAL_STYLES[0];
    const strongStyleLead = STRONG_STYLE_DIRECTIVES[body.style] ?? STRONG_STYLE_DIRECTIVES.cinematic;

    // Untuk Imej 3 (Panel Promosi & Cara Guna App), tangkap layar aplikasi sebenar secara langsung supaya klien boleh tampal 100% tepat
    let effectiveScreenshot = body.referenceScreenshot;
    if (body.panelNumber === 3 && !effectiveScreenshot && body.targetUrl) {
      effectiveScreenshot = (await captureLiveAppScreenshot(body.targetUrl)) ?? undefined;
    }

    const liveScreenshotDataUrl = effectiveScreenshot
      ? `data:${effectiveScreenshot.mimeType};base64,${effectiveScreenshot.dataBase64}`
      : undefined;

    // Untuk Imej 3 dengan tangkap layar sebenar: jana latar belakang studio bergaya sahaja (tanpa skrin telefon palsu / teks cacat)
    // supaya tangkap layar aplikasi sebenar boleh dikomposit 100% tepat di atasnya.
    const composedPrompt =
      body.panelNumber === 3 && liveScreenshotDataUrl
        ? `${strongStyleLead} Clean, sleek commercial studio background scene matching ${styleObj.labelEn} mood for a modern Malaysian mobile app showcase. Soft depth-of-field ambient desk/morning glow lighting with clean open center space. DO NOT draw any phone, DO NOT draw any UI, DO NOT render any text or letters anywhere in the image.`
        : `${strongStyleLead} ${body.prompt}. Extra style nuance: ${styleObj.promptHint}. Keep the character's face clearly visible while faithfully depicting the exact movie scene action, location, and mood described. Framed cleanly for ${body.aspectRatio} storytelling with negative space at the bottom for subtitles. Do not render messy or garbled words.`;

    // Untuk Babak 2 & Babak 4: hantar Imej 1 sebagai gambar rujukan watak rasmi supaya watak, warna & latar 100% bersambung!
    const useCharRef = Boolean(
      (body.panelNumber === 2 || body.panelNumber === 4) && body.referenceCharacterImage
    );

    const interaction = await ai.interactions.create({
      model: AI_MODELS.IMAGE_GEN,
      input: useCharRef
        ? [
            {
              type: 'image' as const,
              mime_type: body.referenceCharacterImage!.mimeType,
              data: body.referenceCharacterImage!.dataBase64,
            },
            {
              type: 'text' as const,
              text: `STRICT MOVIE SCENE CONTINUITY: Keep ALL the EXACT SAME characters from this Scene 1 reference frame (identical faces, hair/fur, outfits), the EXACT SAME location/background, and the EXACT SAME lighting/atmosphere (e.g. if Scene 1 is a dark eerie haunted hallway, keep that exact dark eerie haunted hallway!). DO NOT invent a different location or character. Now illustrate Scene ${body.panelNumber} continuing directly from Scene 1: ${composedPrompt}`,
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
      ...(liveScreenshotDataUrl ? { liveScreenshotDataUrl } : {}),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}
