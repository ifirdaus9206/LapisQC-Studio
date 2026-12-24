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
  onApproveImagesGate,
}: ImageStudioViewProps) {
  const [category, setCategory] = useState(project.viralCategory || 'cat');
  const [customTopic, setCustomTopic] = useState('');
  const [promptLangView, setPromptLangView] = useState<LanguageMode>('both');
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

  return (
    <div className="space-y-7">
      {/* Step 1: Viral Story Idea Finder + Direct Sequential Script Trigger */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {pick(UI_COPY.studio.stepIdea, lang)}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {lang === 'bm'
                ? 'Panel 1, 2 & 4 menceritakan kisah tontonan tinggi (cth: kucing bijak/keluarga) untuk umur 12–50 tahun. Panel 3 menyelitkan promosi app + bukti QC, diikuti penjana imej-ke-video 4 × 9s.'
                : 'Panels 1, 2 & 4 tell a high-retention entertainment story (e.g. clever cat) for ages 12–50. Panel 3 delivers your mid-roll app promo + QC proof, ready for 4 × 9s image-to-video.'}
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
            onClick={() => onFindIdeas(category, customTopic)}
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
              onClick={() => onBuildScriptSequential(customTopic.trim())}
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
                          ? 'Siap'
                          : 'Ready'
                        : isCurrent
                          ? lang === 'bm'
                            ? 'Menulis BM & EN...'
                            : 'Writing BM & EN...'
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

        {ideas.length > 0 && (
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {ideas.map((idea) => (
              <div
                key={idea.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'bm' ? idea.titleBm : idea.titleEn}
                  </h3>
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
                  onClick={() =>
                    onBuildScriptSequential(
                      `${idea.titleEn} — Hook: ${idea.hookEn} | Cliffhanger: ${idea.cliffhangerEn} | Ending: ${idea.endingEn}`
                    )
                  }
                  className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {planningScript && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {planningScript
                    ? pick(UI_COPY.studio.buildingScript, lang)
                    : pick(UI_COPY.studio.useIdea, lang)}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Step 2: 4 Visual Styles, Aspect Ratio & Video Resolution */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {pick(UI_COPY.studio.styleLabel, lang)}
          </h2>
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
                onClick={() => onUpdateProject({ selectedStyle: style.id as VisualStyleId })}
                className={`overflow-hidden rounded-xl border text-left transition-all ${
                  active
                    ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20'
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
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'bm' ? style.labelBm : style.labelEn}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {lang === 'bm' ? style.descBm : style.descEn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {studioError && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{studioError}</span>
        </div>
      )}

      {/* Step 3: 4-Panel Viral TikTok 36s Image-to-Video Campaign Builder */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'bm'
                ? '3. Pembina Kempen TikTok 4 Panel (36 Saat · Imej-ke-Video)'
                : '3. 4-Panel Viral TikTok 36s Image-to-Video Builder'}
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
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {panels.map((panel) => {
              const num = panel.panelNumber;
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
                  className="flex flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  {/* Card Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {lang === 'bm' ? `Panel ${num}` : `Panel ${num}`} ·{' '}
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

        {/* Strict Gate 2 Approval Bar */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-slate-800">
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
      </section>
    </div>
  );
}
