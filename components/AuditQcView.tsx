'use client';

import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileDown,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  AuditArchitectureProfile,
  AuditProtocolStage,
  computeQcSummary,
  computeSeverityMetrics,
  FIELD_LIMITS,
  formatIssueTimestamp,
  LanguageMode,
  ProjectRecord,
  QC_LAYERS,
  QcCodeFixFrameworkHint,
  QcCodeFixReport,
  QcItemRecord,
  QcLayerId,
  QcSeverityId,
  QcStatusId,
  SessionUploadedImage,
  SEVERITY_WEIGHTS,
  UiLang,
} from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';
import { fileToCompressedImage } from '@/lib/mediaClient';
import { exportQcAuditPdf } from '@/lib/pdfReport';
import { TestingProtocolPanel } from './TestingProtocolPanel';
import { QcCodeFixPanel } from './QcCodeFixPanel';

export interface ManualQcIssueInput {
  layer: QcLayerId;
  severity: QcSeverityId;
  titleBm: string;
  titleEn: string;
  findingBm: string;
  findingEn: string;
  fixStepsBm: string;
  fixStepsEn: string;
  evidence: string;
}

interface AuditQcViewProps {
  project: ProjectRecord;
  qcItems: QcItemRecord[];
  logo: SessionUploadedImage | null;
  screenshots: SessionUploadedImage[];
  extraNotes: string;
  auditing: boolean;
  auditError: string | null;
  auditSources: Array<{ url: string; title?: string }>;
  auditSummary: { bm: string; en: string } | null;
  architectureProfile?: AuditArchitectureProfile | null;
  protocolStages?: AuditProtocolStage[];
  savingProject: boolean;
  lang: UiLang;
  onUpdateProjectDraft: (patch: Partial<ProjectRecord>) => void;
  onSaveProjectDetails: () => Promise<void>;
  onChangeLogo: (img: SessionUploadedImage | null) => void;
  onChangeScreenshots: (imgs: SessionUploadedImage[]) => void;
  onChangeExtraNotes: (notes: string) => void;
  onRunAudit: (layerFilter?: 'all' | 'perf_security' | QcLayerId) => Promise<void>;
  onUpdateQcItem: (
    itemId: string,
    patch: Partial<Pick<QcItemRecord, 'status' | 'fixNote' | 'severity'>>
  ) => Promise<void>;
  onAddManualQcItem: (input: ManualQcIssueInput) => Promise<void>;
  onDeleteQcItem: (itemId: string) => Promise<void>;
  onClearOldQcIssues?: () => Promise<void>;
  onApproveGate: () => Promise<void>;
}

const EMPTY_MANUAL: ManualQcIssueInput = {
  layer: 'ux_beauty',
  severity: 'visual_issue',
  titleBm: '',
  titleEn: '',
  findingBm: '',
  findingEn: '',
  fixStepsBm: '',
  fixStepsEn: '',
  evidence: '',
};

