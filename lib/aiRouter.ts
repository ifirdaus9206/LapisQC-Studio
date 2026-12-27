/**
 * Penghala AI Universal (Model-Agnostic AI Router) & Kawalan Had Kos Harian
 * Memusatkan semua pemilihan model AI di satu tempat supaya mudah ditukar-ganti
 * untuk 20 tahun akan datang tanpa mengubah kod laluan API lain.
 */

export type AiTaskKind = 'text' | 'image' | 'video' | 'tts';

export const AI_MODELS = {
  FAST_TEXT: process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite',
  CODE_FIX: process.env.GEMINI_CODEFIX_MODEL || 'gemini-3.5-flash-lite',
  IMAGE_GEN: process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-lite-image',
  VIDEO_OMNI: process.env.GEMINI_VIDEO_MODEL || 'gemini-omni-1.2-flash',
  TTS_VOICE: process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts',
} as const;

const DAILY_LIMITS: Record<AiTaskKind, number> = {
  text: Number(process.env.MAX_DAILY_TEXT_CALLS) || 300,
  image: Number(process.env.MAX_DAILY_IMAGE_CALLS) || 120,
  video: Number(process.env.MAX_DAILY_VIDEO_CLIPS) || 40,
  tts: Number(process.env.MAX_DAILY_TTS_CALLS) || 120,
};

const dailyTracker: { date: string; counts: Record<AiTaskKind, number> } = {
  date: new Date().toISOString().slice(0, 10),
  counts: { text: 0, image: 0, video: 0, tts: 0 },
};

export function guardDailySpend(kind: AiTaskKind): {
  allowed: boolean;
  remaining: number;
  limit: number;
} {
  const today = new Date().toISOString().slice(0, 10);
  if (dailyTracker.date !== today) {
    dailyTracker.date = today;
    dailyTracker.counts = { text: 0, image: 0, video: 0, tts: 0 };
  }
  const limit = DAILY_LIMITS[kind];
  if (dailyTracker.counts[kind] >= limit) {
    return { allowed: false, remaining: 0, limit };
  }
  dailyTracker.counts[kind] += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - dailyTracker.counts[kind]),
    limit,
  };
}
