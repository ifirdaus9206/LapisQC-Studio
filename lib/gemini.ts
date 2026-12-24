import { GoogleGenAI } from '@google/genai';

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export const mediaBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 300_000,
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 120_000,
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export function extractJsonFromText<T>(raw: string | undefined): T {
  const text = (raw ?? '').trim();
  if (!text) {
    throw new Error('Model returned empty output.');
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1]) as T;
    }
    const braced = text.match(/([\{\[][\s\S]*[\}\]])/);
    if (braced?.[1]) {
      return JSON.parse(braced[1]) as T;
    }
    throw new Error('Failed to parse structured JSON response from AI.');
  }
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'API key issue detected. Please check your Gemini API key in Settings > Secrets / Sila semak kunci API Gemini anda.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('Rate exceeded')) {
    return {
      status: 429,
      message: 'Kadar kuota Gemini API telah had maksimum (Rate exceeded). Sila tunggu sebentar atau pastikan kunci API anda mempunyai kuota aktif.',
    };
  }
  return { status: 500, message: msg || 'Upstream AI request failed.' };
}

export function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
