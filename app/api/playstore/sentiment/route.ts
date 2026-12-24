import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, extractJsonFromText, formatGeminiError } from '@/lib/gemini';
import { FIELD_LIMITS } from '@/lib/types';

export const maxDuration = 60;

const singleSchema = z.object({
  mode: z.literal('single'),
  appName: z.string().max(120).optional().default('App'),
  comment: z.string().min(2).max(FIELD_LIMITS.feedbackComment),
  rating: z.number().int().min(1).max(5).default(4),
  category: z.enum(['bug', 'ux', 'performance', 'feature', 'praise']).optional(),
  deviceInfo: z.string().max(FIELD_LIMITS.deviceInfo).optional().default(''),
  dayNumber: z.number().int().min(1).max(14).optional().default(1),
});

const batchEntrySchema = z.object({
  testerName: z.string().max(80),
  dayNumber: z.number().int().min(1).max(14),
  category: z.enum(['bug', 'ux', 'performance', 'feature', 'praise']),
  rating: z.number().int().min(1).max(5),
  sentiment: z.enum(['positive', 'neutral', 'negative']),
  sentimentScore: z.number().int().min(0).max(100),
  comment: z.string().max(1200),
  resolved: z.boolean(),
});

const batchSchema = z.object({
  mode: z.literal('batch'),
  appName: z.string().max(120).optional().default('App'),
  entries: z.array(batchEntrySchema).min(1).max(40),
});

const requestSchema = z.discriminatedUnion('mode', [singleSchema, batchSchema]);

interface SingleSentimentResult {
  sentiment: 'positive' | 'neutral' | 'negative';
  sentimentScore: number;
  suggestedCategory: 'bug' | 'ux' | 'performance' | 'feature' | 'praise';
  themes: string[];
  aiSummaryBm: string;
  aiSummaryEn: string;
  actionItemBm: string;
  actionItemEn: string;
}

interface BatchDigestResult {
  readinessVerdict: 'ready' | 'caution' | 'needs_fixes';
  overallSummaryBm: string;
  overallSummaryEn: string;
  topPainPointsBm: string[];
  topPainPointsEn: string[];
  topStrengthsBm: string[];
  topStrengthsEn: string[];
  questionnaireDraftBm: string;
  questionnaireDraftEn: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());

    if (body.mode === 'single') {
      const prompt = `Analyze this Google Play Store closed testing feedback entry for "${body.appName}".
Feedback may be in Bahasa Malaysia, English, or mixed Manglish.

Day: ${body.dayNumber}/14
Star Rating: ${body.rating}/5
User-selected Category: ${body.category ?? 'unspecified'}
Device: ${body.deviceInfo || 'Android'}
Comment:
"${body.comment}"

Score sentiment accurately from 0 (very negative / blocker bug) to 100 (very positive praise).
Return concise bilingual Bahasa Malaysia and English summary + concrete developer action item.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a bilingual (Bahasa Malaysia & English) Google Play Store QA & user sentiment analyst. Return strict valid JSON matching the schema.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              sentiment: { type: 'string', enum: ['positive', 'neutral', 'negative'] },
              sentimentScore: { type: 'integer' },
              suggestedCategory: {
                type: 'string',
                enum: ['bug', 'ux', 'performance', 'feature', 'praise'],
              },
              themes: {
                type: 'array',
                items: { type: 'string' },
              },
              aiSummaryBm: { type: 'string' },
              aiSummaryEn: { type: 'string' },
              actionItemBm: { type: 'string' },
              actionItemEn: { type: 'string' },
            },
            required: [
              'sentiment',
              'sentimentScore',
              'suggestedCategory',
              'themes',
              'aiSummaryBm',
              'aiSummaryEn',
              'actionItemBm',
              'actionItemEn',
            ],
          },
        },
      });

      const parsed = extractJsonFromText<SingleSentimentResult>(interaction.output_text);
      const safeScore = Math.max(0, Math.min(100, Math.round(Number(parsed.sentimentScore) || 50)));
      const safeSentiment: 'positive' | 'neutral' | 'negative' =
        parsed.sentiment === 'positive' || parsed.sentiment === 'negative' || parsed.sentiment === 'neutral'
          ? parsed.sentiment
          : safeScore >= 65
            ? 'positive'
            : safeScore <= 40
              ? 'negative'
              : 'neutral';

      const themes = Array.isArray(parsed.themes)
        ? parsed.themes
            .map((t) => String(t).trim().slice(0, 40))
            .filter(Boolean)
            .slice(0, FIELD_LIMITS.maxFeedbackThemes)
        : [];

      return NextResponse.json({
        sentiment: safeSentiment,
        sentimentScore: safeScore,
        suggestedCategory: parsed.suggestedCategory,
        themes,
        aiSummaryBm: String(parsed.aiSummaryBm ?? '').trim().slice(0, FIELD_LIMITS.feedbackAiSummary),
        aiSummaryEn: String(parsed.aiSummaryEn ?? '').trim().slice(0, FIELD_LIMITS.feedbackAiSummary),
        actionItemBm: String(parsed.actionItemBm ?? '').trim().slice(0, FIELD_LIMITS.feedbackActionItem),
        actionItemEn: String(parsed.actionItemEn ?? '').trim().slice(0, FIELD_LIMITS.feedbackActionItem),
      });
    }

    // Batch Executive Sentiment Digest Mode
    const summaryLines = body.entries
      .map(
        (e, i) =>
          `${i + 1}. [Day ${e.dayNumber} | ${e.rating}★ | ${e.category} | ${e.sentiment}(${e.sentimentScore}) | ${e.resolved ? 'RESOLVED' : 'OPEN'}] ${e.testerName}: ${e.comment}`
      )
      .join('\n');

    const batchPrompt = `Synthesize these ${body.entries.length} Google Play closed testing feedback entries for "${body.appName}".

Entries:
${summaryLines}

Produce a bilingual (Bahasa Malaysia & English) sentiment executive digest AND a ready-to-paste paragraph answering Google Play Console's Production Access questionnaire ("What feedback did you receive from testers and what changes did you make?").`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: batchPrompt,
      system_instruction:
        'You are a Google Play Store release readiness analyst fluent in Bahasa Malaysia and English. Return strict valid JSON matching the schema.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            readinessVerdict: { type: 'string', enum: ['ready', 'caution', 'needs_fixes'] },
            overallSummaryBm: { type: 'string' },
            overallSummaryEn: { type: 'string' },
            topPainPointsBm: { type: 'array', items: { type: 'string' } },
            topPainPointsEn: { type: 'array', items: { type: 'string' } },
            topStrengthsBm: { type: 'array', items: { type: 'string' } },
            topStrengthsEn: { type: 'array', items: { type: 'string' } },
            questionnaireDraftBm: { type: 'string' },
            questionnaireDraftEn: { type: 'string' },
          },
          required: [
            'readinessVerdict',
            'overallSummaryBm',
            'overallSummaryEn',
            'topPainPointsBm',
            'topPainPointsEn',
            'topStrengthsBm',
            'topStrengthsEn',
            'questionnaireDraftBm',
            'questionnaireDraftEn',
          ],
        },
      },
    });

    const digest = extractJsonFromText<BatchDigestResult>(interaction.output_text);
    return NextResponse.json({ digest });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}
