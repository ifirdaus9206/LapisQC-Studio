import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { audioAi, formatGeminiError } from '@/lib/gemini';

export const maxDuration = 120;

const requestSchema = z.object({
  text: z.string().min(2).max(2400),
  language: z.enum(['bm', 'en']).default('bm'),
  voice: z.enum(['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir']).default('Kore'),
  style: z.string().max(180).optional().default('Warm, clear, engaging short-form video narrator'),
});

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());
    const langCode = body.language === 'bm' ? 'ms-MY' : 'en-US';

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: body.text.trim(),
          annotations: [
            {
              type: 'speech_metadata',
              style: body.style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: langCode,
            voice: body.voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error(
        `No voiceover audio returned (status: ${interaction.status ?? 'unknown'}).`
      );
    }

    const wavBuffer = Buffer.from(audio.data, 'base64');
    return new NextResponse(new Uint8Array(wavBuffer), {
      status: 200,
      headers: {
        'Content-Type': audio.mime_type || 'audio/wav',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}
