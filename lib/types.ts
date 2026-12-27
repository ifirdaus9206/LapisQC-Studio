export type LanguageMode = 'bm' | 'en' | 'both';
export type UiLang = 'bm' | 'en';
export type VisualStyleId =
  | 'cinematic'
  | 'comic'
  | 'photorealistic'
  | 'stylized3d'
  | 'anime'
  | 'cyberpunk'
  | 'claymation'
  | 'watercolor'
  | 'cartoon2d'
  | 'pixelart';
export type AspectRatioId = '9:16' | '16:9';
export type VideoQualityId = '360p' | '720p';
export type QcLayerId =
  | 'ux_beauty'
  | 'functional'
  | 'performance'
  | 'security'
  | 'content'
  | 'playstore';
export type QcSeverityId = 'critical' | 'visual_issue' | 'medium' | 'suggestion';
export type QcStatusId = 'open' | 'in_progress' | 'fixed';
export type PanelRoleId =
  | 'viral_hook'
  | 'viral_cliffhanger'
  | 'app_promo_trust_proof'
  | 'viral_ending_cta';
export type WorkspaceTabId = 'audit' | 'playstore' | 'images' | 'video' | 'vault';

export interface QcSummary {
  criticalOpen: number;
  visualOpen: number;
  playStoreOpen: number;
  mediumOpen: number;
  fixedCount: number;
  totalCount: number;
}

export interface TiktokPack {
  captionBm: string;
  captionEn: string;
  hashtags: string;
  pinnedCommentBm: string;
  pinnedCommentEn: string;
  bioLineBm: string;
  bioLineEn: string;
}

