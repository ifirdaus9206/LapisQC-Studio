'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Film,
  ImageIcon,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Unlock,
  Wand2,
} from 'lucide-react';
import {
  AspectRatioId,
  LanguageMode,
  ProjectRecord,
  QcSummary,
  SessionUploadedImage,
  StoryPanelRecord,
  UiLang,
  VideoQualityId,
  VIRAL_CATEGORIES,
  ViralIdeaOption,
  VISUAL_STYLES,
  VisualStyleId,
} from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';
import { triggerDownload } from '@/lib/mediaClient';

export interface PanelMediaAsset {
  dataUrl: string;
  dataBase64: string;
  mimeType: string;
  videoUrl?: string;
}

export type EditablePanelFields = Pick<
  StoryPanelRecord,
  | 'captionBm'
  | 'captionEn'
  | 'voiceoverBm'
  | 'voiceoverEn'
  | 'onScreenTextBm'
  | 'onScreenTextEn'
  | 'imagePrompt'
  | 'imagePromptBm'
  | 'videoMotionPrompt'
  | 'videoMotionPromptBm'
>;

interface ImageStudioViewProps {
  project: ProjectRecord;
  qcSummary: QcSummary;
  panels: StoryPanelRecord[];
  panelMedia: Record<number, PanelMediaAsset>;
  characterBible: string;
  logo: SessionUploadedImage | null;
  screenshots: SessionUploadedImage[];
  ideas: ViralIdeaOption[];
  findingIdeas: boolean;
  planningScript: boolean;
  activeBuildingScene: number | null;
  regeneratingScene: number | null;
  generatingPanels: Record<number, boolean>;
  renderingPanels: Record<number, boolean>;
  studioError: string | null;
  lang: UiLang;
  actorType?: 'human' | 'cat' | 'cartoon3d';
  onChangeActorType?: (next: 'human' | 'cat' | 'cartoon3d') => void;
  onGoToQc: () => void;
  onUpdateProject: (patch: Partial<ProjectRecord>) => Promise<void>;
  onFindIdeas: (category: string, customTopic: string) => Promise<void>;
  onBuildScriptSequential: (ideaText: string) => Promise<void>;
  onRegenerateScene: (panelNumber: 1 | 2 | 3 | 4) => Promise<void>;
  onSavePanelEdits: (panelNumber: 1 | 2 | 3 | 4, patch: Partial<EditablePanelFields>) => Promise<void>;
  onGenerateImage: (panelNumber: 1 | 2 | 3 | 4) => Promise<void>;
  onGenerateAllImages: () => Promise<void>;
  onRenderVideo: (panelNumber: 1 | 2 | 3 | 4) => Promise<void>;
  onRenderAllVideos: () => Promise<void>;
  onChangeScreenshots?: (imgs: SessionUploadedImage[]) => void;
  onApproveImagesGate: () => Promise<void>;
}

const SCENE_SLOTS = [
  { num: 1 as const, time: '0–9s', bm: 'Cerita Viral · Hook', en: 'Viral Story · Hook' },
  { num: 2 as const, time: '9–18s', bm: 'Cerita Viral · Cliffhanger', en: 'Viral Story · Cliffhanger' },
  { num: 3 as const, time: '18–27s', bm: 'Promosi App · Cara Guna & Bukti', en: 'App Promo · How-To & Proof' },
  { num: 4 as const, time: '27–36s', bm: 'Tamat Cerita · CTA Domain', en: 'Story Finale · Domain CTA' },
];