export function AuditQcView({
  project,
  qcItems,
  logo,
  screenshots,
  extraNotes,
  auditing,
  auditError,
  auditSources,
  auditSummary,
  architectureProfile = null,
  protocolStages = [],
  savingProject,
  lang,
  onUpdateProjectDraft,
  onSaveProjectDetails,
  onChangeLogo,
  onChangeScreenshots,
  onChangeExtraNotes,
  onRunAudit,
  onUpdateQcItem,
  onAddManualQcItem,
  onDeleteQcItem,
  onClearOldQcIssues,
  onApproveGate,
}: AuditQcViewProps) {
  const [layerFilter, setLayerFilter] = useState<'all' | QcLayerId>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | QcSeverityId>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | QcStatusId>('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'severity' | 'status'>('severity');
  const [showBothLangs, setShowBothLangs] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const [manualOpen, setManualOpen] = useState(false);
  const [manualForm, setManualForm] = useState<ManualQcIssueInput>(EMPTY_MANUAL);
  const [submittingManual, setSubmittingManual] = useState(false);
  const [pdfLang, setPdfLang] = useState<LanguageMode>('both');
  const [exportingPdf, setExportingPdf] = useState(false);

  const [frameworkHint, setFrameworkHint] = useState<QcCodeFixFrameworkHint>('auto');
  const [codeFixReport, setCodeFixReport] = useState<QcCodeFixReport | null>(null);
  const [analyzingCodeFix, setAnalyzingCodeFix] = useState(false);
  const [codeFixError, setCodeFixError] = useState<string | null>(null);
  const codeFixSectionRef = useRef<HTMLDivElement | null>(null);

  const [autoFetchingBrand, setAutoFetchingBrand] = useState(false);
  const [autoBrandMsg, setAutoBrandMsg] = useState<string | null>(null);
  const lastAutoFetchedRef = useRef<string>('');

  async function handleAutoFetchBrand(force = false) {
    const rawUrl = String(project.targetUrl || '').trim();
    const rawDom = String(project.targetDomain || '').trim();
    const lookupKey = (rawUrl || rawDom).toLowerCase();
    if (!lookupKey || (!force && lastAutoFetchedRef.current === lookupKey)) return;
    if (!lookupKey.includes('.')) return;

    lastAutoFetchedRef.current = lookupKey;
    setAutoFetchingBrand(true);
    setAutoBrandMsg(null);
    try {
      const res = await fetch('/api/brand/auto-fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUrl: rawUrl,
          targetDomain: rawDom,
          appName: project.appName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal auto-cari maklumat app.');

      if (data.logo) {
        onChangeLogo(data.logo);
      }
      if (Array.isArray(data.appScreenshots) && data.appScreenshots.length > 0 && (force || screenshots.length === 0)) {
        onChangeScreenshots(data.appScreenshots.slice(0, 6));
      } else if (data.appScreenshot && (force || screenshots.length === 0)) {
        const rest = screenshots.filter((s) => !s.id.startsWith('auto_shot_'));
        onChangeScreenshots([data.appScreenshot, ...rest].slice(0, 6));
      }

      const isDefaultName =
        !project.appName?.trim() ||
        project.appName.trim() === 'Projek Baharu' ||
        project.appName.trim() === 'New Project';

      onUpdateProjectDraft({
        ...(isDefaultName && data.appName ? { appName: data.appName } : {}),
        ...(data.targetUrl && !rawUrl ? { targetUrl: data.targetUrl } : {}),
        ...(data.targetDomain ? { targetDomain: data.targetDomain } : {}),
        ...(data.brandTagline && (force || !project.brandTagline?.trim())
          ? { brandTagline: data.brandTagline }
          : {}),
        ...(data.selectedStyle ? { selectedStyle: data.selectedStyle } : {}),
        ...(data.logo ? { hasLogo: true } : {}),
      });

      if (data.howToTryPanel3Bm && (force || !extraNotes.trim())) {
        onChangeExtraNotes(data.howToTryPanel3Bm);
      }

      setAutoBrandMsg(
        lang === 'bm'
          ? `✅ Auto-isi siap! ${data.logo ? 'Logo rasmi app (Imej 3 & Penutup), ' : ''}tagline menarik, gaya terbaik (${data.selectedStyle || 'cinematic'}) & panduan cara cuba Video Imej 3 sudah diisi automatik.`
          : `✅ Auto-filled! ${data.logo ? 'Official app logo (Panel 3 & Outro), ' : ''}tagline, best style (${data.selectedStyle || 'cinematic'}) & Panel 3 try-it guide populated.`
      );
    } catch (err) {
      setAutoBrandMsg(
        lang === 'bm'
          ? `⚠️ ${err instanceof Error ? err.message : 'Gagal auto-cari logo.'}`
          : `⚠️ ${err instanceof Error ? err.message : 'Failed to auto-fetch brand.'}`
      );
    } finally {
      setAutoFetchingBrand(false);
    }
  }

  React.useEffect(() => {
    const hasDomain = Boolean(String(project.targetUrl || project.targetDomain || '').includes('.'));
    if (hasDomain && !logo && !autoFetchingBrand) {
      void handleAutoFetchBrand(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  async function handleRunCodeFixAnalysis(targetIssues?: QcItemRecord[]) {
    const selected = (targetIssues && targetIssues.length > 0 ? targetIssues : qcItems).slice(0, 12);
    if (selected.length === 0) return;

    setAnalyzingCodeFix(true);
    setCodeFixError(null);
    try {
      const res = await fetch('/api/audit/code-fix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appName: project.appName || 'Target App',
          targetUrl: project.targetUrl || '',
          targetDomain: project.targetDomain || '',
          frameworkHint,
          detectedStack: architectureProfile?.detectedStack ?? [],
          architectureSummary:
            (lang === 'bm'
              ? architectureProfile?.architectureSummaryBm
              : architectureProfile?.architectureSummaryEn) || '',
          issues: selected.map((it) => ({
            id: it.id,
            layer: it.layer,
            severity: it.severity,
            status: it.status,
            titleBm: it.titleBm,
            titleEn: it.titleEn,
            findingBm: it.findingBm,
            findingEn: it.findingEn,
            fixStepsBm: it.fixStepsBm,
            fixStepsEn: it.fixStepsEn,
            evidence: it.evidence,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI code-fix analysis failed.');
      setCodeFixReport(data.report);
    } catch (err) {
      setCodeFixError(err instanceof Error ? err.message : String(err));
    } finally {
      setAnalyzingCodeFix(false);
    }
  }

  async function handleApplyAiFixNote(issueId: string, note: string, markFixed = false) {
    await onUpdateQcItem(issueId, {
      fixNote: note,
      ...(markFixed ? { status: 'fixed' as QcStatusId } : {}),
    });
    setNoteDrafts((prev) => ({ ...prev, [issueId]: note }));
  }

  function handleExportPdf() {
    setExportingPdf(true);
    try {
      exportQcAuditPdf({
        project,
        qcItems,
        auditSummary,
        pdfLang,
      });
    } finally {
      setTimeout(() => setExportingPdf(false), 350);
    }
  }

  const appQcItems = useMemo(() => qcItems.filter((item) => item.layer !== 'playstore'), [qcItems]);
  const summary = useMemo(() => computeQcSummary(appQcItems), [appQcItems]);
  const severityMetrics = useMemo(() => computeSeverityMetrics(appQcItems), [appQcItems]);
  const blockersRemaining = summary.criticalOpen + summary.visualOpen;
  const hasCompletedAudit = Boolean(
    auditSummary?.bm || auditSummary?.en || protocolStages.length > 0 || appQcItems.length > 0
  );
  const canUnlockGate = hasCompletedAudit && blockersRemaining === 0;

  const liveProtocolStages = useMemo(() => {
    return protocolStages
      .filter((stage) => stage.layer !== 'playstore')
      .map((stage) => {
        const openForLayer = appQcItems.filter(
          (i) => i.layer === stage.layer && i.status !== 'fixed'
        );
        if (openForLayer.length === 0) {
          return {
            ...stage,
            status: 'pass' as const,
            failedChecks: 0,
            passedChecks: stage.checksRun,
          };
        }
        const hasCritical = openForLayer.some((i) => i.severity === 'critical');
        return {
          ...stage,
          status: hasCritical ? ('fail' as const) : ('warn' as const),
          failedChecks: openForLayer.length,
          passedChecks: Math.max(0, stage.checksRun - openForLayer.length),
        };
      });
  }, [protocolStages, appQcItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = appQcItems.filter((item) => {
      if (layerFilter !== 'all' && item.layer !== layerFilter) return false;
      if (severityFilter !== 'all' && item.severity !== severityFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (q) {
        const hay = `${item.titleBm} ${item.titleEn} ${item.findingBm} ${item.findingEn} ${item.fixStepsBm} ${item.fixStepsEn} ${item.evidence} ${item.fixNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const statusOrder: Record<QcStatusId, number> = { open: 0, in_progress: 1, fixed: 2 };
    return [...list].sort((a, b) => {
      if (sortBy === 'severity') {
        const diff = (SEVERITY_WEIGHTS[b.severity] ?? 0) - (SEVERITY_WEIGHTS[a.severity] ?? 0);
        if (diff !== 0) return diff;
        return statusOrder[a.status] - statusOrder[b.status];
      }
      const sDiff = statusOrder[a.status] - statusOrder[b.status];
      if (sDiff !== 0) return sDiff;
      return (SEVERITY_WEIGHTS[b.severity] ?? 0) - (SEVERITY_WEIGHTS[a.severity] ?? 0);
    });
  }, [qcItems, layerFilter, severityFilter, statusFilter, searchQuery, sortBy]);

  async function handleLogoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await fileToCompressedImage(file, 512, 0.9);
    onChangeLogo(compressed);
    onUpdateProjectDraft({ hasLogo: true });
    e.target.value = '';
  }

  async function handleScreenshotFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    const remaining = Math.max(0, 6 - screenshots.length);
    const compressedList = await Promise.all(
      files.slice(0, remaining).map((f) => fileToCompressedImage(f, 1280, 0.8))
    );
    const next = [...screenshots, ...compressedList];
    onChangeScreenshots(next);
    onUpdateProjectDraft({ screenshotCount: next.length });
    e.target.value = '';
  }

  function removeScreenshot(id: string) {
    const next = screenshots.filter((s) => s.id !== id);
    onChangeScreenshots(next);
    onUpdateProjectDraft({ screenshotCount: next.length });
  }

  async function handleCreateManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const hasTitle = manualForm.titleBm.trim() || manualForm.titleEn.trim();
    if (!hasTitle) return;
    setSubmittingManual(true);
    try {
      await onAddManualQcItem({
        ...manualForm,
        titleBm: (manualForm.titleBm.trim() || manualForm.titleEn.trim()).slice(0, FIELD_LIMITS.title),
        titleEn: (manualForm.titleEn.trim() || manualForm.titleBm.trim()).slice(0, FIELD_LIMITS.title),
        findingBm: (manualForm.findingBm.trim() || manualForm.findingEn.trim()).slice(0, FIELD_LIMITS.finding),
        findingEn: (manualForm.findingEn.trim() || manualForm.findingBm.trim()).slice(0, FIELD_LIMITS.finding),
        fixStepsBm: (manualForm.fixStepsBm.trim() || manualForm.fixStepsEn.trim()).slice(0, FIELD_LIMITS.fixSteps),
        fixStepsEn: (manualForm.fixStepsEn.trim() || manualForm.fixStepsBm.trim()).slice(0, FIELD_LIMITS.fixSteps),
        evidence: manualForm.evidence.trim().slice(0, FIELD_LIMITS.evidence) || project.targetUrl || 'Manual QA',
      });
      setManualForm(EMPTY_MANUAL);
      setManualOpen(false);
    } finally {
      setSubmittingManual(false);
    }
  }

  function severityStyle(severity: QcSeverityId) {
    if (severity === 'critical') return 'text-red-600 dark:text-red-400';
    if (severity === 'visual_issue') return 'text-amber-600 dark:text-amber-400';
    if (severity === 'medium') return 'text-blue-600 dark:text-blue-400';
    return 'text-slate-500 dark:text-slate-400';
  }

  function healthColor(score: number) {
    if (score >= 85) return 'text-emerald-600 dark:text-emerald-400';
    if (score >= 55) return 'text-amber-600 dark:text-amber-400';
    return 'text-red-600 dark:text-red-400';
  }

  function healthBarColor(score: number) {
    if (score >= 85) return 'bg-emerald-600 dark:bg-emerald-500';
    if (score >= 55) return 'bg-amber-500';
    return 'bg-red-600';
  }

  return (
    <div className="space-y-6">
      {/* Input & Asset Section */}
      <section className="bento-card p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {pick(UI_COPY.input.sectionTitle, lang)}
          </h2>
          <button
            type="button"
            onClick={onSaveProjectDetails}
            disabled={savingProject}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {savingProject && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {pick(UI_COPY.input.saveDetails, lang)}
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {pick(UI_COPY.input.appName, lang)}
            </label>
            <input
              type="text"
              maxLength={120}
              value={project.appName}
              onChange={(e) => onUpdateProjectDraft({ appName: e.target.value })}
              placeholder={lang === 'bm' ? 'Contoh: KedaiKucing App' : 'e.g. MyApp Studio'}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition-colors focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {pick(UI_COPY.input.targetUrl, lang)}
            </label>
            <input
              type="url"
              maxLength={500}
              value={project.targetUrl}
              onChange={(e) => onUpdateProjectDraft({ targetUrl: e.target.value })}
              onBlur={() => void handleAutoFetchBrand(false)}
              placeholder="https://example.com"
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition-colors focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {pick(UI_COPY.input.targetDomain, lang)}
            </label>
            <input
              type="text"
              maxLength={200}
              value={project.targetDomain}
              onChange={(e) => onUpdateProjectDraft({ targetDomain: e.target.value })}
              onBlur={() => void handleAutoFetchBrand(false)}
              placeholder="https://domain-anda.com"
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition-colors focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {pick(UI_COPY.input.brandTagline, lang)}
            </label>
            <input
              type="text"
              maxLength={200}
              value={project.brandTagline ?? ''}
              onChange={(e) => onUpdateProjectDraft({ brandTagline: e.target.value })}
              placeholder={
                lang === 'bm'
                  ? 'Mudah, pantas dan telah diuji'
                  : 'Simple, fast, and QC-tested'
              }
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition-colors focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Logo + Screenshots Upload */}
        <div className="mt-5 grid gap-5 border-t border-slate-200 pt-5 md:grid-cols-3 dark:border-slate-800">
          <div>
            <span className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {pick(UI_COPY.input.logoLabel, lang)}
            </span>
            <div className="flex items-center gap-3">
              {logo ? (
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950">
                  <img
                    src={logo.previewUrl}
                    alt="App logo"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain p-1"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onChangeLogo(null);
                      onUpdateProjectDraft({ hasLogo: false });
                    }}
                    className="absolute right-0.5 top-0.5 rounded bg-slate-900/75 p-0.5 text-white"
                    aria-label="Remove logo"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 text-slate-400 dark:border-slate-700">
                  <Upload className="h-4 w-4" />
                </div>
              )}
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                {pick(UI_COPY.input.uploadLogo, lang)}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoFile}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                disabled={autoFetchingBrand || !String(project.targetUrl || project.targetDomain || '').includes('.')}
                onClick={() => void handleAutoFetchBrand(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
              >
                {autoFetchingBrand ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {lang === 'bm' ? 'Auto-Cari Logo & Isi AI' : 'Auto-Fetch Logo & AI Fill'}
              </button>
            </div>
            {autoBrandMsg && (
              <p className="mt-2 text-[11px] leading-relaxed text-emerald-700 dark:text-emerald-400">
                {autoBrandMsg}
              </p>
            )}
          </div>

          <div className="md:col-span-2">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {pick(UI_COPY.input.screenshotsLabel, lang)}
              </span>
              <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {screenshots.length}/6
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {screenshots.map((shot) => (
                <div
                  key={shot.id}
                  className="relative h-14 w-20 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950"
                >
                  <img
                    src={shot.previewUrl}
                    alt={shot.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeScreenshot(shot.id)}
                    className="absolute right-0.5 top-0.5 rounded bg-slate-900/75 p-0.5 text-white"
                    aria-label="Remove screenshot"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {screenshots.length < 6 && (
                <label className="inline-flex h-14 cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 text-xs font-medium text-slate-600 transition-colors hover:border-[#2563EB] hover:text-[#2563EB] dark:border-slate-700 dark:text-slate-400">
                  <ImagePlus className="h-4 w-4" />
                  {pick(UI_COPY.input.uploadScreenshots, lang)}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    onChange={handleScreenshotFiles}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
            {pick(UI_COPY.input.notesLabel, lang)}
          </label>
          <textarea
            rows={2}
            maxLength={1500}
            value={extraNotes}
            onChange={(e) => onChangeExtraNotes(e.target.value)}
            placeholder={
              lang === 'bm'
                ? 'Terangkan aliran utama atau masalah yang anda ingin 6 ejen fokuskan...'
                : 'Describe key user flows or suspected bugs for the 6 agents to inspect...'
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'bm'
              ? 'Skala pemberat severiti: Kritikal 10 · Visual 7 · Sederhana 4 · Cadangan 1'
              : 'Severity weights: Critical 10 · Visual 7 · Medium 4 · Suggestion 1'}
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            {onClearOldQcIssues && (qcItems.length > 0 || screenshots.length > 0) && (
              <button
                type="button"
                onClick={async () => {
                  onChangeScreenshots([]);
                  await onClearOldQcIssues();
                }}
                disabled={auditing}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/80 px-3.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 whitespace-nowrap dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {lang === 'bm'
                  ? `Kosongkan Isu & Gambar Lama (${qcItems.length})`
                  : `Clear Old Issues & Shots (${qcItems.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => onRunAudit('perf_security')}
              disabled={auditing || !String(project.targetUrl ?? '').trim()}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/75 px-4 text-xs font-semibold text-[#4F46E5] transition-colors hover:bg-indigo-100/80 disabled:opacity-50 whitespace-nowrap dark:border-indigo-800/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/50"
            >
              {auditing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              {lang === 'bm'
                ? 'Imbas Mendalam Prestasi & Keselamatan'
                : 'Deep Performance & Security Scan'}
            </button>
            <button
              type="button"
              onClick={() => onRunAudit('all')}
              disabled={auditing || !String(project.targetUrl ?? '').trim()}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#4F46E5] px-5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
            >
              {auditing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {pick(UI_COPY.input.runningAudit, lang)}
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  {pick(UI_COPY.input.runAudit, lang)}
                </>
              )}
            </button>
          </div>
        </div>

        {auditError && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{auditError}</span>
          </div>
        )}
      </section>

      {/* Automated Testing Agent Protocol & Architecture Analysis */}
      <TestingProtocolPanel
        auditing={auditing}
        architectureProfile={architectureProfile}
        protocolStages={liveProtocolStages}
        activeLayerFilter={layerFilter}
        lang={lang}
        onSelectLayer={setLayerFilter}
      />

      {/* Weighted QC Health & Severity Bento Summary Deck */}
      <section className="bento-card bento-hero-tint p-5">
        <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
          {/* Radial Readiness Ring */}
          <div className="flex items-center gap-4 lg:col-span-4 lg:border-r lg:border-slate-200/80 lg:pr-5 dark:lg:border-slate-800">
            <svg className="h-16 w-16 shrink-0 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke="currentColor"
                strokeWidth="5.5"
                className="text-slate-200/90 dark:text-slate-800"
              />
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke={
                  severityMetrics.healthScore >= 85
                    ? '#16A34A'
                    : severityMetrics.healthScore >= 55
                      ? '#D97706'
                      : '#DC2626'
                }
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 26}
                strokeDashoffset={
                  2 * Math.PI * 26 * (1 - Math.max(0, Math.min(100, severityMetrics.healthScore)) / 100)
                }
              />
            </svg>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {pick(UI_COPY.qc.healthScoreLabel, lang)}
              </p>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span className={`font-mono text-2xl font-bold tabular-nums ${healthColor(severityMetrics.healthScore)}`}>
                  {severityMetrics.healthScore}
                </span>
                <span className="font-mono text-xs text-slate-400">/100</span>
              </div>
              <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                <div
                  className={`h-full transition-all duration-300 ${healthBarColor(severityMetrics.healthScore)}`}
                  style={{ width: `${severityMetrics.healthScore}%` }}
                />
              </div>
            </div>
          </div>

          {/* 5 Hairline-Separated Severity KPIs */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5 lg:col-span-8">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pick(UI_COPY.qc.riskScoreLabel, lang)}
              </p>
              <p
                className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                  severityMetrics.openRiskPoints > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {severityMetrics.openRiskPoints}
                <span className="text-xs font-normal text-slate-400">
                  /{severityMetrics.totalRiskPoints}
                </span>
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pick(UI_COPY.qc.criticalOpen, lang)}
              </p>
              <p
                className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                  summary.criticalOpen > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {summary.criticalOpen}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pick(UI_COPY.qc.visualOpen, lang)}
              </p>
              <p
                className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                  summary.visualOpen > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {summary.visualOpen}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pick(UI_COPY.qc.playStoreOpen, lang)}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                {summary.playStoreOpen}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pick(UI_COPY.qc.fixedCount, lang)}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                {summary.fixedCount}/{summary.totalCount}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6-Layer Agent Severity Matrix */}
      <section className="bento-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bm'
              ? 'Skor Kesihatan 7 Lapisan Ejen (Ejen 8 Google Play di Tab 2)'
              : '7-Agent Health Matrix (Agent 8 Google Play in Tab 2)'}
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'bm'
              ? 'Klik mana-mana lapisan untuk tapis senarai isu'
              : 'Click any layer to filter the issue tracker'}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {QC_LAYERS.filter((layer) => layer.id !== 'playstore').map((layer) => {
            const m = severityMetrics.perLayer[layer.id];
            const active = layerFilter === layer.id;
            return (
              <motion.div
                key={layer.id}
                whileHover={{ y: -2, transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] } }}
                whileTap={{ scale: 0.99, transition: { duration: 0.1 } }}
                className={`rounded-xl border p-3.5 transition-colors duration-150 ${
                  active
                    ? 'border-[#4F46E5] bg-indigo-50/50 dark:border-indigo-500 dark:bg-indigo-950/35'
                    : 'border-slate-200/90 hover:border-indigo-200 dark:border-slate-800 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setLayerFilter(active ? 'all' : layer.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'bm' ? layer.agentBm : layer.agentEn}
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {m.fixed}/{m.total} {lang === 'bm' ? 'selesai' : 'fixed'} ·{' '}
                      {lang === 'bm' ? 'risiko' : 'risk'} {m.openRiskPoints}
                    </p>
                  </button>
                  <span className={`font-mono text-sm font-semibold tabular-nums ${healthColor(m.healthScore)}`}>
                    {m.healthScore}%
                  </span>
                </div>

                <div className="mt-2.5 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full transition-all duration-300 ${healthBarColor(m.healthScore)}`}
                      style={{ width: `${m.healthScore}%` }}
                    />
                  </div>
                  {String(project.targetUrl ?? '').trim() && (
                    <button
                      type="button"
                      disabled={auditing}
                      onClick={() => onRunAudit(layer.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#4F46E5] disabled:opacity-50 whitespace-nowrap dark:text-slate-400 dark:hover:text-indigo-400"
                    >
                      <RefreshCw className={`h-3 w-3 ${auditing ? 'animate-spin' : ''}`} />
                      {lang === 'bm' ? 'Uji' : 'Scan'}
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}

          {/* Ejen 6 (Baharu): Butang, Suara/Audio & Peta/GPS */}
          {(() => {
            const e6Items = appQcItems.filter((i) =>
              /ejen 6|suara|audio|mikrofon|peta|map|gps|butang|button/i.test(
                `${i.agentName} ${i.titleBm} ${i.titleEn}`
              )
            );
            const e6Open = e6Items.filter((i) => i.status !== 'fixed');
            const e6Fixed = e6Items.length - e6Open.length;
            const e6Score = e6Open.length === 0 ? 100 : Math.max(25, 100 - e6Open.length * 20);
            return (
              <motion.div
                whileHover={{ y: -2, transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] } }}
                className="rounded-xl border border-indigo-200/90 bg-indigo-50/30 p-3.5 transition-colors duration-150 dark:border-indigo-900/60 dark:bg-indigo-950/20"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setLayerFilter('functional')}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'bm'
                        ? 'Ejen 6 · Butang, Suara & Peta'
                        : 'Agent 6 · Buttons, Voice & Maps'}
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {e6Fixed}/{e6Items.length} {lang === 'bm' ? 'selesai' : 'fixed'} ·{' '}
                      {e6Open.length === 0
                        ? lang === 'bm'
                          ? 'LULUS'
                          : 'PASS'
                        : `${e6Open.length} ${lang === 'bm' ? 'isu' : 'open'}`}
                    </p>
                  </button>
                  <span className={`font-mono text-sm font-semibold tabular-nums ${healthColor(e6Score)}`}>
                    {e6Score}%
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full transition-all duration-300 ${healthBarColor(e6Score)}`}
                      style={{ width: `${e6Score}%` }}
                    />
                  </div>
                  {String(project.targetUrl ?? '').trim() && (
                    <button
                      type="button"
                      disabled={auditing}
                      onClick={() => onRunAudit('functional')}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800 disabled:opacity-50 whitespace-nowrap dark:text-indigo-400"
                    >
                      <RefreshCw className={`h-3 w-3 ${auditing ? 'animate-spin' : ''}`} />
                      {lang === 'bm' ? 'Uji' : 'Scan'}
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })()}

          {/* Ejen 7 (Baharu): Log Masuk, Pembayaran Dalam App & Mod Luar Talian */}
          {(() => {
            const e7Items = appQcItems.filter((i) =>
              /ejen 7|log masuk|login|auth|bayar|billing|iklan|offline|pwa/i.test(
                `${i.agentName} ${i.titleBm} ${i.titleEn}`
              )
            );
            const e7Open = e7Items.filter((i) => i.status !== 'fixed');
            const e7Fixed = e7Items.length - e7Open.length;
            const e7Score = e7Open.length === 0 ? 100 : Math.max(25, 100 - e7Open.length * 20);
            return (
              <motion.div
                whileHover={{ y: -2, transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] } }}
                className="rounded-xl border border-indigo-200/90 bg-indigo-50/30 p-3.5 transition-colors duration-150 dark:border-indigo-900/60 dark:bg-indigo-950/20"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setLayerFilter('security')}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'bm'
                        ? 'Ejen 7 · Log Masuk, Bayaran & Offline'
                        : 'Agent 7 · Auth, Billing & Offline'}
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {e7Fixed}/{e7Items.length} {lang === 'bm' ? 'selesai' : 'fixed'} ·{' '}
                      {e7Open.length === 0
                        ? lang === 'bm'
                          ? 'LULUS'
                          : 'PASS'
                        : `${e7Open.length} ${lang === 'bm' ? 'isu' : 'open'}`}
                    </p>
                  </button>
                  <span className={`font-mono text-sm font-semibold tabular-nums ${healthColor(e7Score)}`}>
                    {e7Score}%
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full transition-all duration-300 ${healthBarColor(e7Score)}`}
                      style={{ width: `${e7Score}%` }}
                    />
                  </div>
                  {String(project.targetUrl ?? '').trim() && (
                    <button
                      type="button"
                      disabled={auditing}
                      onClick={() => onRunAudit('security')}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800 disabled:opacity-50 whitespace-nowrap dark:text-indigo-400"
                    >
                      <RefreshCw className={`h-3 w-3 ${auditing ? 'animate-spin' : ''}`} />
                      {lang === 'bm' ? 'Uji' : 'Scan'}
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })()}
        </div>
      </section>

      {/* Deep AI QC Code-Fix Analysis Studio + Unified GitHub Auto-Push */}
      <div ref={codeFixSectionRef}>
        <QcCodeFixPanel
          qcItems={qcItems}
          report={codeFixReport}
          analyzing={analyzingCodeFix}
          auditing={auditing}
          error={codeFixError}
          frameworkHint={frameworkHint}
          targetDomainOrUrl={project.targetDomain || project.targetUrl}
          lang={lang}
          onChangeFrameworkHint={setFrameworkHint}
          onRunAnalysis={handleRunCodeFixAnalysis}
          onApplyFixNote={handleApplyAiFixNote}
          onRerunAudit={() => onRunAudit('all')}
        />
      </div>

      {/* Honest Summary + Grounded Citations */}
      {auditSummary && (auditSummary.bm || auditSummary.en) && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {lang === 'bm' ? auditSummary.bm : auditSummary.en}
          </p>
          {showBothLangs && auditSummary.bm && auditSummary.en && (
            <p className="mt-2 border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
              {lang === 'bm' ? auditSummary.en : auditSummary.bm}
            </p>
          )}
          {auditSources.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{lang === 'bm' ? 'Rujukan:' : 'Sources:'}</span>
              {auditSources.map((s, idx) => (
                <a
                  key={idx}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-slate-300 underline-offset-2 hover:text-[#2563EB] dark:decoration-slate-700"
                >
                  {s.title || s.url}
                </a>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Gate 1 Issue Tracker Table */}
      <section className="bento-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {pick(UI_COPY.qc.title, lang)}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bm'
                ? 'Semak skor severiti, baiki isu di app anda, atau tambah isu manual dari ujian QA.'
                : 'Inspect severity scores, resolve issues in your app, or log manual QA findings.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex h-8 items-center overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950">
              <select
                value={pdfLang}
                onChange={(e) => setPdfLang(e.target.value as LanguageMode)}
                aria-label="PDF report language"
                className="h-full border-r border-slate-200 bg-transparent px-2 text-xs font-medium text-slate-600 outline-none dark:border-slate-700 dark:text-slate-300"
              >
                <option value="both">BM + EN</option>
                <option value="bm">BM</option>
                <option value="en">EN</option>
              </select>
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={exportingPdf}
                className="inline-flex h-full items-center gap-1.5 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {exportingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                ) : (
                  <FileDown className="h-3.5 w-3.5 text-[#2563EB]" />
                )}
                {exportingPdf
                  ? pick(UI_COPY.qc.exportingPdf, lang)
                  : pick(UI_COPY.qc.exportPdfBtn, lang)}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowBothLangs((v) => !v)}
              className={`h-8 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                showBothLangs
                  ? 'border-[#2563EB] bg-blue-50 text-[#2563EB] dark:bg-blue-950/50 dark:text-blue-400'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {pick(UI_COPY.qc.bilingualViewBoth, lang)}
            </button>
            <button
              type="button"
              onClick={() => setManualOpen((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              {pick(UI_COPY.qc.addManualBtn, lang)}
            </button>
          </div>
        </div>

        {/* Manual Issue Entry Drawer */}
        {manualOpen && (
          <form
            onSubmit={handleCreateManualSubmit}
            className="border-b border-slate-200 bg-slate-50/80 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/60"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {pick(UI_COPY.qc.addManualBtn, lang)}
              </span>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Close manual issue form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-4">
              <select
                value={manualForm.layer}
                onChange={(e) => setManualForm((f) => ({ ...f, layer: e.target.value as QcLayerId }))}
                className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {QC_LAYERS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {lang === 'bm' ? l.labelBm : l.labelEn}
                  </option>
                ))}
              </select>

              <select
                value={manualForm.severity}
                onChange={(e) =>
                  setManualForm((f) => ({ ...f, severity: e.target.value as QcSeverityId }))
                }
                className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="critical">
                  {pick(UI_COPY.qc.severityLabels.critical, lang)} (10/10)
                </option>
                <option value="visual_issue">
                  {pick(UI_COPY.qc.severityLabels.visual_issue, lang)} (7/10)
                </option>
                <option value="medium">
                  {pick(UI_COPY.qc.severityLabels.medium, lang)} (4/10)
                </option>
                <option value="suggestion">
                  {pick(UI_COPY.qc.severityLabels.suggestion, lang)} (1/10)
                </option>
              </select>

              <input
                type="text"
                maxLength={FIELD_LIMITS.title}
                value={manualForm.titleBm}
                onChange={(e) => setManualForm((f) => ({ ...f, titleBm: e.target.value }))}
                placeholder="Tajuk isu (BM)"
                className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                maxLength={FIELD_LIMITS.title}
                value={manualForm.titleEn}
                onChange={(e) => setManualForm((f) => ({ ...f, titleEn: e.target.value }))}
                placeholder="Issue title (EN)"
                className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <input
                type="text"
                maxLength={FIELD_LIMITS.finding}
                value={manualForm.findingBm}
                onChange={(e) => setManualForm((f) => ({ ...f, findingBm: e.target.value }))}
                placeholder={lang === 'bm' ? 'Huraian masalah (BM/EN)' : 'Finding details'}
                className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                maxLength={FIELD_LIMITS.fixSteps}
                value={manualForm.fixStepsBm}
                onChange={(e) => setManualForm((f) => ({ ...f, fixStepsBm: e.target.value }))}
                placeholder={lang === 'bm' ? 'Langkah pembetulan' : 'Fix steps'}
                className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.evidence}
                  value={manualForm.evidence}
                  onChange={(e) => setManualForm((f) => ({ ...f, evidence: e.target.value }))}
                  placeholder={lang === 'bm' ? 'Bukti / skrin' : 'Evidence / screen'}
                  className="h-9 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={submittingManual || (!manualForm.titleBm.trim() && !manualForm.titleEn.trim())}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#2563EB] px-3.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                >
                  {submittingManual && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {lang === 'bm' ? 'Simpan' : 'Save'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Search + Severity + Status + Sort Bar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pick(UI_COPY.qc.searchPlaceholder, lang)}
              className="h-8 w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | QcSeverityId)}
            aria-label="Filter severity"
            className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="all">{lang === 'bm' ? 'Semua Severiti' : 'All Severities'}</option>
            <option value="critical">
              {pick(UI_COPY.qc.severityLabels.critical, lang)} (10)
            </option>
            <option value="visual_issue">
              {pick(UI_COPY.qc.severityLabels.visual_issue, lang)} (7)
            </option>
            <option value="medium">
              {pick(UI_COPY.qc.severityLabels.medium, lang)} (4)
            </option>
            <option value="suggestion">
              {pick(UI_COPY.qc.severityLabels.suggestion, lang)} (1)
            </option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'severity' | 'status')}
            aria-label="Sort issues"
            className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="severity">{pick(UI_COPY.qc.sortSeverity, lang)}</option>
            <option value="status">{pick(UI_COPY.qc.sortStatus, lang)}</option>
          </select>

          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
            {(['all', 'open', 'in_progress', 'fixed'] as const).map((st) => {
              const active = statusFilter === st;
              const label =
                st === 'all'
                  ? pick(UI_COPY.qc.filterAll, lang)
                  : st === 'open'
                    ? pick(UI_COPY.qc.statusOpen, lang)
                    : st === 'in_progress'
                      ? pick(UI_COPY.qc.statusInProgress, lang)
                      : pick(UI_COPY.qc.statusFixed, lang);
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Layer filter tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200/90 px-5 py-2 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setLayerFilter('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              layerFilter === 'all'
                ? 'bg-indigo-50 text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {pick(UI_COPY.qc.filterAll, lang)} ({qcItems.length})
          </button>
          {QC_LAYERS.map((layer) => {
            const count = qcItems.filter((i) => i.layer === layer.id).length;
            const active = layerFilter === layer.id;
            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => setLayerFilter(layer.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-indigo-50 text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {lang === 'bm' ? layer.labelBm : layer.labelEn} ({count})
              </button>
            );
          })}
          {layerFilter !== 'all' && String(project.targetUrl ?? '').trim() && (
            <button
              type="button"
              disabled={auditing}
              onClick={() => onRunAudit(layerFilter)}
              className="ml-auto inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3 w-3 ${auditing ? 'animate-spin' : ''}`} />
              {lang === 'bm' ? 'Ulang Lapisan' : 'Re-run Layer'}
            </button>
          )}
        </div>

        {/* Issue Rows */}
        {auditing && qcItems.length === 0 ? (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="flex items-center gap-4 px-5 py-4">
                <div className="h-4 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 flex-1 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-8 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="px-5 py-10 text-center">
            {hasCompletedAudit && blockersRemaining === 0 && summary.totalCount - summary.fixedCount === 0 ? (
              <div className="mx-auto max-w-lg rounded-2xl border border-emerald-300 bg-emerald-50/90 p-5 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600 dark:text-emerald-400" />
                <p className="mt-2 text-base font-bold">
                  {lang === 'bm'
                    ? '✅ LULUS PENUH 100% — 0 MASALAH TERBUKA!'
                    : '✅ 100% PASSED — 0 OPEN ISSUES!'}
                </p>
                <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
                  {lang === 'bm'
                    ? 'Semua 6 Ejen Audit QC sudah selesai dan aplikasi anda bersih. Tekan butang "Sahkan & Buka Studio 4 Imej" di bawah atau terus ke tab 2. Google Play Store.'
                    : 'All 6 QC Agents passed cleanly. Click "Approve & Unlock 4-Image Studio" below or continue to tab 2. Google Play Store.'}
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {qcItems.length === 0
                  ? lang === 'bm'
                    ? 'Masukkan URL app di atas dan tekan "Jalankan Audit 6 Ejen" atau tambah isu manual.'
                    : 'Enter your app URL above and click "Run 6-Agent Audit" or log a manual QA issue.'
                  : lang === 'bm'
                    ? 'Tiada item sepadan dengan penapis ini.'
                    : 'No items match this filter.'}
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-nowrap gap-3 overflow-x-auto p-4 snap-x">
            {filteredItems.map((item) => {
              const isOpen = expandedId === item.id;
              const sevLabel = pick(UI_COPY.qc.severityLabels[item.severity], lang);
              const sevScore = SEVERITY_WEIGHTS[item.severity] ?? 4;
              const layerMeta = QC_LAYERS.find((l) => l.id === item.layer);
              const draftNote = noteDrafts[item.id] ?? item.fixNote;

              return (
                <div
                  key={item.id}
                  className="w-[300px] sm:w-[350px] shrink-0 snap-start rounded-xl border border-slate-200 bg-white transition-colors hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : item.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className={`font-mono font-semibold tabular-nums ${severityStyle(item.severity)}`}>
                          {sevScore}/10
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className={`font-semibold ${severityStyle(item.severity)}`}>
                          {sevLabel}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {layerMeta ? (lang === 'bm' ? layerMeta.labelBm : layerMeta.labelEn) : item.layer}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {item.status === 'fixed'
                            ? pick(UI_COPY.qc.statusFixed, lang)
                            : item.status === 'in_progress'
                              ? pick(UI_COPY.qc.statusInProgress, lang)
                              : pick(UI_COPY.qc.statusOpen, lang)}
                        </span>
                        {formatIssueTimestamp(item.createdAt, lang) !== '—' && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                              <Clock className="h-3 w-3" />
                              {formatIssueTimestamp(item.createdAt, lang)}
                            </span>
                          </>
                        )}
                      </div>
                      <p
                        className={`mt-1 text-sm font-medium ${
                          item.status === 'fixed'
                            ? 'text-slate-500 line-through dark:text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {lang === 'bm' ? item.titleBm : item.titleEn}
                      </p>
                      {showBothLangs && item.titleBm !== item.titleEn && (
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {lang === 'bm' ? item.titleEn : item.titleBm}
                        </p>
                      )}
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={item.severity}
                        onChange={(e) =>
                          onUpdateQcItem(item.id, { severity: e.target.value as QcSeverityId })
                        }
                        aria-label="Update severity score"
                        className="h-8 rounded-md border border-slate-200 bg-white px-2 font-mono text-xs text-slate-700 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                      >
                        <option value="critical">10 · {lang === 'bm' ? 'Kritikal' : 'Critical'}</option>
                        <option value="visual_issue">7 · {lang === 'bm' ? 'Visual' : 'Visual'}</option>
                        <option value="medium">4 · {lang === 'bm' ? 'Sederhana' : 'Medium'}</option>
                        <option value="suggestion">1 · {lang === 'bm' ? 'Cadangan' : 'Hint'}</option>
                      </select>

                      <select
                        value={item.status}
                        onChange={(e) =>
                          onUpdateQcItem(item.id, { status: e.target.value as QcStatusId })
                        }
                        aria-label="Update item status"
                        className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                      >
                        <option value="open">{pick(UI_COPY.qc.statusOpen, lang)}</option>
                        <option value="in_progress">{pick(UI_COPY.qc.statusInProgress, lang)}</option>
                        <option value="fixed">{pick(UI_COPY.qc.statusFixed, lang)}</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : item.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                        aria-label="Toggle details"
                      >
                        {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden border-t border-slate-100 bg-slate-50/60 dark:border-slate-800/70 dark:bg-slate-950/50"
                      >
                        <div className="grid gap-4 px-5 py-4 md:grid-cols-2">
                          <div>
                            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                              {pick(UI_COPY.qc.finding, lang)}
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                              {lang === 'bm' ? item.findingBm : item.findingEn}
                            </p>
                            {showBothLangs && item.findingBm !== item.findingEn && (
                              <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                {lang === 'bm' ? item.findingEn : item.findingBm}
                              </p>
                            )}
                            <p className="mt-3 text-xs font-semibold text-slate-600 dark:text-slate-400">
                              {pick(UI_COPY.qc.evidence, lang)}
                            </p>
                            <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                              {item.evidence}
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                              <span>
                                {pick(UI_COPY.qc.loggedAt, lang)}:{' '}
                                {formatIssueTimestamp(item.createdAt, lang)}
                              </span>
                              <span>
                                {pick(UI_COPY.qc.updatedAtLabel, lang)}:{' '}
                                {formatIssueTimestamp(item.updatedAt ?? item.createdAt, lang)}
                              </span>
                            </div>
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                                {pick(UI_COPY.qc.fixSteps, lang)}
                              </p>
                              <button
                                type="button"
                                disabled={analyzingCodeFix}
                                onClick={() => {
                                  codeFixSectionRef.current?.scrollIntoView({
                                    behavior: 'smooth',
                                    block: 'start',
                                  });
                                  handleRunCodeFixAnalysis([item]);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-[11px] font-medium text-[#4F46E5] transition-colors hover:bg-indigo-100/80 disabled:opacity-50 dark:border-indigo-800/80 dark:bg-indigo-950/50 dark:text-indigo-300"
                              >
                                <Sparkles className="h-3 w-3" />
                                {lang === 'bm' ? 'Cadang Kod AI' : 'AI Code Fix'}
                              </button>
                            </div>
                            <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                              {lang === 'bm' ? item.fixStepsBm : item.fixStepsEn}
                            </p>
                            {showBothLangs && item.fixStepsBm !== item.fixStepsEn && (
                              <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                {lang === 'bm' ? item.fixStepsEn : item.fixStepsBm}
                              </p>
                            )}
                            <div className="mt-3">
                              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                                {pick(UI_COPY.qc.fixNote, lang)}
                              </label>
                              <div className="mt-1 flex gap-2">
                                <input
                                  type="text"
                                  maxLength={800}
                                  value={draftNote}
                                  onChange={(e) =>
                                    setNoteDrafts((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                  className="h-9 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-[#4F46E5] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                />
                                <button
                                  type="button"
                                  onClick={() => onUpdateQcItem(item.id, { fixNote: draftNote })}
                                  className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                  {pick(UI_COPY.qc.saveNote, lang)}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteQcItem(item.id)}
                                  aria-label={pick(UI_COPY.qc.deleteIssue, lang)}
                                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 hover:border-red-200 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:hover:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}

        {/* Strict Gate 1 Approval Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-start gap-2.5 text-sm">
            {project.gateQcApproved && blockersRemaining === 0 ? (
              <>
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-400">
                  {pick(UI_COPY.qc.unlockedMsg, lang)}
                </span>
              </>
            ) : canUnlockGate ? (
              <>
                <Unlock className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                <span className="text-slate-700 dark:text-slate-300">
                  {lang === 'bm'
                    ? 'Semua ralat kritikal & isu visual sudah selesai. Sahkan untuk membuka Studio 4 Imej.'
                    : 'All critical & visual polish issues are fixed. Confirm to unlock the 4-Image Studio.'}
                </span>
              </>
            ) : (
              <>
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span className="text-slate-600 dark:text-slate-400">
                  {pick(UI_COPY.qc.lockedGateMsg, lang)}{' '}
                  {qcItems.length > 0 && (
                    <strong className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      ({blockersRemaining})
                    </strong>
                  )}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            disabled={!canUnlockGate}
            onClick={onApproveGate}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
          >
            {canUnlockGate ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            {pick(UI_COPY.qc.approveGateBtn, lang)}
          </button>
        </div>
      </section>
    </div>
  );
}
