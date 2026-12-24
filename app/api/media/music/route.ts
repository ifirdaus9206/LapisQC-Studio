import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { mediaBetaAi, formatGeminiError } from '@/lib/gemini';

export const maxDuration = 300;

const requestSchema = z.object({
  prompt: z.string().min(5).max(1200),
  durationSeconds: z.number().int().min(8).max(300).default(36),
  mode: z.enum(['clip_30s', 'full_song']).default('clip_30s'),
  bpm: z.number().int().min(60).max(180).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());
    const model = body.mode === 'full_song' ? 'lyria-4' : 'lyria-3-clip-preview';
    const bpmText = body.bpm ? ` Tempo around ${body.bpm} BPM.` : '';
    const finalPrompt = `${body.prompt.trim()}.${bpmText} Strictly instrumental background score with clean headroom for spoken voiceover narration, zero vocals or singing, crisp studio mix suitable for short-form social video (${body.durationSeconds}s campaign).`;

    const interaction = await mediaBetaAi.interactions.create(
      {
        model,
        input: finalPrompt,
        store: false,
      },
      { timeout: 300_000 }
    );

    const generatedAudio = interaction.output_audio;
    if (!generatedAudio?.data) {
      throw new Error(
        `No background music returned by ${model} (status: ${interaction.status ?? 'unknown'}).`
      );
    }

    const mimeType = generatedAudio.mime_type || 'audio/mpeg';
    const audioBuffer = Buffer.from(generatedAudio.data, 'base64');

    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Cache-Control': 'no-store',
        'X-Lyria-Model': model,
      },
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}
