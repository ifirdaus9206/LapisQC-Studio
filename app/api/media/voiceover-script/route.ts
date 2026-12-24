import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, extractJsonFromText, formatGeminiError } from '@/lib/gemini';
import { AudioDirectorPlan } from '@/lib/types';

export const maxDuration = 60;

const panelInputSchema = z.object({
  panelNumber: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  timeRange: z.string().max(20),
  durationSeconds: z.number().int().min(2).max(120),
  role: z.string().max(40),
  captionBm: z.string().max(600),
  captionEn: z.string().max(600),
  onScreenTextBm: z.string().max(300),
  onScreenTextEn: z.string().max(300),
  voiceoverBm: z.string().max(800).optional().default(''),
  voiceoverEn: z.string().max(800).optional().default(''),
});

const requestSchema = z.object({
  appName: z.string().max(120).optional().default('App'),
  targetDomain: z.string().max(200).optional().default(''),
  platformLabel: z.string().max(60).optional().default('TikTok'),
  totalDurationSeconds: z.number().int().min(8).max(300).default(36),
  moodPreset: z.string().max(80).default('upbeat_viral'),
  voicePersona: z.string().max(80).default('friendly_energetic'),
  customMusicNotes: z.string().max(400).optional().default(''),
  panels: z.array(panelInputSchema).length(4),
});

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());

    const beatDropSec = body.panels[0].durationSeconds + body.panels[1].durationSeconds;
    const panelDescriptions = body.panels
      .map(
        (p) =>
          `Scene ${p.panelNumber} (${p.timeRange}, ${p.durationSeconds}s, role: ${p.role}):
  - Target spoken word count: ~${Math.max(5, Math.round(p.durationSeconds * 2.3))} words
  - Story Caption BM: ${p.captionBm}
  - Story Caption EN: ${p.captionEn}
  - On-Screen Text BM: ${p.onScreenTextBm}
  - On-Screen Text EN: ${p.onScreenTextEn}`
      )
      .join('\n\n');

    const prompt = `Create a synchronized AI Background Music Direction & Bilingual Voiceover Script (Bahasa Malaysia + English) for a ${body.totalDurationSeconds}-second ${body.platformLabel} viral story campaign.

App Name: ${body.appName}
Main Traffic Destination Domain: ${body.targetDomain || 'our website'}
Requested Music Mood: ${body.moodPreset}
Requested Voiceover Persona: ${body.voicePersona}
Extra User Audio Direction: ${body.customMusicNotes || 'None'}
Key Beat Drop / Product Reveal Timestamp: ${beatDropSec}s (start of Scene 3)

4-Scene Storyboard Schedule:
${panelDescriptions}

CRITICAL RULES:
1. Scene 1 & Scene 2 voiceover MUST stay 100% focused on the viral story hook & cliffhanger (DO NOT mention the app yet!).
2. Scene 3 voiceover smoothly transitions into demonstrating "${body.appName}" with real in-app trust proof and invites viewers to check ${body.targetDomain || 'the link in bio'}.
3. Scene 4 finishes the viral story twist and closes with a crisp CTA directing viewers to ${body.targetDomain || 'the main domain'}.
4. Calibrate word count strictly to each scene's duration (~2.2–2.5 spoken words per second) so both Bahasa Malaysia (natural conversational Malaysian Malay, NOT stiff formal translation) and English sound punchy on ${body.platformLabel}.
5. Craft "musicPromptEn" specifically as a clean, rich **purely instrumental** background music prompt suitable for Google Lyria (no vocals/lyrics so it sits cleanly under voiceover, specify tempo BPM, instruments, warm build-up for Scenes 1–2, uplifting beat lift at ${beatDropSec}s for Scene 3, and satisfying resolution for Scene 4).
6. Recommend one voice from ['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir'] for BM and EN.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are an award-winning bilingual (Bahasa Malaysia & English) short-form social video audio director, voiceover scriptwriter, and music supervisor. Output strictly valid JSON matching the schema.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            musicTitleBm: { type: 'string' },
            musicTitleEn: { type: 'string' },
            genreMood: { type: 'string' },
            bpm: { type: 'integer' },
            energyArcBm: { type: 'string' },
            energyArcEn: { type: 'string' },
            beatDropSecond: { type: 'integer' },
            musicPromptEn: { type: 'string' },
            musicPromptBm: { type: 'string' },
            recommendedVoiceBm: {
              type: 'string',
              enum: ['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir'],
            },
            recommendedVoiceEn: {
              type: 'string',
              enum: ['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir'],
            },
            fullNarrationBm: { type: 'string' },
            fullNarrationEn: { type: 'string' },
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  panelNumber: { type: 'integer' },
                  timeRange: { type: 'string' },
                  durationSeconds: { type: 'integer' },
                  deliveryToneBm: { type: 'string' },
                  deliveryToneEn: { type: 'string' },
                  pacingBpmNote: { type: 'string' },
                  voiceoverBm: { type: 'string' },
                  voiceoverEn: { type: 'string' },
                  sfxCueBm: { type: 'string' },
                  sfxCueEn: { type: 'string' },
                },
                required: [
                  'panelNumber',
                  'timeRange',
                  'durationSeconds',
                  'deliveryToneBm',
                  'deliveryToneEn',
                  'pacingBpmNote',
                  'voiceoverBm',
                  'voiceoverEn',
                  'sfxCueBm',
                  'sfxCueEn',
                ],
              },
            },
          },
          required: [
            'musicTitleBm',
            'musicTitleEn',
            'genreMood',
            'bpm',
            'energyArcBm',
            'energyArcEn',
            'beatDropSecond',
            'musicPromptEn',
            'musicPromptBm',
            'recommendedVoiceBm',
            'recommendedVoiceEn',
            'fullNarrationBm',
            'fullNarrationEn',
            'scenes',
          ],
        },
      },
    });

    const plan = extractJsonFromText<AudioDirectorPlan>(interaction.output_text);

    // Ensure scene numbers & durations stay locked to the actual storyboard schedule
    const normalizedScenes = body.panels.map((p, idx) => {
      const generated = plan.scenes?.find((s) => s.panelNumber === p.panelNumber) ?? plan.scenes?.[idx];
      return {
        panelNumber: p.panelNumber,
        timeRange: p.timeRange,
        durationSeconds: p.durationSeconds,
        deliveryToneBm: String(generated?.deliveryToneBm ?? '').trim().slice(0, 160),
        deliveryToneEn: String(generated?.deliveryToneEn ?? '').trim().slice(0, 160),
        pacingBpmNote: String(generated?.pacingBpmNote ?? '').trim().slice(0, 120),
        voiceoverBm: String(generated?.voiceoverBm ?? p.voiceoverBm).trim().slice(0, 750),
        voiceoverEn: String(generated?.voiceoverEn ?? p.voiceoverEn).trim().slice(0, 750),
        sfxCueBm: String(generated?.sfxCueBm ?? '').trim().slice(0, 140),
        sfxCueEn: String(generated?.sfxCueEn ?? '').trim().slice(0, 140),
      };
    });

    const normalizedPlan: AudioDirectorPlan = {
      ...plan,
      bpm: Math.max(60, Math.min(180, Math.round(Number(plan.bpm) || 112))),
      beatDropSecond: beatDropSec,
      scenes: normalizedScenes,
      fullNarrationBm:
        plan.fullNarrationBm?.trim() || normalizedScenes.map((s) => s.voiceoverBm).join(' '),
      fullNarrationEn:
        plan.fullNarrationEn?.trim() || normalizedScenes.map((s) => s.voiceoverEn).join(' '),
    };

    return NextResponse.json({ plan: normalizedPlan });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}