export interface ProjectRecord {
  id: string;
  ownerId: string;
  appName: string;
  targetUrl: string;
  targetDomain: string;
  brandTagline?: string;
  languageMode: LanguageMode;
  selectedStyle: VisualStyleId;
  aspectRatio: AspectRatioId;
  videoQuality: VideoQualityId;
  viralCategory?: string;
  selectedIdeaSummary?: string;
  screenshotCount?: number;
  hasLogo?: boolean;
  gateQcApproved: boolean;
  gateImagesApproved: boolean;
  playTestTargetTesters: number;
  playTestStartDate?: string;
  androidPackageName?: string;
  playTestGroupUrl?: string;
  socialPlatform?: string;
  targetVideoDurationSeconds?: number;
  qcSummary?: QcSummary;
  tiktokPack?: TiktokPack;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditArchitectureProfile {
  detectedStack: string[];
  httpStatus: number | null;
  responseTimeMs: number | null;
  httpsEnabled: boolean;
  hasViewportMeta: boolean;
  hasManifest: boolean;
  hasOpenGraph: boolean;
  securityHeadersPresent: string[];
  missingSecurityHeaders: string[];
  pageTitle: string;
  probeNote: string;
  architectureSummaryBm: string;
  architectureSummaryEn: string;
}

export interface AuditProtocolStage {
  layer: QcLayerId;
  stageNameBm: string;
  stageNameEn: string;
  status: 'pass' | 'warn' | 'fail';
  checksRun: number;
  passedChecks: number;
  failedChecks: number;
  summaryBm: string;
  summaryEn: string;
}

export interface QcItemRecord {
  id: string;
  ownerId: string;
  projectId: string;
  layer: QcLayerId;
  agentName: string;
  severity: QcSeverityId;
  titleBm: string;
  titleEn: string;
  findingBm: string;
  findingEn: string;
  fixStepsBm: string;
  fixStepsEn: string;
  evidence: string;
  status: QcStatusId;
  fixNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type QcCodeFixFrameworkHint =
  | 'auto'
  | 'nextjs_react'
  | 'flutter_dart'
  | 'android_kotlin'
  | 'html_css_js';

export interface QcCodeFixSuggestion {
  issueId: string;
  issueTitle: string;
  layer: QcLayerId;
  severity: QcSeverityId;
  targetFileHint: string;
  rootCauseBm: string;
  rootCauseEn: string;
  patchStrategyBm: string;
  patchStrategyEn: string;
  codeLanguage: string;
  beforeSnippet: string;
  afterSnippet: string;
  verificationStepsBm: string[];
  verificationStepsEn: string[];
  estimatedEffort: 'quick_5m' | 'moderate_20m' | 'deep_1h';
}

export interface QcCodeFixReport {
  executiveDiagnosisBm: string;
  executiveDiagnosisEn: string;
  detectedStackHint: string;
  analyzedCount: number;
  suggestions: QcCodeFixSuggestion[];
}

export interface HowToStep {
  titleBm: string;
  titleEn: string;
  actionBm: string;
  actionEn: string;
  onScreenText: string;
}

export interface StoryPanelRecord {
  id: string;
  ownerId: string;
  projectId: string;
  panelNumber: 1 | 2 | 3 | 4;
  timeRange: string;
  role: PanelRoleId;
  styleOverride?: string;
  captionBm: string;
  captionEn: string;
  voiceoverBm: string;
  voiceoverEn: string;
  onScreenTextBm: string;
  onScreenTextEn: string;
  howToSteps?: HowToStep[];
  imagePrompt: string;
  imagePromptBm?: string;
  videoMotionPrompt: string;
  videoMotionPromptBm?: string;
  durationSeconds: number;
  hasGeneratedImage: boolean;
  hasGeneratedVideo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlayTestDayRecord {
  id: string;
  ownerId: string;
  projectId: string;
  dayNumber: number;
  activeTesterCount: number;
  testerNames: string[];
  feedbackSummary: string;
  bugReported: boolean;
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FeedbackCategoryId = 'bug' | 'ux' | 'performance' | 'feature' | 'praise';
export type FeedbackSentimentId = 'positive' | 'neutral' | 'negative';

export interface TesterFeedbackRecord {
  id: string;
  ownerId: string;
  projectId: string;
  testerName: string;
  dayNumber: number;
  category: FeedbackCategoryId;
  deviceInfo: string;
  rating: number;
  comment: string;
  sentiment: FeedbackSentimentId;
  sentimentScore: number;
  themes: string[];
  aiSummaryBm: string;
  aiSummaryEn: string;
  actionItemBm: string;
  actionItemEn: string;
  resolved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SentimentDigestReport {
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

export interface VoiceoverSceneCue {
  panelNumber: 1 | 2 | 3 | 4;
  timeRange: string;
  durationSeconds: number;
  deliveryToneBm: string;
  deliveryToneEn: string;
  pacingBpmNote: string;
  voiceoverBm: string;
  voiceoverEn: string;
  sfxCueBm: string;
  sfxCueEn: string;
}

export interface AudioDirectorPlan {
  musicTitleBm: string;
  musicTitleEn: string;
  genreMood: string;
  bpm: number;
  energyArcBm: string;
  energyArcEn: string;
  beatDropSecond: number;
  musicPromptEn: string;
  musicPromptBm: string;
  recommendedVoiceBm: 'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Fenrir';
  recommendedVoiceEn: 'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Fenrir';
  fullNarrationBm: string;
  fullNarrationEn: string;
  scenes: VoiceoverSceneCue[];
}

export interface ViralIdeaOption {
  id: string;
  category: string;
  titleBm: string;
  titleEn: string;
  hookBm: string;
  hookEn: string;
  cliffhangerBm: string;
  cliffhangerEn: string;
  promoBm?: string;
  promoEn?: string;
  endingBm: string;
  endingEn: string;
  whyViralBm: string;
  whyViralEn: string;
}

export interface SessionUploadedImage {
  id: string;
  name: string;
  mimeType: string;
  dataBase64: string;
  previewUrl: string;
}

export interface StyleOption {
  id: VisualStyleId;
  labelBm: string;
  labelEn: string;
  descBm: string;
  descEn: string;
  promptHint: string;
  previewImage: string;
}

export const FIELD_LIMITS = {
  appName: 120,
  targetUrl: 500,
  targetDomain: 200,
  brandTagline: 200,
  viralCategory: 80,
  selectedIdeaSummary: 1000,
  title: 240,
  finding: 1200,
  fixSteps: 1200,
  evidence: 600,
  fixNote: 800,
  caption: 600,
  voiceover: 800,
  onScreenText: 300,
  imagePrompt: 1500,
  videoMotionPrompt: 1200,
  feedbackSummary: 1000,
  maxTesterNames: 30,
  androidPackageName: 160,
  playTestGroupUrl: 400,
  socialPlatform: 60,
  testerName: 80,
  deviceInfo: 100,
  feedbackComment: 1200,
  feedbackAiSummary: 400,
  feedbackActionItem: 400,
  maxFeedbackThemes: 6,
} as const;

export interface SocialPlatformPreset {
  id: string;
  labelBm: string;
  labelEn: string;
  defaultRatio: AspectRatioId;
  recommendedSec: number;
}

export const SOCIAL_PLATFORMS: SocialPlatformPreset[] = [
  { id: 'tiktok', labelBm: 'TikTok', labelEn: 'TikTok', defaultRatio: '9:16', recommendedSec: 36 },
  { id: 'instagram_reels', labelBm: 'Instagram Reels', labelEn: 'Instagram Reels', defaultRatio: '9:16', recommendedSec: 30 },
  { id: 'youtube_shorts', labelBm: 'YouTube Shorts', labelEn: 'YouTube Shorts', defaultRatio: '9:16', recommendedSec: 45 },
  { id: 'youtube_landscape', labelBm: 'YouTube (16:9)', labelEn: 'YouTube (16:9)', defaultRatio: '16:9', recommendedSec: 60 },
  { id: 'facebook_reels', labelBm: 'Facebook Reels', labelEn: 'Facebook Reels', defaultRatio: '9:16', recommendedSec: 36 },
  { id: 'x', labelBm: 'X / Twitter', labelEn: 'X / Twitter', defaultRatio: '16:9', recommendedSec: 30 },
  { id: 'linkedin', labelBm: 'LinkedIn Video', labelEn: 'LinkedIn Video', defaultRatio: '16:9', recommendedSec: 45 },
];

export const VIDEO_DURATION_PRESETS = [15, 30, 36, 45, 60, 90, 120] as const;

export function getSocialPlatformLabel(platformId: string | undefined, lang: UiLang): string {
  const raw = typeof platformId === 'string' ? platformId.trim() : 'tiktok';
  const found = SOCIAL_PLATFORMS.find((p) => p.id === raw);
  if (found) return lang === 'bm' ? found.labelBm : found.labelEn;
  return raw || 'TikTok';
}

export function formatClockSeconds(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function computePanelSchedule(
  totalSeconds: number,
  customDurations?: [number, number, number, number]
): Array<{ panelNumber: 1 | 2 | 3 | 4; durationSeconds: number; startSec: number; endSec: number; timeRange: string }> {
  const safeTotal = Math.max(8, Math.min(300, Math.round(totalSeconds || 36)));
  let durations: [number, number, number, number];

  if (customDurations) {
    durations = [
      Math.max(2, Math.min(120, Math.round(customDurations[0]))),
      Math.max(2, Math.min(120, Math.round(customDurations[1]))),
      Math.max(2, Math.min(120, Math.round(customDurations[2]))),
      Math.max(2, Math.min(120, Math.round(customDurations[3]))),
    ];
  } else {
    const base = Math.floor(safeTotal / 4);
    const rem = safeTotal - base * 4;
    durations = [
      base + (rem > 0 ? 1 : 0),
      base + (rem > 1 ? 1 : 0),
      base + (rem > 2 ? 1 : 0),
      base,
    ];
  }

  let cursor = 0;
  return ([1, 2, 3, 4] as const).map((num, idx) => {
    const dur = durations[idx];
    const startSec = cursor;
    const endSec = cursor + dur;
    cursor = endSec;
    return {
      panelNumber: num,
      durationSeconds: dur,
      startSec,
      endSec,
      timeRange: `${startSec}–${endSec}s`,
    };
  });
}

export const VISUAL_STYLES: StyleOption[] = [
  {
    id: 'cinematic',
    labelBm: 'Ilustrasi Sinematik Moden',
    labelEn: 'Modern Cinematic Illustration',
    descBm: 'Pencahayaan filem keemasan, ekspresi wajah tajam, sesuai umur 12–50.',
    descEn: 'Golden film lighting, expressive faces, broad appeal ages 12–50.',
    promptHint:
      'modern cinematic digital illustration, warm golden hour lighting, rich depth of field, expressive character eyes, editorial film color grading, clean composition, no text overlays, no watermarks',
    previewImage: '/images/style-cinematic.jpg',
  },
  {
    id: 'comic',
    labelBm: 'Komik / Manga Berwarna',
    labelEn: 'Dramatic Color Comic / Manga',
    descBm: 'Garis dakwat bertenaga, warna hangat, menarik untuk penceritaan pantas TikTok.',
    descEn: 'Dynamic ink lines, warm crisp cel shading, high-energy TikTok storytelling.',
    promptHint:
      'dramatic full-color modern comic manga panel illustration, crisp ink lines, vibrant warm palette, dynamic camera angle, clean cel shading, expressive motion, no speech bubbles, no text',
    previewImage: '/images/style-comic.jpg',
  },
  {
    id: 'photorealistic',
    labelBm: 'Foto Realistik Komersial',
    labelEn: 'Commercial Lifestyle Photorealism',
    descBm: 'Seperti rakaman kamera sebenar, membina kepercayaan tinggi pada penonton dewasa.',
    descEn: 'Documentary Leica 35mm realism that builds strong viewer trust.',
    promptHint:
      'commercial lifestyle documentary photograph, natural soft morning window light, Leica 35mm lens, shallow depth of field, authentic textures, realistic candid framing, no text, no watermark',
    previewImage: '/images/style-photo.jpg',
  },
  {
    id: 'stylized3d',
    labelBm: 'Animasi 3D Bergaya & Ceria',
    labelEn: 'Stylized Cheerful 3D Animation',
    descBm: 'Lembut, mesra keluarga, mudah viral dari remaja 12 tahun hingga ibu bapa 50 tahun.',
    descEn: 'Warm feature-animation look loved from age 12 teens to age 50 parents.',
    promptHint:
      'stylized cheerful 3D animated film still, soft global illumination, tactile refined shaders, expressive adorable characters, warm sunlit modern setting, clean framing, no text, no watermark',
    previewImage: '/images/style-3d.jpg',
  },
  {
    id: 'anime',
    labelBm: 'Anime Jepun / Studio Ghibli',
    labelEn: 'Japanese Anime / Ghibli Film',
    descBm: 'Gaya anime sinematik penuh emosi, langit cerah & mata ekspresif yang digemari ramai di TikTok.',
    descEn: 'Lush hand-painted Japanese anime aesthetic with expressive eyes and luminous skies.',
    promptHint:
      'high-budget Japanese anime feature film still, Studio Ghibli inspired hand-painted backgrounds, expressive anime eyes, warm glowing sunlight, vibrant cel animation, no text, no watermark',
    previewImage: '/images/style-comic.jpg',
  },
  {
    id: 'cyberpunk',
    labelBm: 'Neon Cyberpunk Futuristik',
    labelEn: 'Neon Cyberpunk Futuristic',
    descBm: 'Lampu neon ungu-biru dramatik, aura teknologi AI canggih yang memukau dalam 1 saat pertama.',
    descEn: 'Electric magenta-and-cyan neon lighting with sleek futuristic tech energy that stops scrolling.',
    promptHint:
      'neon cyberpunk futuristic night scene, electric cyan and magenta reflections, rain-slicked glowing city bokeh, ultra-sharp high-contrast sci-fi lighting, no text, no watermark',
    previewImage: '/images/style-cinematic.jpg',
  },
  {
    id: 'claymation',
    labelBm: 'Stop-Motion Tanah Liat (Clay)',
    labelEn: 'Cute Claymation Stop-Motion',
    descBm: 'Watak tanah liat 3D comel & unik (gaya Aardman/Shaun the Sheep), sangat lain daripada biasa!',
    descEn: 'Charming handcrafted miniature clay stop-motion look with tactile fingerprints and cozy lighting.',
    promptHint:
      'handcrafted miniature claymation stop-motion animation still, tactile sculpted modeling clay textures, cute expressive characters, miniature diorama lighting, tilt-shift depth of field, no text',
    previewImage: '/images/style-3d.jpg',
  },
  {
    id: 'watercolor',
    labelBm: 'Lukisan Cat Air & Buku Cerita',
    labelEn: 'Warm Watercolor Storybook',
    descBm: 'Lembut, estetik & menyentuh hati — sesuai untuk cerita keluarga, motivasi pagi & santai.',
    descEn: 'Soft, heartwarming hand-painted watercolor storybook art ideal for emotional family & morning tales.',
    promptHint:
      'whimsical hand-painted watercolor and gouache storybook illustration, soft paper grain texture, warm pastel golden morning washes, delicate ink linework, cozy heartwarming atmosphere, no text',
    previewImage: '/images/style-photo.jpg',
  },
  {
    id: 'cartoon2d',
    labelBm: 'Kartun 2D Comel & Ceria',
    labelEn: 'Cute 2D Cartoon Animation',
    descBm: 'Gaya kartun TV 2D warna terang & ekspresi muka lucu — sangat digemari remaja & keluarga!',
    descEn: 'Bright Saturday-morning 2D cartoon animation with bold clean outlines and hilarious expressions.',
    promptHint:
      'vibrant modern 2D TV cartoon animation frame, clean smooth vector outlines, bright cheerful colors, exaggerated funny character expressions, crisp flat lighting, no text, no watermark',
    previewImage: '/images/style-comic.jpg',
  },
  {
    id: 'pixelart',
    labelBm: 'Seni Pixel Retro 16-Bit',
    labelEn: 'Retro 16-Bit Pixel Art',
    descBm: 'Gaya permainan video klasik 16-bit yang unik & menarik perhatian golongan muda di FYP.',
    descEn: 'Charming retro 16-bit indie game pixel art aesthetic with crisp pixel blocks and cozy colors.',
    promptHint:
      'crisp 16-bit retro video game pixel art scene, detailed pixel sprite character with expressive face, vibrant indie game color palette, nostalgic cozy pixel background, no text',
    previewImage: '/images/style-cinematic.jpg',
  },
];

export const QC_LAYERS: {
  id: QcLayerId;
  agentBm: string;
  agentEn: string;
  labelBm: string;
  labelEn: string;
}[] = [
  {
    id: 'ux_beauty',
    agentBm: 'Ejen 1 · UX, UI & Kecantikan Visual',
    agentEn: 'Agent 1 · UX, UI & Visual Polish',
    labelBm: 'Visual & UI',
    labelEn: 'Visual & UI',
  },
  {
    id: 'functional',
    agentBm: 'Ejen 2 · Aliran Fungsi & Ralat',
    agentEn: 'Agent 2 · Functional Flows & Bugs',
    labelBm: 'Fungsi & Ralat',
    labelEn: 'Flows & Bugs',
  },
  {
    id: 'performance',
    agentBm: 'Ejen 3 · Prestasi & Responsif',
    agentEn: 'Agent 3 · Performance & Responsive',
    labelBm: 'Prestasi',
    labelEn: 'Performance',
  },
  {
    id: 'security',
    agentBm: 'Ejen 4 · Keselamatan & Privasi',
    agentEn: 'Agent 4 · Security & Privacy',
    labelBm: 'Keselamatan',
    labelEn: 'Security',
  },
  {
    id: 'content',
    agentBm: 'Ejen 5 · Kandungan & Umur 12–50',
    agentEn: 'Agent 5 · Content & Age 12–50 Fit',
    labelBm: 'Kandungan',
    labelEn: 'Content',
  },
  {
    id: 'playstore',
    agentBm: 'Ejen 6 · Google Play Store & Ujian Tertutup',
    agentEn: 'Agent 6 · Google Play Store Readiness',
    labelBm: 'Play Store',
    labelEn: 'Play Store',
  },
];

export const VIRAL_CATEGORIES = [
  { id: 'cat', labelBm: '🐱 Kucing & Haiwan Bijak', labelEn: 'Clever Cats & Pets' },
  { id: 'horror_ghost', labelBm: '👻 Filem Hantu & Seram Kelakar', labelEn: 'Ghost & Horror-Comedy Film' },
  { id: 'comedy', labelBm: '😂 Filem Lawak Komedi & Kalut', labelEn: 'Slapstick Comedy & Chaos Film' },
  { id: 'family', labelBm: '❤️ Drama Keluarga & Emosi', labelEn: 'Family Drama & Heartwarming' },
  { id: 'mystery', labelBm: '🕵️ Misteri, Detektif & Plot Twist', labelEn: 'Mystery, Detective & Plot Twist' },
  { id: 'action_thriller', labelBm: '⚡ Aksi Kejar-Mengejar & Suspen', labelEn: 'Action & Suspense Thriller' },
  { id: 'scifi_fantasy', labelBm: '🚀 Sci-Fi, Kuasa Ajaib & Fantasi', labelEn: 'Sci-Fi & Magical Fantasy' },
  { id: 'office_chaos', labelBm: '💼 Komedi Pejabat & Bos Kalut', labelEn: 'Office Comedy & Chaos' },
  { id: 'romance_sweet', labelBm: '🌸 Romantik Ringan & Sweet', labelEn: 'Light Sweet Romance' },
] as const;

export function sanitizeId(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export function clampStr(val: unknown, max: number): string {
  return typeof val === 'string' ? val.trim().slice(0, max) : '';
}

export function resolveTimestampDate(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'object') {
    const obj = val as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof obj.toDate === 'function') {
      const d = obj.toDate();
      return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
    }
    const secs = typeof obj.seconds === 'number' ? obj.seconds : obj._seconds;
    if (typeof secs === 'number' && Number.isFinite(secs)) {
      const d = new Date(secs * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  return null;
}

export function formatIssueTimestamp(val: unknown, lang: UiLang | 'iso' = 'en'): string {
  const d = resolveTimestampDate(val);
  if (!d) return '—';
  if (lang === 'iso') {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  return d.toLocaleString(lang === 'bm' ? 'ms-MY' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SEVERITY_WEIGHTS: Record<QcSeverityId, number> = {
  critical: 10,
  visual_issue: 7,
  medium: 4,
  suggestion: 1,
};

export interface LayerHealthMetrics {
  layer: QcLayerId;
  total: number;
  fixed: number;
  openCount: number;
  openRiskPoints: number;
  totalRiskPoints: number;
  healthScore: number;
}

export interface SeverityMetrics {
  openRiskPoints: number;
  totalRiskPoints: number;
  healthScore: number;
  criticalCount: number;
  visualCount: number;
  mediumCount: number;
  suggestionCount: number;
  perLayer: Record<QcLayerId, LayerHealthMetrics>;
}

export function computeSeverityMetrics(items: QcItemRecord[]): SeverityMetrics {
  const perLayer = {} as Record<QcLayerId, LayerHealthMetrics>;
  for (const l of QC_LAYERS) {
    perLayer[l.id] = {
      layer: l.id,
      total: 0,
      fixed: 0,
      openCount: 0,
      openRiskPoints: 0,
      totalRiskPoints: 0,
      healthScore: 100,
    };
  }

  let openRiskPoints = 0;
  let totalRiskPoints = 0;
  let criticalCount = 0;
  let visualCount = 0;
  let mediumCount = 0;
  let suggestionCount = 0;

  for (const item of items) {
    const w = SEVERITY_WEIGHTS[item.severity] ?? 4;
    const bucket = perLayer[item.layer];
    totalRiskPoints += w;
    if (bucket) {
      bucket.total += 1;
      bucket.totalRiskPoints += w;
    }

    if (item.severity === 'critical') criticalCount += 1;
    else if (item.severity === 'visual_issue') visualCount += 1;
    else if (item.severity === 'medium') mediumCount += 1;
    else suggestionCount += 1;

    if (item.status === 'fixed') {
      if (bucket) bucket.fixed += 1;
    } else {
      openRiskPoints += w;
      if (bucket) {
        bucket.openCount += 1;
        bucket.openRiskPoints += w;
      }
    }
  }

  for (const l of QC_LAYERS) {
    const b = perLayer[l.id];
    b.healthScore =
      b.totalRiskPoints === 0
        ? 100
        : Math.round(((b.totalRiskPoints - b.openRiskPoints) / b.totalRiskPoints) * 100);
  }

  const healthScore =
    totalRiskPoints === 0
      ? 100
      : Math.round(((totalRiskPoints - openRiskPoints) / totalRiskPoints) * 100);

  return {
    openRiskPoints,
    totalRiskPoints,
    healthScore,
    criticalCount,
    visualCount,
    mediumCount,
    suggestionCount,
    perLayer,
  };
}

export interface TesterAttendanceStat {
  name: string;
  daysActive: number;
  completedDaysActive: number;
  latestDay: number;
  status: 'consistent' | 'at_risk' | 'dropped';
}

export interface PlayStoreContinuity {
  qualifyingDays: number;
  longestStreak: number;
  currentStreak: number;
  daysRemaining: number;
  calendarDaysElapsed: number;
  calendarDaysRemaining: number;
  droppedDays: number[];
  uniqueTesters: string[];
  testerAttendance: Record<string, TesterAttendanceStat>;
  bugDaysCount: number;
  isProductionReady: boolean;
  estimatedUnlockDate: string | null;
  unlockTimestampMs: number | null;
}

export function computePlayStoreContinuity(
  days: PlayTestDayRecord[],
  startDate?: string
): PlayStoreContinuity {
  const byDay = new Map<number, PlayTestDayRecord>();
  const uniqueSet = new Set<string>();
  const attendanceMap: Record<string, { daysActive: number; completedDaysActive: number; latestDay: number }> = {};
  let bugDaysCount = 0;
  let totalLoggedCompletedDays = 0;

  for (const d of days) {
    byDay.set(d.dayNumber, d);
    if (d.completed) totalLoggedCompletedDays += 1;
    const seenOnDay = new Set<string>();
    for (const rawName of d.testerNames ?? []) {
      const cleaned = typeof rawName === 'string' ? rawName.trim() : '';
      if (!cleaned || seenOnDay.has(cleaned)) continue;
      seenOnDay.add(cleaned);
      uniqueSet.add(cleaned);
      if (!attendanceMap[cleaned]) {
        attendanceMap[cleaned] = { daysActive: 0, completedDaysActive: 0, latestDay: 0 };
      }
      attendanceMap[cleaned].daysActive += 1;
      if (d.completed) attendanceMap[cleaned].completedDaysActive += 1;
      if (d.dayNumber > attendanceMap[cleaned].latestDay) {
        attendanceMap[cleaned].latestDay = d.dayNumber;
      }
    }
    if (d.bugReported) bugDaysCount += 1;
  }

  let qualifyingDays = 0;
  let longestStreak = 0;
  let runningStreak = 0;
  const droppedDays: number[] = [];

  for (let day = 1; day <= 14; day++) {
    const rec = byDay.get(day);
    const qualified = Boolean(rec && rec.completed && rec.activeTesterCount >= 12);
    if (qualified) {
      qualifyingDays += 1;
      runningStreak += 1;
      if (runningStreak > longestStreak) longestStreak = runningStreak;
    } else {
      if (rec && rec.completed && rec.activeTesterCount < 12) {
        droppedDays.push(day);
      }
      runningStreak = 0;
    }
  }

  let estimatedUnlockDate: string | null = null;
  let unlockTimestampMs: number | null = null;
  let calendarDaysElapsed = 0;
  if (startDate) {
    const parsed = new Date(`${startDate}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      const unlockDate = new Date(parsed.getTime());
      unlockDate.setDate(unlockDate.getDate() + 14);
      estimatedUnlockDate = unlockDate.toISOString().slice(0, 10);
      unlockTimestampMs = unlockDate.getTime();
      const diffDays = Math.floor((Date.now() - parsed.getTime()) / (1000 * 60 * 60 * 24));
      calendarDaysElapsed = Math.max(0, Math.min(14, diffDays));
    }
  }

  const testerAttendance: Record<string, TesterAttendanceStat> = {};
  const denom = Math.max(1, totalLoggedCompletedDays);
  for (const name of Array.from(uniqueSet)) {
    const stat = attendanceMap[name] ?? { daysActive: 0, completedDaysActive: 0, latestDay: 0 };
    const ratio = totalLoggedCompletedDays === 0 ? (stat.daysActive > 0 ? 1 : 0) : stat.completedDaysActive / denom;
    const status: 'consistent' | 'at_risk' | 'dropped' =
      ratio >= 0.85 ? 'consistent' : ratio >= 0.45 ? 'at_risk' : 'dropped';
    testerAttendance[name] = {
      name,
      daysActive: stat.daysActive,
      completedDaysActive: stat.completedDaysActive,
      latestDay: stat.latestDay,
      status,
    };
  }

  return {
    qualifyingDays,
    longestStreak,
    currentStreak: runningStreak,
    daysRemaining: Math.max(0, 14 - longestStreak),
    calendarDaysElapsed,
    calendarDaysRemaining: Math.max(0, 14 - calendarDaysElapsed),
    droppedDays,
    uniqueTesters: Array.from(uniqueSet),
    testerAttendance,
    bugDaysCount,
    isProductionReady: longestStreak >= 14,
    estimatedUnlockDate,
    unlockTimestampMs,
  };
}

export function computeQcSummary(items: QcItemRecord[]): QcSummary {
  let criticalOpen = 0;
  let visualOpen = 0;
  let playStoreOpen = 0;
  let mediumOpen = 0;
  let fixedCount = 0;

  for (const item of items) {
    if (item.status === 'fixed') {
      fixedCount += 1;
      continue;
    }
    if (item.severity === 'critical') criticalOpen += 1;
    if (item.severity === 'visual_issue') visualOpen += 1;
    if (item.layer === 'playstore') playStoreOpen += 1;
    if (item.severity === 'medium') mediumOpen += 1;
  }

  return {
    criticalOpen,
    visualOpen,
    playStoreOpen,
    mediumOpen,
    fixedCount,
    totalCount: items.length,
  };
}

export interface FeedbackSentimentMetrics {
  total: number;
  positiveCount: number;
  neutralCount: number;
  negativeCount: number;
  positivePct: number;
  neutralPct: number;
  negativePct: number;
  avgSentimentScore: number;
  avgRating: number;
  unresolvedCount: number;
  resolvedCount: number;
  byCategory: Record<FeedbackCategoryId, number>;
  topThemes: Array<{ theme: string; count: number }>;
  dailyTrend: Array<{ dayNumber: number; avgScore: number | null; count: number }>;
}

export function computeFeedbackSentimentMetrics(
  entries: TesterFeedbackRecord[]
): FeedbackSentimentMetrics {
  const total = entries.length;
  let positiveCount = 0;
  let neutralCount = 0;
  let negativeCount = 0;
  let scoreSum = 0;
  let ratingSum = 0;
  let unresolvedCount = 0;
  const byCategory: Record<FeedbackCategoryId, number> = {
    bug: 0,
    ux: 0,
    performance: 0,
    feature: 0,
    praise: 0,
  };
  const themeCounts = new Map<string, number>();
  const dayBuckets = new Map<number, { sum: number; count: number }>();

  for (const e of entries) {
    if (e.sentiment === 'positive') positiveCount += 1;
    else if (e.sentiment === 'negative') negativeCount += 1;
    else neutralCount += 1;

    scoreSum += Math.max(0, Math.min(100, e.sentimentScore));
    ratingSum += Math.max(1, Math.min(5, e.rating));
    if (!e.resolved) unresolvedCount += 1;
    if (byCategory[e.category] !== undefined) byCategory[e.category] += 1;

    for (const rawTheme of e.themes ?? []) {
      const cleaned = typeof rawTheme === 'string' ? rawTheme.trim().toLowerCase() : '';
      if (!cleaned) continue;
      themeCounts.set(cleaned, (themeCounts.get(cleaned) ?? 0) + 1);
    }

    const bucket = dayBuckets.get(e.dayNumber) ?? { sum: 0, count: 0 };
    bucket.sum += Math.max(0, Math.min(100, e.sentimentScore));
    bucket.count += 1;
    dayBuckets.set(e.dayNumber, bucket);
  }

  const topThemes = Array.from(themeCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([theme, count]) => ({ theme, count }));

  const dailyTrend = Array.from({ length: 14 }, (_, idx) => {
    const dayNumber = idx + 1;
    const b = dayBuckets.get(dayNumber);
    return {
      dayNumber,
      avgScore: b && b.count > 0 ? Math.round(b.sum / b.count) : null,
      count: b?.count ?? 0,
    };
  });

  return {
    total,
    positiveCount,
    neutralCount,
    negativeCount,
    positivePct: total > 0 ? Math.round((positiveCount / total) * 100) : 0,
    neutralPct: total > 0 ? Math.round((neutralCount / total) * 100) : 0,
    negativePct: total > 0 ? Math.round((negativeCount / total) * 100) : 0,
    avgSentimentScore: total > 0 ? Math.round(scoreSum / total) : 0,
    avgRating: total > 0 ? Number((ratingSum / total).toFixed(1)) : 0,
    unresolvedCount,
    resolvedCount: total - unresolvedCount,
    byCategory,
    topThemes,
    dailyTrend,
  };
}
