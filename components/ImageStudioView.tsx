'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  Film,
  ImageIcon,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  Wand2,
} from 'lucide-react';
import {
  AspectRatioId,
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
  appBriefNote?: string;
  analyzingBrief?: boolean;
  onChangeAppBriefNote?: (note: string) => void;
  onAnalyzeAndLockAppBrief?: () => Promise<void>;
  onGoToQc: () => void;
  onUpdateProject: (patch: Partial<ProjectRecord>) => Promise<void>;
  onFindIdeas: (category: string, customTopic: string) => Promise<void>;
  onDeleteIdea?: (ideaId: string) => void;
  onBuildScriptSequential: (ideaText: string) => Promise<void>;
  onRegenerateScene: (panelNumber: 1 | 2 | 3 | 4) => Promise<void>;
  onSavePanelEdits: (panelNumber: 1 | 2 | 3 | 4, patch: Partial<EditablePanelFields>) => Promise<void>;
  onGenerateImage: (panelNumber: 1 | 2 | 3 | 4) => Promise<void>;
  onGenerateAllImages: () => Promise<void>;
  onClearPanelImage?: (panelNumber: 1 | 2 | 3 | 4) => void;
  onRenderVideo: (panelNumber: 1 | 2 | 3 | 4) => Promise<boolean | void>;
  onRenderAllVideos: () => Promise<void>;
  onChangeScreenshots?: (imgs: SessionUploadedImage[]) => void;
  onApproveImagesGate: () => Promise<void>;
}

const SCENE_SLOTS = [
  { num: 1 as const, time: '0–9s', bm: 'Babak 1 · Hook Cerita', en: 'Scene 1 · Story Hook' },
  { num: 2 as const, time: '9–18s', bm: 'Babak 2 · Sambungan', en: 'Scene 2 · Continuation' },
  { num: 3 as const, time: '18–27s', bm: 'Babak 3 · Skrin Sebenar App', en: 'Scene 3 · Real App Screen' },
  { num: 4 as const, time: '27–36s', bm: 'Babak 4 · Penamat & CTA', en: 'Scene 4 · Finale & CTA' },
];