export function ImageStudioView({
  project,
  qcSummary,
  panels,
  panelMedia,
  characterBible,
  logo,
  screenshots,
  ideas,
  findingIdeas,
  planningScript,
  activeBuildingScene,
  regeneratingScene,
  generatingPanels,
  renderingPanels,
  studioError,
  lang,
  actorType = 'human',
  onChangeActorType,
  onGoToQc,
  onUpdateProject,
  onFindIdeas,
  onBuildScriptSequential,
  onRegenerateScene,
  onSavePanelEdits,
  onGenerateImage,
  onGenerateAllImages,
  onRenderVideo,
  onRenderAllVideos,
  onChangeScreenshots,
  onApproveImagesGate,
}: ImageStudioViewProps) {
  const [category, setCategory] = useState(project.viralCategory || 'cat');
  const [customTopic, setCustomTopic] = useState('');
  const [promptLangView, setPromptLangView] = useState<LanguageMode>('both');
  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>('mobile');
  const [wizardStep, setWizardStep] = useState<number>(1);
  const [capturingShot, setCapturingShot] = useState(false);
  const [expandedPrompts, setExpandedPrompts] = useState<Record<number, boolean>>({
    1: true,
    2: true,
    3: true,
    4: true,
  });
  const [previewMode, setPreviewMode] = useState<Record<number, 'image' | 'video'>>({});
  const [draftEdits, setDraftEdits] = useState<Record<number, Partial<EditablePanelFields>>>({});
  const [savingPanel, setSavingPanel] = useState<Record<number, boolean>>({});
  const [copiedPromptKey, setCopiedPromptKey] = useState<string | null>(null);

  const blockersOpen = qcSummary.criticalOpen + qcSummary.visualOpen;
  const gate1Unlocked = project.gateQcApproved && blockersOpen === 0;

  if (!gate1Unlocked) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <Lock className="mx-auto h-8 w-8 text-amber-600 dark:text-amber-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
            {pick(UI_COPY.studio.lockedTitle, lang)}
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {pick(UI_COPY.qc.lockedGateMsg, lang)}{' '}
            {blockersOpen > 0 && (
              <strong className="font-mono tabular-nums">({blockersOpen})</strong>
            )}
          </p>
          <button
            type="button"
            onClick={onGoToQc}
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-5 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            {pick(UI_COPY.studio.goToQc, lang)}
          </button>
        </div>

        {/* Read-only 4-Panel 36s Blueprint Preview */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bm'
              ? 'Struktur Kempen TikTok 4 Panel (36 Saat · Imej-ke-Video)'
              : '4-Panel TikTok 36s Image-to-Video Campaign Blueprint'}
          </h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SCENE_SLOTS.map((slot) => (
              <div
                key={slot.num}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex items-center justify-between font-mono text-xs text-slate-500 tabular-nums">
                  <span>Panel {slot.num}</span>
                  <span>{slot.time}</span>
                </div>
                <p className="mt-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {lang === 'bm' ? slot.bm : slot.en}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const panelByNumber = new Map<number, StoryPanelRecord>();
  for (const p of panels) panelByNumber.set(p.panelNumber, p);

  const imagesReadyCount = [1, 2, 3, 4].filter((n) => Boolean(panelMedia[n]?.dataUrl)).length;
  const videosReadyCount = [1, 2, 3, 4].filter((n) => Boolean(panelMedia[n]?.videoUrl)).length;
  const allFourImagesReady = panels.length === 4 && imagesReadyCount === 4;
  const anyGeneratingImage = Object.values(generatingPanels).some(Boolean);
  const anyRenderingVideo = Object.values(renderingPanels).some(Boolean);

  function getFieldValue<K extends keyof EditablePanelFields>(
    panel: StoryPanelRecord,
    field: K
  ): string {
    const draft = draftEdits[panel.panelNumber];
    if (draft && draft[field] !== undefined) {
      return String(draft[field] ?? '');
    }
    return String(panel[field] ?? '');
  }

  function setFieldDraft<K extends keyof EditablePanelFields>(
    panelNumber: number,
    field: K,
    value: string
  ) {
    setDraftEdits((prev) => ({
      ...prev,
      [panelNumber]: {
        ...(prev[panelNumber] ?? {}),
        [field]: value,
      },
    }));
  }

  async function handleCommitPanelEdits(panel: StoryPanelRecord) {
    const draft = draftEdits[panel.panelNumber];
    if (!draft || Object.keys(draft).length === 0) return;
    setSavingPanel((prev) => ({ ...prev, [panel.panelNumber]: true }));
    try {
      await onSavePanelEdits(panel.panelNumber, draft);
      setDraftEdits((prev) => {
        const next = { ...prev };
        delete next[panel.panelNumber];
        return next;
      });
    } finally {
      setSavingPanel((prev) => ({ ...prev, [panel.panelNumber]: false }));
    }
  }

  function handleCopyPrompt(key: string, value: string) {
    navigator.clipboard?.writeText(value);
    setCopiedPromptKey(key);
    setTimeout(() => setCopiedPromptKey(null), 1800);
  }

  function goToStep(stepNum: number) {
    setWizardStep(Math.max(1, Math.min(9, stepNum)));
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  async function handleRecaptureAppScreenshot() {
    if (!onChangeScreenshots) return;
    setCapturingShot(true);
    try {
      const res = await fetch('/api/brand/auto-fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUrl: project.targetUrl,
          targetDomain: project.targetDomain,
          appName: project.appName,
        }),
      });
      const data = await res.json();
      if (res.ok && data.appScreenshot) {
        const rest = screenshots.filter((s) => !s.id.startsWith('auto_shot_'));
        onChangeScreenshots([data.appScreenshot, ...rest].slice(0, 6));
      }
    } finally {
      setCapturingShot(false);
    }
  }

  function handleUploadPhoneScreenshot(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !onChangeScreenshots) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      if (!base64) return;
      const uploaded: SessionUploadedImage = {
        id: `manual_shot_${Date.now()}`,
        name: file.name,
        mimeType: (file.type || 'image/png') as 'image/png' | 'image/jpeg' | 'image/webp',
        dataBase64: base64,
        previewUrl: dataUrl,
      };
      onChangeScreenshots([uploaded, ...screenshots].slice(0, 6));
    };
    reader.readAsDataURL(file);
  }

  const showStep = (stepNum: number) => viewMode === 'desktop' || wizardStep === stepNum;

  const stepStatuses: Array<{ num: number; labelBm: string; labelEn: string; done: boolean }> = [
    { num: 1, labelBm: '1. Gaya', labelEn: '1. Style', done: Boolean(project.selectedStyle) },
    { num: 2, labelBm: '2. Cari Idea', labelEn: '2. Ideas', done: ideas.length > 0 || panels.length > 0 },
    { num: 3, labelBm: '3. Pilih Cerita', labelEn: '3. Pick', done: panels.length > 0 },
    { num: 4, labelBm: '4. Babak 1', labelEn: '4. Scene 1', done: Boolean(panelMedia[1]?.dataUrl) },
    { num: 5, labelBm: '5. Babak 2', labelEn: '5. Scene 2', done: Boolean(panelMedia[2]?.dataUrl) },
    { num: 6, labelBm: '6. App (Imej 3)', labelEn: '6. App (Img 3)', done: Boolean(panelMedia[3]?.dataUrl) },
    { num: 7, labelBm: '7. Babak 4', labelEn: '7. Scene 4', done: Boolean(panelMedia[4]?.dataUrl) },
    { num: 8, labelBm: '8. Video', labelEn: '8. Video', done: videosReadyCount === 4 },
    { num: 9, labelBm: '9. Lulus', labelEn: '9. Approve', done: Boolean(project.gateImagesApproved && allFourImagesReady) },
  ];

  return (
    <div className={viewMode === 'mobile' ? 'mx-auto max-w-xl space-y-5' : 'space-y-6'}>
      {/* Sticky Step-by-Step Progress Bar (1 -> 9) + Penukar Mod Telefon / PC */}
      <nav
        aria-label={lang === 'bm' ? 'Aliran Langkah 1 hingga 9' : 'Step 1 to 9 Flow'}
        className="sticky top-14 z-20 space-y-2 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/95"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold text-[#2563EB] dark:text-blue-400">
            {viewMode === 'mobile'
              ? lang === 'bm'
                ? `Mod Fokus Wizard · Langkah ${wizardStep} / 9`
                : `Wizard Focus · Step ${wizardStep} / 9`
              : lang === 'bm'
                ? 'Mod Paparan Penuh PC (1 – 9)'
                : 'Desktop Full View (1 – 9)'}
          </span>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('mobile')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                viewMode === 'mobile'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              📱 Telefon (1 Skrin)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('desktop')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                viewMode === 'desktop'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              💻 PC (Lebar)
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {stepStatuses.map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => goToStep(s.num)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'mobile' && wizardStep === s.num
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : s.done
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-[#2563EB] hover:text-[#2563EB] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
              }`}
            >
              {s.done && <Check className="h-3 w-3" />}
              <span>{lang === 'bm' ? s.labelBm : s.labelEn}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* LANGKAH 1: Pilih Gaya Visual, Nisbah Skrin & Kualiti Video */}
      {showStep(1) && (
      <section
        id="studio-step-1"
        className="scroll-mt-32 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Pilihan Watak Utama (Kunci 100% dari Babak 1 -> 2 -> 4, elak watak tertukar!) */}
        {onChangeActorType && (
          <div className="mb-5 rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/25">
            <p className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
              {lang === 'bm'
                ? '🎭 Pilih Watak Utama Bercakap (Dikunci Sama Dari Babak 1 → 2 → 4)'
                : '🎭 Choose Main Speaking Character (Locked Across Scenes 1 → 2 → 4)'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
              {lang === 'bm'
                ? 'Pilih Orang jika mahu 0% kucing; semua idea cerita, skrip & video akan auto-ikut watak pilihan anda.'
                : 'Pick Human for 0% cats; all story ideas, scripts & videos automatically follow your chosen speaker.'}
            </p>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
              {(
                [
                  {
                    id: 'human',
                    labelBm: '🧑 Orang Bercakap (UGC)',
                    labelEn: '🧑 Human Speaker (UGC)',
                    descBm: 'Orang Malaysia cerita ke kamera · 0% kucing',
                    descEn: 'Real human storytime · 0% cats',
                  },
                  {
                    id: 'cat',
                    labelBm: '🐱 Kucing Bercakap',
                    labelEn: '🐱 Talking Cat',
                    descBm: 'Kucing pelbagai warna & lokasi',
                    descEn: 'Expressive cat · varied colors & places',
                  },
                  {
                    id: 'cartoon3d',
                    labelBm: '🎨 Watak Kartun / 3D',
                    labelEn: '🎨 3D / Cartoon Character',
                    descBm: '1 watak animasi 3D konsisten',
                    descEn: '1 consistent 3D animated character',
                  },
                ] as const
              ).map((opt) => {
                const active = actorType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeActorType(opt.id)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <p className="text-xs font-bold">{lang === 'bm' ? opt.labelBm : opt.labelEn}</p>
                    <p
                      className={`mt-0.5 text-[10px] ${
                        active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {lang === 'bm' ? opt.descBm : opt.descEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400">
              {lang === 'bm' ? 'LANGKAH 1 / 9' : 'STEP 1 / 9'}
            </span>
            <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'bm'
                ? '1. Pilih Gaya Visual, Nisbah Skrin & Kualiti Video'
                : '1. Choose Visual Style, Aspect Ratio & Video Quality'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bm'
                ? 'Setiap gaya menghasilkan rupa imej yang berbeza sepenuhnya (Sinematik, Komik 2D, Foto Sebenar, atau Animasi 3D).'
                : 'Each style produces a distinctly different visual medium (Cinematic, 2D Comic, Photorealistic, or 3D Animation).'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(['9:16', '16:9'] as AspectRatioId[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => onUpdateProject({ aspectRatio: ratio })}
                  className={`rounded-md px-3 py-1 font-mono text-xs font-medium transition-colors tabular-nums ${
                    project.aspectRatio === ratio
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {ratio} {ratio === '9:16' ? 'TikTok' : 'Wide'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(['360p', '720p'] as VideoQualityId[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdateProject({ videoQuality: q })}
                  className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors tabular-nums ${
                    project.videoQuality === q
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {VISUAL_STYLES.map((style) => {
            const active = project.selectedStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                onClick={async () => {
                  await onUpdateProject({ selectedStyle: style.id as VisualStyleId });
                  goToStep(2);
                }}
                className={`overflow-hidden rounded-xl border text-left transition-all ${
                  active
                    ? 'border-[#2563EB] ring-2 ring-[#2563EB]/25'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                }`}
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                  <img
                    src={style.previewImage}
                    alt={lang === 'bm' ? style.labelBm : style.labelEn}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'bm' ? style.labelBm : style.labelEn}
                    </p>
                    {active && (
                      <span className="rounded bg-[#2563EB] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {lang === 'bm' ? 'DIPILIH' : 'ACTIVE'}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {lang === 'bm' ? style.descBm : style.descEn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
        {viewMode === 'mobile' && (
          <div className="mt-5 flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => goToStep(2)}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <span>Seterusnya (Langkah 2) →</span>
            </button>
          </div>
        )}
      </section>
      )}

      {/* LANGKAH 2 & 3: Cari Idea Cerita Viral -> Pilih 1 Idea (Auto-Bina Babak 1..4 + Imej) */}
      {(showStep(2) || showStep(3)) && (
      <section
        id="studio-step-2"
        className="scroll-mt-32 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400">
              {lang === 'bm' ? 'LANGKAH 2 / 9' : 'STEP 2 / 9'}
            </span>
            <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'bm'
                ? '2. Pilih Kategori & Jana Idea Cerita (Watak Bercakap Terus)'
                : '2. Choose Category & Generate Viral Story Ideas (Talking Character)'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {lang === 'bm'
                ? 'Watak dalam imej sendiri yang bercakap terus ke kamera (bukan suara latar belakang). Imej 3 memaparkan tangkap layar sebenar app anda.'
                : 'The on-screen character speaks directly to camera with lip-sync (no off-screen voiceover). Image 3 showcases your real live app screenshot.'}
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
            00:00 → 00:36 · 4 × 9s
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {VIRAL_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.id);
                  onUpdateProject({ viralCategory: cat.id });
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#2563EB] bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {lang === 'bm' ? cat.labelBm : cat.labelEn}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <input
            type="text"
            maxLength={300}
            value={customTopic}
            onChange={(e) => setCustomTopic(e.target.value)}
            placeholder={
              lang === 'bm'
                ? 'Petunjuk cerita pilihan (cth: kucing oren bijak buka peti sejuk tengah malam)...'
                : 'Optional story prompt (e.g. clever ginger cat raiding the midnight fridge)...'
            }
            className="h-10 min-w-[240px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="button"
            disabled={findingIdeas || planningScript}
            onClick={async () => {
              await onFindIdeas(category, customTopic);
              setTimeout(() => goToStep(3), 120);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            {findingIdeas ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            {findingIdeas
              ? pick(UI_COPY.studio.findingIdeas, lang)
              : pick(UI_COPY.studio.findIdeas, lang)}
          </button>
          {customTopic.trim().length >= 6 && (
            <button
              type="button"
              disabled={planningScript}
              onClick={() => {
                goToStep(4);
                void onBuildScriptSequential(customTopic.trim());
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              {planningScript ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              {pick(UI_COPY.studio.useIdea, lang)}
            </button>
          )}
        </div>

        {/* LANGKAH 3: Pilih 1 Idea Cerita (terus auto-bina Babak 1..4 + Imej) */}
        <div id="studio-step-3" className="scroll-mt-32 mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400">
                {lang === 'bm' ? 'LANGKAH 3 / 9' : 'STEP 3 / 9'}
              </span>
              <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'bm'
                  ? '3. Pilih 1 Idea Cerita (Tekan untuk Auto-Bina Babak 1–4 & Imej)'
                  : '3. Pick 1 Story Idea (Auto-Builds Scenes 1–4 & Images)'}
              </h3>
            </div>
          </div>

          {ideas.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              {lang === 'bm'
                ? 'Tekan butang "Cari Idea Cerita Viral" pada Langkah 2 di atas untuk melihat 3 cadangan cerita terbaik.'
                : 'Click "Find Viral Story Ideas" in Step 2 above to generate 3 tailored story ideas.'}
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {ideas.map((idea) => (
                <div
                  key={idea.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'bm' ? idea.titleBm : idea.titleEn}
                    </h4>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      <strong>0–9s:</strong> {lang === 'bm' ? idea.hookBm : idea.hookEn}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      <strong>9–18s:</strong> {lang === 'bm' ? idea.cliffhangerBm : idea.cliffhangerEn}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      <strong>27–36s:</strong> {lang === 'bm' ? idea.endingBm : idea.endingEn}
                    </p>
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'bm' ? idea.whyViralBm : idea.whyViralEn}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={planningScript}
                    onClick={() => {
                      goToStep(4);
                      void onBuildScriptSequential(
                        `${idea.titleEn} — Hook: ${idea.hookEn} | Cliffhanger: ${idea.cliffhangerEn} | Ending: ${idea.endingEn}`
                      );
                    }}
                    className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                  >
                    {planningScript && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {planningScript
                      ? pick(UI_COPY.studio.buildingScript, lang)
                      : lang === 'bm'
                        ? 'Pilih & Auto-Bina Babak 1–4'
                        : 'Select & Auto-Build Scenes 1–4'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sequential Scene Generation Live Tracker (Scene 1 -> 2 -> 3 -> 4) */}
        {planningScript && (
          <div className="mt-5 rounded-lg border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
            <div className="flex items-center justify-between text-xs font-semibold text-[#2563EB] dark:text-blue-400">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {pick(UI_COPY.studio.buildingScript, lang)}
              </span>
              <span className="font-mono tabular-nums">
                {lang === 'bm'
                  ? `Babak ${activeBuildingScene ?? 1} / 4`
                  : `Scene ${activeBuildingScene ?? 1} / 4`}
              </span>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-4">
              {SCENE_SLOTS.map((slot) => {
                const isDone = activeBuildingScene !== null && slot.num < activeBuildingScene;
                const isCurrent = activeBuildingScene === slot.num;
                return (
                  <div
                    key={slot.num}
                    className={`rounded-md border px-3 py-2 text-xs ${
                      isCurrent
                        ? 'border-[#2563EB] bg-white text-[#2563EB] dark:bg-slate-900 dark:text-blue-400'
                        : isDone
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'border-slate-200 bg-white/60 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span>0{slot.num}</span>
                      <span>{slot.time}</span>
                    </div>
                    <p className="mt-0.5 truncate font-medium">
                      {isDone
                        ? lang === 'bm'
                          ? 'Skrip & Imej Siap'
                          : 'Script & Image Ready'
                        : isCurrent
                          ? lang === 'bm'
                            ? 'Menjana Skrip & Imej...'
                            : 'Building Script & Image...'
                          : lang === 'bm'
                            ? 'Menunggu'
                            : 'Queued'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {viewMode === 'mobile' && (
          <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => goToStep(1)}
              className="inline-flex h-10 items-center rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              ← Kembali
            </button>
            <button
              type="button"
              onClick={() => goToStep(4)}
              className="inline-flex h-10 items-center rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Seterusnya (Babak 1) →
            </button>
          </div>
        )}
      </section>
      )}

      {studioError && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{studioError}</span>
        </div>
      )}

      {/* LANGKAH 4 hingga 7: Babak 1, Babak 2, Babak 3 (Paparan Sebenar App) & Babak 4 — Susunan Satu Persatu Ke Bawah */}
      {(viewMode === 'desktop' || wizardStep >= 4) && (
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400">
              {lang === 'bm' ? 'LANGKAH 4 – 7 / 9' : 'STEPS 4 – 7 / 9'}
            </span>
            <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'bm'
                ? '4–7. Skrip, Prompt & Imej Setiap Babak (Susunan Satu Persatu)'
                : '4–7. Scene Scripts, Prompts & Images (One-by-One Flow)'}
            </h2>
            <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {panels.length}/4 {lang === 'bm' ? 'skrip' : 'scripts'} · {imagesReadyCount}/4{' '}
              {lang === 'bm' ? 'imej' : 'images'} · {videosReadyCount}/4{' '}
              {lang === 'bm' ? 'video 9s' : '9s videos'} ({videosReadyCount * 9}s / 36s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Prompt Language Mode Switcher */}
            <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  { id: 'bm', label: 'BM' },
                  { id: 'en', label: 'EN' },
                  { id: 'both', label: 'BM + EN' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPromptLangView(m.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    promptLangView === m.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {panels.length === 4 && (
              <>
                <button
                  type="button"
                  onClick={onGenerateAllImages}
                  disabled={anyGeneratingImage}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                >
                  {anyGeneratingImage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5" />
                  )}
                  {pick(UI_COPY.studio.generateAllImages, lang)}
                </button>
                <button
                  type="button"
                  onClick={onRenderAllVideos}
                  disabled={!allFourImagesReady || anyRenderingVideo}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {anyRenderingVideo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Film className="h-3.5 w-3.5" />
                  )}
                  {pick(UI_COPY.video.renderAllClips, lang)}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Visual 36-Second Sequence Bar */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SCENE_SLOTS.map((slot) => {
            const p = panelByNumber.get(slot.num);
            const hasImg = Boolean(panelMedia[slot.num]?.dataUrl);
            const hasVid = Boolean(panelMedia[slot.num]?.videoUrl);
            return (
              <div
                key={slot.num}
                className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    0{slot.num} · {slot.time}
                  </span>
                  <span
                    className={
                      hasVid
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : hasImg
                          ? 'text-[#2563EB] dark:text-blue-400'
                          : p
                            ? 'text-slate-600 dark:text-slate-400'
                            : 'text-slate-400'
                    }
                  >
                    {hasVid ? 'MP4 9s' : hasImg ? 'IMG' : p ? 'SCRIPT' : '—'}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'bm' ? slot.bm : slot.en}
                </p>
              </div>
            );
          })}
        </div>

        {/* Character Bible Continuity Strip */}
        {characterBible && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-slate-100">
              {lang === 'bm' ? 'Kesinambungan Watak (Panel 1, 2 & 4):' : 'Character Continuity Bible (Panels 1, 2 & 4):'}
            </strong>{' '}
            {characterBible}
          </div>
        )}

        {panels.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-slate-300 px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {lang === 'bm'
              ? 'Pilih satu idea cerita viral di atas atau masukkan topik sendiri untuk membina 4 babak skrip dan prompt dwibahasa BM & EN secara berjujukan.'
              : 'Pick a viral story idea above or enter a custom topic to sequentially generate all 4 scene scripts and bilingual BM & EN prompts.'}
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {panels
              .filter((panel) => viewMode === 'desktop' || wizardStep === panel.panelNumber + 3)
              .map((panel) => {
              const num = panel.panelNumber;
              const stepNum = num + 3; // Babak 1 = Langkah 4, Babak 2 = Langkah 5, Babak 3 = Langkah 6, Babak 4 = Langkah 7
              const media = panelMedia[num];
              const isGenImg = Boolean(generatingPanels[num]);
              const isRenVid = Boolean(renderingPanels[num]);
              const isRegenScript = regeneratingScene === num;
              const isPromo = num === 3;
              const slotMeta = SCENE_SLOTS[num - 1];
              const showPrompts = Boolean(expandedPrompts[num]);
              const hasUnsavedEdits = Boolean(
                draftEdits[num] && Object.keys(draftEdits[num]).length > 0
              );
              const activeMediaView =
                previewMode[num] === 'video' && media?.videoUrl ? 'video' : 'image';

              const showBm = promptLangView === 'bm' || promptLangView === 'both';
              const showEn = promptLangView === 'en' || promptLangView === 'both';

              return (
                <div
                  key={num}
                  id={`studio-step-${stepNum}`}
                  className="scroll-mt-32 flex flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  {/* Card Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#2563EB] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        {lang === 'bm' ? `LANGKAH ${stepNum}` : `STEP ${stepNum}`}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {lang === 'bm' ? `Babak ${num}` : `Panel ${num}`} ·{' '}
                        {lang === 'bm' ? slotMeta.bm : slotMeta.en}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                        {panel.timeRange}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {media?.videoUrl && (
                        <div className="flex items-center rounded bg-slate-200/80 p-0.5 dark:bg-slate-800">
                          <button
                            type="button"
                            onClick={() => setPreviewMode((prev) => ({ ...prev, [num]: 'image' }))}
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              activeMediaView === 'image'
                                ? 'bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100'
                                : 'text-slate-500'
                            }`}
                          >
                            IMG
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewMode((prev) => ({ ...prev, [num]: 'video' }))}
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              activeMediaView === 'video'
                                ? 'bg-white text-emerald-700 dark:bg-slate-900 dark:text-emerald-400'
                                : 'text-slate-500'
                            }`}
                          >
                            MP4
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={isRegenScript || planningScript}
                        onClick={() => onRegenerateScene(num)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline disabled:opacity-50"
                      >
                        {isRegenScript ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3 w-3" />
                        )}
                        {pick(UI_COPY.studio.regenSceneScript, lang)}
                      </button>
                    </div>
                  </div>

                  {/* Image / 9s Video Stage */}
                  <div
                    className={`relative flex w-full items-center justify-center overflow-hidden bg-slate-100 dark:bg-slate-950 ${
                      project.aspectRatio === '9:16' ? 'aspect-[9/11] max-h-[360px]' : 'aspect-video'
                    }`}
                  >
                    {activeMediaView === 'video' && media?.videoUrl ? (
                      <video
                        key={media.videoUrl}
                        src={media.videoUrl}
                        controls
                        loop
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : media?.dataUrl ? (
                      <>
                        <img
                          src={media.dataUrl}
                          alt={`Panel ${num}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        {isPromo && logo && (
                          <img
                            src={logo.previewUrl}
                            alt="Brand logo"
                            referrerPolicy="no-referrer"
                            className="absolute left-3 top-3 h-10 w-10 rounded-lg bg-white/90 object-contain p-1 shadow"
                          />
                        )}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3">
                          <p className="text-xs font-semibold text-white">
                            {lang === 'bm'
                              ? getFieldValue(panel, 'onScreenTextBm')
                              : getFieldValue(panel, 'onScreenTextEn')}
                          </p>
                        </div>
                      </>
                    ) : isGenImg ? (
                      <div className="flex flex-col items-center gap-2 text-slate-500">
                        <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
                        <span className="text-xs">
                          {lang === 'bm' ? 'Menjana imej...' : 'Generating keyframe...'}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2 p-6 text-center text-slate-400">
                        <ImageIcon className="h-7 w-7" />
                        <span className="text-xs">
                          {lang === 'bm' ? 'Belum dijana' : 'Keyframe not generated yet'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card Body: Bilingual Script + Editable Prompts */}
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div className="space-y-3 text-xs">
                      {/* Voiceover & Caption Summary */}
                      <div className="space-y-1.5">
                        {showBm && (
                          <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                            <strong className="text-slate-900 dark:text-slate-100">VO (BM):</strong>{' '}
                            {getFieldValue(panel, 'voiceoverBm')}
                          </p>
                        )}
                        {showEn && (
                          <p className="leading-relaxed text-slate-600 dark:text-slate-400">
                            <strong className="text-slate-900 dark:text-slate-100">VO (EN):</strong>{' '}
                            {getFieldValue(panel, 'voiceoverEn')}
                          </p>
                        )}
                      </div>

                      {/* Panel 3 In-App Trust Proof & How-To Steps */}
                      {isPromo && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                          <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{pick(UI_COPY.studio.proofTitle, lang)}</span>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-emerald-700 tabular-nums dark:text-emerald-400">
                            {qcSummary.fixedCount}/{qcSummary.totalCount} QC{' '}
                            {lang === 'bm' ? 'lulus' : 'passed'} · {screenshots.length}{' '}
                            {lang === 'bm' ? 'tangkapan skrin' : 'screenshots'} ·{' '}
                            {project.targetDomain || project.targetUrl}
                          </p>
                          {panel.howToSteps && panel.howToSteps.length > 0 && (
                            <ol className="mt-2 space-y-1 text-slate-700 dark:text-slate-300">
                              {panel.howToSteps.map((s, idx) => (
                                <li key={idx}>
                                  {idx + 1}. <strong>{lang === 'bm' ? s.titleBm : s.titleEn}:</strong>{' '}
                                  {lang === 'bm' ? s.actionBm : s.actionEn}
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      )}

                      {/* Bilingual Prompts Accordion (BM & EN) */}
                      <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPrompts((prev) => ({ ...prev, [num]: !prev[num] }))
                          }
                          className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-800 hover:text-[#2563EB] dark:text-slate-200"
                        >
                          <span>{pick(UI_COPY.studio.promptsTitle, lang)}</span>
                          {showPrompts ? (
                            <ChevronUp className="h-4 w-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-slate-400" />
                          )}
                        </button>

                        {showPrompts && (
                          <div className="mt-3 space-y-3">
                            {/* Image Prompts (BM & EN) */}
                            {showBm && (
                              <div>
                                <div className="mb-1 flex items-center justify-between">
                                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                    {pick(UI_COPY.studio.imagePromptBmLabel, lang)}
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyPrompt(
                                        `img-bm-${num}`,
                                        getFieldValue(panel, 'imagePromptBm')
                                      )
                                    }
                                    className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                                  >
                                    {copiedPromptKey === `img-bm-${num}` ? (
                                      <Check className="h-3 w-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                    {pick(UI_COPY.video.copy, lang)}
                                  </button>
                                </div>
                                <textarea
                                  rows={2}
                                  maxLength={1500}
                                  value={getFieldValue(panel, 'imagePromptBm')}
                                  onChange={(e) => setFieldDraft(num, 'imagePromptBm', e.target.value)}
                                  className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-800 outline-none focus:border-[#2563EB] focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                                />
                              </div>
                            )}

                            {showEn && (
                              <div>
                                <div className="mb-1 flex items-center justify-between">
                                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                    {pick(UI_COPY.studio.imagePromptEnLabel, lang)}
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyPrompt(
                                        `img-en-${num}`,
                                        getFieldValue(panel, 'imagePrompt')
                                      )
                                    }
                                    className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                                  >
                                    {copiedPromptKey === `img-en-${num}` ? (
                                      <Check className="h-3 w-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                    {pick(UI_COPY.video.copy, lang)}
                                  </button>
                                </div>
                                <textarea
                                  rows={2}
                                  maxLength={1500}
                                  value={getFieldValue(panel, 'imagePrompt')}
                                  onChange={(e) => setFieldDraft(num, 'imagePrompt', e.target.value)}
                                  className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-800 outline-none focus:border-[#2563EB] focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                                />
                              </div>
                            )}

                            {/* Video Motion Prompts (BM & EN) */}
                            {showBm && (
                              <div>
                                <div className="mb-1 flex items-center justify-between">
                                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                    {pick(UI_COPY.studio.videoPromptBmLabel, lang)}
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyPrompt(
                                        `vid-bm-${num}`,
                                        getFieldValue(panel, 'videoMotionPromptBm')
                                      )
                                    }
                                    className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                                  >
                                    {copiedPromptKey === `vid-bm-${num}` ? (
                                      <Check className="h-3 w-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                    {pick(UI_COPY.video.copy, lang)}
                                  </button>
                                </div>
                                <textarea
                                  rows={2}
                                  maxLength={1200}
                                  value={getFieldValue(panel, 'videoMotionPromptBm')}
                                  onChange={(e) =>
                                    setFieldDraft(num, 'videoMotionPromptBm', e.target.value)
                                  }
                                  className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-800 outline-none focus:border-[#2563EB] focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                                />
                              </div>
                            )}

                            {showEn && (
                              <div>
                                <div className="mb-1 flex items-center justify-between">
                                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                    {pick(UI_COPY.studio.videoPromptEnLabel, lang)}
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyPrompt(
                                        `vid-en-${num}`,
                                        getFieldValue(panel, 'videoMotionPrompt')
                                      )
                                    }
                                    className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                                  >
                                    {copiedPromptKey === `vid-en-${num}` ? (
                                      <Check className="h-3 w-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                    {pick(UI_COPY.video.copy, lang)}
                                  </button>
                                </div>
                                <textarea
                                  rows={2}
                                  maxLength={1200}
                                  value={getFieldValue(panel, 'videoMotionPrompt')}
                                  onChange={(e) =>
                                    setFieldDraft(num, 'videoMotionPrompt', e.target.value)
                                  }
                                  className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-800 outline-none focus:border-[#2563EB] focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                                />
                              </div>
                            )}

                            {hasUnsavedEdits && (
                              <button
                                type="button"
                                disabled={Boolean(savingPanel[num])}
                                onClick={() => handleCommitPanelEdits(panel)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-[11px] font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
                              >
                                {savingPanel[num] ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Save className="h-3 w-3" />
                                )}
                                {pick(UI_COPY.studio.savePromptEdits, lang)}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Per-Panel Image + Image-to-Video Actions */}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isGenImg}
                        onClick={() => onGenerateImage(num)}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {isGenImg ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ImageIcon className="h-3.5 w-3.5" />
                        )}
                        {media?.dataUrl
                          ? pick(UI_COPY.studio.regenerate, lang)
                          : pick(UI_COPY.studio.generateOne, lang)}
                      </button>

                      <button
                        type="button"
                        disabled={!media?.dataBase64 || isRenVid}
                        onClick={async () => {
                          await onRenderVideo(num);
                          setPreviewMode((prev) => ({ ...prev, [num]: 'video' }));
                        }}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                      >
                        {isRenVid ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Film className="h-3.5 w-3.5" />
                        )}
                        {isRenVid
                          ? lang === 'bm'
                            ? 'Menjana 9s...'
                            : 'Rendering 9s...'
                          : pick(UI_COPY.studio.renderClipInline, lang)}
                      </button>

                      {media?.videoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            triggerDownload(media.videoUrl!, `lapisqc-scene-${num}-9s.mp4`)
                          }
                          aria-label={`Download clip ${num} MP4`}
                          className="inline-flex h-9 items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pilihan B: Pratonton & Pengesahan Tangkap Layar Sebenar App Untuk Imej 3 */}
        {(viewMode === 'desktop' || wizardStep === 6) && (
          <div className="mt-5 rounded-xl border border-sky-200 bg-sky-50/60 p-4 dark:border-sky-900/60 dark:bg-sky-950/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-sky-900 dark:text-sky-200">
                  📱 Pratonton Tangkap Layar Sebenar App (Untuk Imej 3)
                </p>
                <p className="mt-0.5 text-[11px] text-sky-700 dark:text-sky-300">
                  Sahkan gambar skrin app ini dahulu sebelum menekan Jana Imej 3 — atau muat naik tangkap layar terus daripada telefon anda.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={capturingShot}
                  onClick={handleRecaptureAppScreenshot}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 text-xs font-semibold text-sky-800 hover:bg-sky-50 disabled:opacity-50 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200"
                >
                  {capturingShot ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  <span>Auto-Tangkap Semula</span>
                </button>
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-700">
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>Muat Naik Dari Telefon</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleUploadPhoneScreenshot}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
            {screenshots[0]?.previewUrl ? (
              <div className="mt-3 flex items-center gap-4">
                <img
                  src={screenshots[0].previewUrl}
                  alt="Pratonton Tangkap Layar Sebenar App"
                  className="h-44 w-auto rounded-xl border border-slate-300 bg-white object-contain shadow-sm"
                />
                <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                    ✓ Skrin sebenar sedia ditampal ke Imej 3!
                  </p>
                  <p>Jika skrin ini tepat, tekan butang <b>Jana Imej</b> pada Babak 3 di atas.</p>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                Belum ada pratonton tangkap layar — tekan <b>Auto-Tangkap Semula</b> atau <b>Muat Naik Dari Telefon</b>.
              </p>
            )}
          </div>
        )}

        {/* Butang Navigasi Wizard (← Kembali / Seterusnya →) untuk Langkah 4–9 */}
        {viewMode === 'mobile' && wizardStep >= 4 && (
          <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => goToStep(wizardStep - 1)}
              className="inline-flex h-10 items-center rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              ← Kembali (Langkah {wizardStep - 1})
            </button>
            {wizardStep < 9 && (
              <button
                type="button"
                onClick={() => goToStep(wizardStep + 1)}
                className="inline-flex h-10 items-center rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Seterusnya (Langkah {wizardStep + 1}) →
              </button>
            )}
          </div>
        )}

        {/* LANGKAH 8: Jana Semua Video Watak Bercakap (Lip-Sync 4 × 9s) */}
        {showStep(8) && (
        <div
          id="studio-step-8"
          className="scroll-mt-32 mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950"
        >
          <div>
            <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400">
              {lang === 'bm' ? 'LANGKAH 8 / 9' : 'STEP 8 / 9'}
            </span>
            <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'bm'
                ? '8. Jana Video Semua Babak (Watak Bercakap Terus Lip-Sync)'
                : '8. Render All Scene Videos (Direct Talking Character Lip-Sync)'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bm'
                ? 'Watak dalam setiap imej akan bercakap terus ke kamera mengikut skrip BM (bukan suara latar belakang).'
                : 'Characters speak directly to camera in Bahasa Malaysia with lip-sync (no off-screen voiceover).'}
            </p>
          </div>
          <button
            type="button"
            onClick={onRenderAllVideos}
            disabled={!allFourImagesReady || anyRenderingVideo}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            {anyRenderingVideo ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Film className="h-4 w-4" />
            )}
            {pick(UI_COPY.video.renderAllClips, lang)}
          </button>
        </div>
        )}

        {/* LANGKAH 9: Luluskan Semua Imej & Terus ke Studio Video Akhir */}
        {showStep(9) && (
        <div
          id="studio-step-9"
          className="scroll-mt-32 mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-slate-800"
        >
          <div className="space-y-1">
            <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
              {lang === 'bm' ? 'LANGKAH 9 / 9' : 'STEP 9 / 9'}
            </span>
            <div className="flex items-start gap-2 text-sm">
            {project.gateImagesApproved && allFourImagesReady ? (
              <>
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-400">
                  {lang === 'bm'
                    ? 'Pintu 2 lulus — 4 panel & bukti ujian dalam app telah disahkan.'
                    : 'Gate 2 passed — 4 panels & in-app proof approved.'}
                </span>
              </>
            ) : (
              <>
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span className="text-slate-600 dark:text-slate-400">
                  {pick(UI_COPY.studio.needAllImages, lang)}
                </span>
              </>
            )}
            </div>
          </div>

          <button
            type="button"
            disabled={!allFourImagesReady}
            onClick={onApproveImagesGate}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
          >
            {allFourImagesReady ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            {pick(UI_COPY.studio.approveImagesBtn, lang)}
          </button>
        </div>
        )}
      </section>
      )}
    </div>
  );
}