export function ImageStudioView({
  project,
  panels,
  panelMedia,
  ideas,
  findingIdeas,
  planningScript,
  activeBuildingScene,
  regeneratingScene,
  generatingPanels,
  studioError,
  lang,
  actorType = 'human',
  onChangeActorType,
  appBriefNote = '',
  analyzingBrief = false,
  onChangeAppBriefNote,
  onAnalyzeAndLockAppBrief,
  onGoToQc,
  onUpdateProject,
  onFindIdeas,
  onDeleteIdea,
  onBuildScriptSequential,
  onRegenerateScene,
  onSavePanelEdits,
  onGenerateImage,
  onGenerateAllImages,
  onClearPanelImage,
  onApproveImagesGate,
}: ImageStudioViewProps) {
  const [category, setCategory] = useState(project.viralCategory || VIRAL_CATEGORIES[0].id);
  const [customTopic, setCustomTopic] = useState('');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [editingPanelNum, setEditingPanelNum] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<{ voiceoverBm: string; imagePrompt: string }>({
    voiceoverBm: '',
    imagePrompt: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const generatedImgCount = [1, 2, 3, 4].filter((n) => Boolean(panelMedia[n]?.dataUrl)).length;
  const all4ImagesReady = generatedImgCount === 4;
  const anyGenerating = Object.values(generatingPanels).some(Boolean);

  // Auto-advance Step 1 -> Step 2 when 4 panels are created, and Step 2 -> Step 3 when all 4 images are ready
  useEffect(() => {
    if (all4ImagesReady && step === 2) {
      setStep(3);
    }
  }, [all4ImagesReady, step]);

  if (!project.gateQcApproved) {
    return (
      <div className="bento-card bento-hero-tint p-10 text-center">
        <Lock className="mx-auto h-8 w-8 text-amber-600 dark:text-amber-400" />
        <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
          {pick(UI_COPY.studio.lockedTitle, lang)}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {lang === 'bm'
            ? 'Sila sahkan Pintu 1 di Tab 1 (Audit QC) terlebih dahulu untuk membuka Studio 4 Imej.'
            : 'Please approve Gate 1 in Tab 1 (Audit QC) first to unlock the 4-Image Studio.'}
        </p>
        <button
          type="button"
          onClick={onGoToQc}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-[#4F46E5] px-5 text-sm font-medium text-white hover:bg-indigo-700"
        >
          {pick(UI_COPY.studio.goToQc, lang)}
        </button>
      </div>
    );
  }

  async function handleSelectIdeaAndAutoAdvance(idea: ViralIdeaOption) {
    const promoPart = idea.promoBm ? ` | Babak 3 Promosi App: ${idea.promoBm}` : '';
    const summary = `${idea.titleBm} — Babak 1: ${idea.hookBm} | Babak 2: ${idea.cliffhangerBm}${promoPart} | Babak 4 Penamat & CTA: ${idea.endingBm}`;
    setStep(2);
    await onBuildScriptSequential(summary);
  }

  function openEditPanel(panel: StoryPanelRecord) {
    setEditingPanelNum(panel.panelNumber);
    setEditDraft({
      voiceoverBm: panel.voiceoverBm || panel.captionBm || '',
      imagePrompt: panel.imagePrompt || '',
    });
  }

  async function saveEditPanel(num: 1 | 2 | 3 | 4) {
    setSavingEdit(true);
    try {
      await onSavePanelEdits(num, {
        voiceoverBm: editDraft.voiceoverBm,
        captionBm: editDraft.voiceoverBm,
        imagePrompt: editDraft.imagePrompt,
      });
      setEditingPanelNum(null);
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* BAR 3 LANGKAH BERSIH & AUTOMATIK */}
      <nav className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { n: 1 as const, title: '1. Watak & Idea', done: panels.length === 4 },
              { n: 2 as const, title: `2. 4 Imej (${generatedImgCount}/4)`, done: all4ImagesReady },
              { n: 3 as const, title: '3. Editor Video', done: project.gateImagesApproved },
            ]
          ).map((s) => (
            <button
              key={s.n}
              type="button"
              onClick={() => setStep(s.n)}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all ${
                step === s.n
                  ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                  : s.done
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
              }`}
            >
              {s.done && <Check className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{s.title}</span>
            </button>
          ))}
        </div>
      </nav>

      {studioError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{studioError}</span>
        </div>
      )}

      {/* LANGKAH 1: NOTA KUNCI LINK + PILIH WATAK + GAYA + CARI IDEA (AUTO-MASUK LANGKAH 2) */}
      {step === 1 && (
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {/* 1.0 Nota Kunci Profil App (Kekal Ikut Link — Jangan Padam!) */}
          {onChangeAppBriefNote && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    🔒 Nota Kunci Profil App (Kekal Ikut Link · Tidak Lari Tema)
                  </p>
                  <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                    🔍 Link Kajian App (Ikut Projek): <span className="font-mono font-semibold">{project.targetDomain || project.targetUrl || 'Belum diisi'}</span>
                    <br />
                    📣 Link Promosi Video &amp; Media Sosial (Dikunci Tetap): <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">https://fzhab.online</span>
                  </p>
                </div>
                {onAnalyzeAndLockAppBrief && (
                  <button
                    type="button"
                    disabled={analyzingBrief || !project.targetUrl}
                    onClick={() => void onAnalyzeAndLockAppBrief()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-[11px] font-bold text-white hover:bg-amber-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    {analyzingBrief ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    <span>{analyzingBrief ? 'Menganalisis Link...' : '🔍 Auto-Analisis Link & Kunci Nota'}</span>
                  </button>
                )}
              </div>
              <textarea
                rows={5}
                value={appBriefNote}
                onChange={(e) => onChangeAppBriefNote(e.target.value)}
                placeholder="Tekan 'Auto-Analisis Link & Kunci Nota' di atas (atau tulis sendiri): App ini untuk apa, masalah apa yang diselesaikan, cara kerja & ciri utama..."
                className="mt-2.5 w-full rounded-lg border border-amber-300/80 bg-white p-2.5 text-xs leading-relaxed text-slate-800 outline-none focus:border-amber-500 dark:border-amber-800 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}

          {/* 1A. Watak Utama */}
          {onChangeActorType && (
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                🎭 1. Pilih Watak Utama (Dikunci Sama Babak 1 → 2 → 4)
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {(
                  [
                    { id: 'human', label: '🧑 Orang Bercakap (UGC)', desc: 'Orang Malaysia cerita ke kamera · 0% kucing' },
                    { id: 'cat', label: '🐱 Kucing Bercakap', desc: 'Kucing pelbagai warna & lokasi' },
                    { id: 'cartoon3d', label: '🎨 Watak Kartun / 3D', desc: '1 watak animasi 3D konsisten' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeActorType(opt.id)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                      actorType === opt.id
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100'
                    }`}
                  >
                    <p className="text-xs font-bold">{opt.label}</p>
                    <p className={`mt-0.5 text-[10px] ${actorType === opt.id ? 'text-indigo-100' : 'text-slate-500'}`}>
                      {opt.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 1B. Gaya Visual + Nisbah + Kualiti */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                🎨 2. Pilih Gaya Visual & Format
              </p>
              <div className="flex items-center gap-2">
                {(['9:16', '16:9'] as AspectRatioId[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onUpdateProject({ aspectRatio: r })}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold ${
                      project.aspectRatio === r
                        ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                        : 'border-slate-200 text-slate-500 dark:border-slate-700'
                    }`}
                  >
                    {r}
                  </button>
                ))}
                {(['360p', '720p'] as VideoQualityId[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onUpdateProject({ videoQuality: q })}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold ${
                      project.videoQuality === q
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 text-slate-500 dark:border-slate-700'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {VISUAL_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onUpdateProject({ selectedStyle: st.id as VisualStyleId })}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                    project.selectedStyle === st.id
                      ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                  }`}
                >
                  {lang === 'bm' ? st.labelBm : st.labelEn}
                </button>
              ))}
            </div>
          </div>

          {/* 1C. Cari Idea Cerita Viral */}
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
              💡 3. Pilih Genre Filem / Cerita &amp; Cari Idea (Klik Idea → Auto-Bina 4 Babak)
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {VIRAL_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                    category === c.id
                      ? 'border-[#4F46E5] bg-[#4F46E5] text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                  }`}
                >
                  {lang === 'bm' ? c.labelBm : c.labelEn}
                </button>
              ))}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <input
                type="text"
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="Topik tambahan pilihan (cth: kisah pagi sibuk, jimat masa)..."
                className="h-10 min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={findingIdeas}
                onClick={() => onFindIdeas(category, customTopic)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#4F46E5] px-4 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {findingIdeas ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                <span>{findingIdeas ? 'Mencari Idea...' : 'Cari 3 Idea Cerita'}</span>
              </button>
            </div>

            {ideas.length > 0 && (
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                {ideas.map((idea) => (
                  <div
                    key={idea.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {idea.titleBm}
                      </p>
                      <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                        <strong>Babak 1:</strong> {idea.hookBm}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                        <strong>Babak 2:</strong> {idea.cliffhangerBm}
                      </p>
                      <p className="mt-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                        <strong>Babak 3 (Promosi App):</strong>{' '}
                        {idea.promoBm ||
                          `Tunjuk skrin sebenar ${project.appName || 'app'} & ajak layari ${project.targetDomain || 'fzhab.online'}`}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                        <strong>Babak 4 (Penamat &amp; Domain):</strong> {idea.endingBm}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={planningScript}
                        onClick={() => void handleSelectIdeaAndAutoAdvance(idea)}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        <span>Pilih Idea Ini → Langkah 2</span>
                      </button>
                      {onDeleteIdea && (
                        <button
                          type="button"
                          onClick={() => onDeleteIdea(idea.id)}
                          aria-label="Padam idea"
                          title="Padam idea ini"
                          className="inline-flex h-9 items-center justify-center rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-bold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {panels.length === 4 && (
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-4 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                >
                  <span>Terus ke Langkah 2 (4 Imej) →</span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* LANGKAH 2: 4 IMEJ BABAK DALAM 1 BARIS MELINTANG (----) + BOLEH PADAM & ULANG */}
      {step === 2 && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                🖼️ Langkah 2: 4 Imej Babak Melintang ({generatedImgCount}/4 Siap)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Leret kiri ↔ kanan. Jika mana-mana imej tidak sesuai, tekan <strong>Padam</strong> dan jana semula.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={panels.length < 4 || anyGenerating || planningScript}
                onClick={onGenerateAllImages}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#4F46E5] px-4 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {anyGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>{anyGenerating ? 'Menjana 4 Imej...' : '⚡ Jana Semua 4 Imej'}</span>
              </button>
              {all4ImagesReady && (
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Langkah 3: Masuk Editor Video →</span>
                </button>
              )}
            </div>
          </div>

          {planningScript && (
            <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-medium text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>
                Sedang membina skrip 1 cerita bersambung (Babak {activeBuildingScene ?? 1}/4)...
              </span>
            </div>
          )}

          {/* 1 BARIS MELINTANG (----) */}
          <div className="flex flex-nowrap gap-4 overflow-x-auto pb-2 snap-x">
            {SCENE_SLOTS.map((slot) => {
              const panel = panels.find((p) => p.panelNumber === slot.num);
              const media = panelMedia[slot.num];
              const isGen = Boolean(generatingPanels[slot.num]);
              const isRegenScript = regeneratingScene === slot.num;
              const isEditing = editingPanelNum === slot.num;

              return (
                <div
                  key={slot.num}
                  className="w-[270px] shrink-0 snap-start overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {slot.bm}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">{slot.time}</span>
                  </div>

                  {/* Image Preview Box */}
                  <div className="relative aspect-[9/16] w-full bg-slate-900">
                    {media?.dataUrl ? (
                      <img
                        src={media.dataUrl}
                        alt={slot.bm}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center p-4 text-center text-xs text-slate-400">
                        <ImageIcon className="mb-2 h-7 w-7 opacity-40" />
                        <span>{panel ? 'Belum dijana' : 'Pilih idea di Langkah 1'}</span>
                      </div>
                    )}
                    {(isGen || isRegenScript) && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-white">
                        <Loader2 className="h-6 w-6 animate-spin" />
                        <span className="text-xs font-medium">
                          {isRegenScript ? 'Ulang Skrip...' : 'Menjana Imej...'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Script + Actions */}
                  <div className="space-y-2.5 p-3">
                    {panel && !isEditing && (
                      <p className="line-clamp-3 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                        “{panel.voiceoverBm || panel.captionBm}”
                      </p>
                    )}

                    {panel && isEditing && (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={editDraft.voiceoverBm}
                          onChange={(e) => setEditDraft((d) => ({ ...d, voiceoverBm: e.target.value }))}
                          placeholder="Dialog BM (maks 15 perkataan)"
                          className="w-full rounded-lg border border-slate-300 bg-white p-2 text-[11px] text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <textarea
                          rows={2}
                          value={editDraft.imagePrompt}
                          onChange={(e) => setEditDraft((d) => ({ ...d, imagePrompt: e.target.value }))}
                          placeholder="Prompt imej (EN)"
                          className="w-full rounded-lg border border-slate-300 bg-white p-2 text-[11px] text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => void saveEditPanel(slot.num)}
                            className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded bg-emerald-600 text-[11px] font-bold text-white"
                          >
                            <Save className="h-3 w-3" /> Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPanelNum(null)}
                            className="rounded border border-slate-300 px-2 text-[11px]"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={!panel || isGen}
                        onClick={() => onGenerateImage(slot.num)}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-[#2563EB] px-2 text-[11px] font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3 w-3 ${isGen ? 'animate-spin' : ''}`} />
                        <span>{media?.dataUrl ? 'Tukar Imej' : 'Jana Imej'}</span>
                      </button>

                      {media?.dataUrl && onClearPanelImage && (
                        <button
                          type="button"
                          onClick={() => onClearPanelImage(slot.num)}
                          title="Padam imej ini jika tidak sesuai"
                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 text-[11px] font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {panel && !isEditing && (
                        <button
                          type="button"
                          onClick={() => openEditPanel(panel)}
                          title="Edit dialog / prompt"
                          className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {media?.dataUrl && (
                        <button
                          type="button"
                          onClick={() => triggerDownload(media.dataUrl, `babak-${slot.num}.png`)}
                          title="Muat turun imej"
                          className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {panel && (
                      <button
                        type="button"
                        disabled={isRegenScript}
                        onClick={() => onRegenerateScene(slot.num)}
                        className="w-full text-center text-[10px] font-medium text-slate-500 hover:text-[#2563EB]"
                      >
                        ↻ Jana semula skrip babak {slot.num}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* LANGKAH 3: 1 BUTANG BESAR TERUS MASUK KE EDITOR VIDEO OPENCUT (TAB 4) */}
      {step === 3 && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 text-center dark:border-emerald-900/60 dark:bg-emerald-950/25">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600 dark:text-emerald-400" />
          <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-slate-100">
            {all4ImagesReady
              ? '✅ Semua 4 Imej Babak Sudah Siap & Lulus!'
              : `Sila lengkapkan 4 imej di Langkah 2 dahulu (${generatedImgCount}/4 siap)`}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 dark:text-slate-300">
            Tekan butang di bawah untuk terus masuk ke <strong>Editor Video OpenCut (Tab 4)</strong> — jana video, suara pembaca BM automatik, muzik latar, kapsyen viral & eksport jadi 1 video.
          </p>

          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {([1, 2, 3, 4] as const).map((n) => (
              <div key={n} className="h-24 w-14 overflow-hidden rounded-lg border border-slate-300 bg-black">
                {panelMedia[n]?.dataUrl && (
                  <img src={panelMedia[n].dataUrl} alt={`Babak ${n}`} className="h-full w-full object-cover" />
                )}
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              ← Semak / Tukar Imej
            </button>
            <button
              type="button"
              disabled={!all4ImagesReady}
              onClick={onApproveImagesGate}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white shadow-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              {all4ImagesReady ? <Unlock className="h-4 w-4" /> : <Film className="h-4 w-4" />}
              <span>🎬 Masuk ke Editor Video OpenCut (Tab 4)</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
