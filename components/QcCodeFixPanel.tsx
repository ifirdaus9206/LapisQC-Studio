'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  ExternalLink,
  FileCode2,
  GitCommit,
  Loader2,
  RefreshCw,
  Rocket,
  Search,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  QC_LAYERS,
  QcCodeFixFrameworkHint,
  QcCodeFixReport,
  QcCodeFixSuggestion,
  QcItemRecord,
  QcSeverityId,
  UiLang,
} from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';

interface QcCodeFixPanelProps {
  qcItems: QcItemRecord[];
  report: QcCodeFixReport | null;
  analyzing: boolean;
  auditing?: boolean;
  error: string | null;
  frameworkHint: QcCodeFixFrameworkHint;
  targetDomainOrUrl?: string;
  lang: UiLang;
  onChangeFrameworkHint: (hint: QcCodeFixFrameworkHint) => void;
  onRunAnalysis: (targetIssues?: QcItemRecord[]) => Promise<void>;
  onApplyFixNote: (issueId: string, note: string, markFixed?: boolean) => Promise<void>;
  onRerunAudit?: () => Promise<void>;
}

interface GithubPreviewPatch {
  filePath: string;
  fileSha: string;
  summaryBm: string;
  commitMessage: string;
  findExact: string;
  replaceWith: string;
}

function guessGithubRepo(domainOrUrl: string): string {
  const s = domainOrUrl.toLowerCase();
  if (s.includes('morningglow')) return 'ifirdaus9206/morning-glow-ai';
  if (s.includes('studio.fzhab')) return 'ifirdaus9206/LapisQC-Studio';
  if (s.includes('admin.fzhab')) return 'ifirdaus9206/perojek-AI-agent-';
  if (s.includes('fzhab.online')) return 'ifirdaus9206/FZHub';
  return 'ifirdaus9206/morning-glow-ai';
}

const MOTION_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function QcCodeFixPanel({
  qcItems,
  report,
  analyzing,
  auditing = false,
  error,
  frameworkHint,
  targetDomainOrUrl = '',
  lang,
  onChangeFrameworkHint,
  onRunAnalysis,
  onApplyFixNote,
  onRerunAudit,
}: QcCodeFixPanelProps) {
  const [scope, setScope] = useState<'open' | 'all'>('open');
  const [expandedIssueId, setExpandedIssueId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  // Unified GitHub Auto-Fix states per suggestion card
  const defaultRepo = useMemo(() => guessGithubRepo(targetDomainOrUrl), [targetDomainOrUrl]);
  const [repo, setRepo] = useState<string>(defaultRepo);
  const [branch, setBranch] = useState<string>('main');
  const [fileOverrides, setFileOverrides] = useState<Record<string, string>>({});
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, GithubPreviewPatch>>({});
  const [committingId, setCommittingId] = useState<string | null>(null);
  const [commitResults, setCommitResults] = useState<
    Record<string, { commitSha: string; commitUrl: string }>
  >({});
  const [lastCommitBanner, setLastCommitBanner] = useState<{
    title: string;
    filePath: string;
    commitSha: string;
    commitUrl: string;
  } | null>(null);
  const [githubErrors, setGithubErrors] = useState<Record<string, string>>({});
  const [rerunningAudit, setRerunningAudit] = useState(false);

  const openItems = qcItems.filter((item) => item.status !== 'fixed');
  const targetList = scope === 'open' ? openItems : qcItems;
  const effectiveTarget = targetList.length > 0 ? targetList : qcItems;

  const activeExpandedId =
    expandedIssueId ?? report?.suggestions[0]?.issueId ?? null;

  function severityColor(sev: QcSeverityId) {
    if (sev === 'critical') return 'text-red-600 dark:text-red-400';
    if (sev === 'visual_issue') return 'text-amber-600 dark:text-amber-400';
    if (sev === 'medium') return 'text-blue-600 dark:text-blue-400';
    return 'text-slate-500 dark:text-slate-400';
  }

  function effortLabel(effort: QcCodeFixSuggestion['estimatedEffort']) {
    if (effort === 'quick_5m') return lang === 'bm' ? '~5 min' : '~5 min';
    if (effort === 'deep_1h') return lang === 'bm' ? '~1 jam' : '~1 hr';
    return lang === 'bm' ? '~20 min' : '~20 min';
  }

  async function handleCopyCode(id: string, code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  }

  async function handleApply(s: QcCodeFixSuggestion, markFixed: boolean) {
    setApplyingId(`${s.issueId}-${markFixed ? 'fix' : 'note'}`);
    try {
      const strategy = lang === 'bm' ? s.patchStrategyBm : s.patchStrategyEn;
      const note = `[AI Patch · ${s.targetFileHint}] ${strategy}`.slice(0, 780);
      await onApplyFixNote(s.issueId, note, markFixed);
    } finally {
      setApplyingId(null);
    }
  }

  async function handleStage1GithubPreview(s: QcCodeFixSuggestion) {
    const filePath = (fileOverrides[s.issueId] ?? s.targetFileHint ?? 'next.config.ts').trim();
    setPreviewLoadingId(s.issueId);
    setGithubErrors((prev) => {
      const next = { ...prev };
      delete next[s.issueId];
      return next;
    });
    try {
      const res = await fetch('/api/audit/auto-fix-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'preview',
          repo: (repo || defaultRepo).trim(),
          branch: (branch || 'main').trim(),
          filePath,
          issueTitle: s.issueTitle,
          fixInstructions: `${s.patchStrategyBm}\n\nKod pembetulan cadangan:\n${s.afterSnippet}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyemak fail GitHub.');
      if (typeof data.filePath === 'string' && data.filePath) {
        setFileOverrides((prev) => ({ ...prev, [s.issueId]: data.filePath }));
      }
      setPreviews((prev) => ({ ...prev, [s.issueId]: data as GithubPreviewPatch }));
    } catch (err) {
      setGithubErrors((prev) => ({
        ...prev,
        [s.issueId]: err instanceof Error ? err.message : 'Gagal menjana pratonton GitHub.',
      }));
    } finally {
      setPreviewLoadingId(null);
    }
  }

  async function handleStage2GithubCommit(s: QcCodeFixSuggestion) {
    const patch = previews[s.issueId];
    if (!patch) return;
    setCommittingId(s.issueId);
    setGithubErrors((prev) => {
      const next = { ...prev };
      delete next[s.issueId];
      return next;
    });
    try {
      const res = await fetch('/api/audit/auto-fix-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'commit',
          repo: (repo || defaultRepo).trim(),
          branch: (branch || 'main').trim(),
          filePath: patch.filePath,
          fileSha: patch.fileSha,
          findExact: patch.findExact,
          replaceWith: patch.replaceWith,
          commitMessage: patch.commitMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menolak komit ke GitHub.');
      setCommitResults((prev) => ({
        ...prev,
        [s.issueId]: { commitSha: data.commitSha, commitUrl: data.commitUrl },
      }));
      setLastCommitBanner({
        title: s.issueTitle,
        filePath: patch.filePath,
        commitSha: data.commitSha,
        commitUrl: data.commitUrl,
      });
      setPreviews((prev) => {
        const next = { ...prev };
        delete next[s.issueId];
        return next;
      });
      // Auto-mark QC issue as fixed immediately so open count drops right away
      const note = `[Auto-Baiki GitHub ${data.commitSha} · ${patch.filePath}] ${patch.summaryBm}`.slice(
        0,
        780
      );
      await onApplyFixNote(s.issueId, note, true);
    } catch (err) {
      setGithubErrors((prev) => ({
        ...prev,
        [s.issueId]: err instanceof Error ? err.message : 'Gagal menghantar kod ke GitHub.',
      }));
    } finally {
      setCommittingId(null);
    }
  }

  async function handleRerunAuditInPlace() {
    if (!onRerunAudit || rerunningAudit || auditing) return;
    setRerunningAudit(true);
    try {
      await onRerunAudit();
    } finally {
      setRerunningAudit(false);
    }
  }

  return (
    <section className="bento-card bento-hero-tint p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {pick(UI_COPY.qc.codeFixTitle, lang)}
            </h3>
          </div>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {pick(UI_COPY.qc.codeFixSubtitle, lang)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={frameworkHint}
            onChange={(e) => onChangeFrameworkHint(e.target.value as QcCodeFixFrameworkHint)}
            aria-label={lang === 'bm' ? 'Timbunan teknologi sasaran' : 'Target code stack'}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none transition-colors focus:border-[#4F46E5] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="auto">
              {lang === 'bm' ? 'Auto-kesan Stack' : 'Auto-detect Stack'}
            </option>
            <option value="nextjs_react">Next.js / React + Tailwind</option>
            <option value="flutter_dart">Flutter / Dart</option>
            <option value="android_kotlin">Android Kotlin / Compose</option>
            <option value="html_css_js">HTML / CSS / JavaScript</option>
          </select>

          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as 'open' | 'all')}
            aria-label={lang === 'bm' ? 'Skop isu dianalisis' : 'Issue analysis scope'}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none transition-colors focus:border-[#4F46E5] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="open">
              {lang === 'bm'
                ? `Isu Terbuka (${openItems.length})`
                : `Open Issues (${openItems.length})`}
            </option>
            <option value="all">
              {lang === 'bm'
                ? `Semua Isu (${qcItems.length})`
                : `All Issues (${qcItems.length})`}
            </option>
          </select>

          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            disabled={analyzing || qcItems.length === 0}
            onClick={() => onRunAnalysis(effectiveTarget.slice(0, 10))}
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#4F46E5] px-4 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {pick(UI_COPY.qc.runningCodeFix, lang)}
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                {pick(UI_COPY.qc.runCodeFixBtn, lang)}
              </>
            )}
          </motion.button>

          {onRerunAudit && (
            <button
              type="button"
              disabled={rerunningAudit || auditing}
              onClick={handleRerunAuditInPlace}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-50 disabled:opacity-50 whitespace-nowrap dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${rerunningAudit || auditing ? 'animate-spin' : ''}`} />
              {rerunningAudit || auditing
                ? lang === 'bm'
                  ? 'Sedang Audit...'
                  : 'Auditing...'
                : lang === 'bm'
                  ? 'Jalankan Audit Semula'
                  : 'Re-run Audit'}
            </button>
          )}
        </div>
      </div>

      {/* Bar Repositori GitHub Bersepadu (1 Tempat Terus Hantar) */}
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200/70 bg-white/75 px-3 py-2 text-xs dark:border-indigo-900/50 dark:bg-slate-900/60">
        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
          ⚡ {lang === 'bm' ? 'Auto-Hantar GitHub:' : 'GitHub Auto-Push:'}
        </span>
        <input
          type="text"
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          placeholder="ifirdaus9206/morning-glow-ai"
          aria-label="Repositori GitHub"
          className="h-7 min-w-[200px] flex-1 rounded-md border border-slate-200 bg-white px-2 font-mono text-[11px] text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <input
          type="text"
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
          placeholder="main"
          aria-label="Cawangan GitHub"
          className="h-7 w-20 rounded-md border border-slate-200 bg-white px-2 font-mono text-[11px] text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {lang === 'bm'
            ? 'Tekan Peringkat 1 pada mana-mana kad di bawah — fail & kod auto-masuk.'
            : 'Click Stage 1 on any card below — file & patch auto-fill.'}
        </span>
      </div>

      {qcItems.length === 0 && !analyzing && (
        <p className="mt-3 border-t border-slate-200/80 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {lang === 'bm'
            ? 'Jalankan Audit 6 Ejen atau log isu manual terlebih dahulu supaya AI dapat menyiasat punca kod dan menjana tampalan automatik.'
            : 'Run the 6-Agent Audit or log a manual QC issue first so AI can diagnose root causes and generate automatic code fixes.'}
        </p>
      )}

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {analyzing && (
        <div className="mt-4 space-y-2.5 border-t border-slate-200/80 pt-4 dark:border-slate-800">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60"
            >
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-200/80 dark:bg-slate-800/80" />
              </div>
              <div className="h-6 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      )}

      <AnimatePresence mode="wait">
        {report && !analyzing && (
          <motion.div
            key={`${report.analyzedCount}-${report.suggestions[0]?.issueId ?? 'empty'}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
            className="mt-4 space-y-4 border-t border-slate-200/80 pt-4 dark:border-slate-800"
          >
            {/* Executive Root-Cause Diagnosis */}
            <div className="rounded-xl border border-indigo-200/70 bg-white/85 p-4 dark:border-indigo-900/60 dark:bg-slate-900/75">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#4F46E5] dark:text-indigo-400">
                  {lang === 'bm' ? 'Diagnosis Seni Bina & Keutamaan Pembetulan' : 'Architecture Diagnosis & Remediation Priority'}
                </span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  {report.detectedStackHint} · {report.suggestions.length}{' '}
                  {lang === 'bm' ? 'tampalan kod' : 'code patches'}
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {lang === 'bm' ? report.executiveDiagnosisBm : report.executiveDiagnosisEn}
              </p>
            </div>

            {lastCommitBanner && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    {lang === 'bm'
                      ? `Selesai dibaiki & hilang dari senarai isu terbuka: "${lastCommitBanner.title}" (${lastCommitBanner.filePath})`
                      : `Fixed & removed from open list: "${lastCommitBanner.title}" (${lastCommitBanner.filePath})`}
                  </span>
                  <a
                    href={lastCommitBanner.commitUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono font-semibold underline hover:text-emerald-950"
                  >
                    {lastCommitBanner.commitSha} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                {onRerunAudit && (
                  <button
                    type="button"
                    disabled={rerunningAudit || auditing}
                    onClick={handleRerunAuditInPlace}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md bg-emerald-700 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${rerunningAudit || auditing ? 'animate-spin' : ''}`}
                    />
                    {rerunningAudit || auditing
                      ? lang === 'bm'
                        ? 'Sedang Audit Semula...'
                        : 'Re-auditing...'
                      : lang === 'bm'
                        ? 'Jalankan Audit Semula'
                        : 'Re-run Audit'}
                  </button>
                )}
              </div>
            )}

            {/* Individual Auto-Fix Patch Cards (automatically hide fixed issues when scope === 'open') */}
            <div className="space-y-3">
              {report.suggestions
                .filter((s) => {
                  if (scope === 'all') return true;
                  const linked = qcItems.find((item) => item.id === s.issueId);
                  return linked ? linked.status !== 'fixed' : true;
                })
                .map((s, idx) => {
                const isOpen = activeExpandedId === s.issueId;
                const linkedItem = qcItems.find((item) => item.id === s.issueId);
                const layerMeta = QC_LAYERS.find((l) => l.id === s.layer);
                const sevLabel = pick(UI_COPY.qc.severityLabels[s.severity], lang);
                const steps = lang === 'bm' ? s.verificationStepsBm : s.verificationStepsEn;

                return (
                  <motion.div
                    key={s.issueId}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, delay: Math.min(idx * 0.03, 0.18), ease: MOTION_EASE }}
                    className="overflow-hidden rounded-xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900/90"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedIssueId(isOpen ? null : s.issueId)}
                      className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                          <span className="font-mono font-semibold text-[#4F46E5] dark:text-indigo-400">
                            #{idx + 1}
                          </span>
                          <span className={`font-semibold ${severityColor(s.severity)}`}>
                            {sevLabel}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {layerMeta
                              ? lang === 'bm'
                                ? layerMeta.labelBm
                                : layerMeta.labelEn
                              : s.layer}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="inline-flex items-center gap-1 font-mono text-slate-600 dark:text-slate-300">
                            <FileCode2 className="h-3 w-3 text-[#4F46E5] dark:text-indigo-400" />
                            {s.targetFileHint}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="font-mono text-slate-400">{effortLabel(s.estimatedEffort)}</span>
                          {linkedItem?.status === 'fixed' && (
                            <>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="h-3 w-3" />
                                {pick(UI_COPY.qc.statusFixed, lang)}
                              </span>
                            </>
                          )}
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {s.issueTitle}
                        </p>
                      </div>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400">
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.18, ease: MOTION_EASE }}
                          className="overflow-hidden border-t border-slate-100 dark:border-slate-800"
                        >
                          <div className="space-y-4 bg-slate-50/50 p-4 dark:bg-slate-950/40">
                            {/* Root Cause + Patch Strategy */}
                            <div className="grid gap-3 md:grid-cols-2">
                              <div>
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  {lang === 'bm' ? 'Punca Sebenar (Root Cause)' : 'Root Cause Diagnosis'}
                                </p>
                                <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                  {lang === 'bm' ? s.rootCauseBm : s.rootCauseEn}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  {lang === 'bm' ? 'Strategi Pembetulan Kod' : 'Automated Patch Strategy'}
                                </p>
                                <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                  {lang === 'bm' ? s.patchStrategyBm : s.patchStrategyEn}
                                </p>
                              </div>
                            </div>

                            {/* Before → After Code Diff Grid */}
                            <div className="grid gap-3 lg:grid-cols-2">
                              <div className="overflow-hidden rounded-xl border border-red-200/80 bg-[#0F172A] dark:border-red-900/50">
                                <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-[11px]">
                                  <span className="font-mono font-medium text-red-400">
                                    {lang === 'bm' ? 'Sebelum (Corak Bermasalah)' : 'Before (Defective Pattern)'}
                                  </span>
                                  <span className="font-mono text-slate-400">{s.codeLanguage}</span>
                                </div>
                                <pre className="max-h-64 overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                                  <code>{s.beforeSnippet}</code>
                                </pre>
                              </div>

                              <div className="overflow-hidden rounded-xl border border-emerald-300/80 bg-[#0F172A] dark:border-emerald-800/70">
                                <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-[11px]">
                                  <span className="font-mono font-medium text-emerald-400">
                                    {lang === 'bm' ? 'Selepas (Kod Pembetulan AI)' : 'After (AI Recommended Fix)'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyCode(s.issueId, s.afterSnippet)}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/90 px-2 py-0.5 font-sans text-[11px] font-medium text-slate-200 transition-colors hover:border-indigo-500 hover:text-white"
                                  >
                                    {copiedId === s.issueId ? (
                                      <>
                                        <Check className="h-3 w-3 text-emerald-400" />
                                        {lang === 'bm' ? 'Disalin' : 'Copied'}
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3 w-3" />
                                        {lang === 'bm' ? 'Salin Kod' : 'Copy Fix'}
                                      </>
                                    )}
                                  </button>
                                </div>
                                <pre className="max-h-64 overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-emerald-100">
                                  <code>{s.afterSnippet}</code>
                                </pre>
                              </div>
                            </div>

                            {/* Verification Steps + Sync Actions */}
                            <div className="flex flex-wrap items-end justify-between gap-4 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                              {steps.length > 0 && (
                                <div className="min-w-[220px] flex-1">
                                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    {lang === 'bm' ? 'Semakan Pengesahan Selepas Tampal' : 'Post-Patch Verification'}
                                  </p>
                                  <ul className="mt-1 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                                    {steps.map((st, sIdx) => (
                                      <li key={sIdx} className="flex items-start gap-1.5">
                                        <span className="mt-0.5 font-mono text-[10px] text-[#4F46E5] dark:text-indigo-400">
                                          {sIdx + 1}.
                                        </span>
                                        <span>{st}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {/* Unified 1-Place GitHub Auto-Fix Bar (Auto-fills targetFileHint + afterSnippet) */}
                              <div className="w-full space-y-2.5 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                                    ⚡ {lang === 'bm' ? 'Auto-Baiki Terus Ke GitHub:' : 'Direct GitHub Auto-Fix:'}
                                  </span>
                                  <input
                                    type="text"
                                    value={fileOverrides[s.issueId] ?? s.targetFileHint}
                                    onChange={(e) =>
                                      setFileOverrides((prev) => ({
                                        ...prev,
                                        [s.issueId]: e.target.value,
                                      }))
                                    }
                                    aria-label="Fail sasaran GitHub"
                                    className="h-8 min-w-[180px] flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 font-mono text-[11px] text-slate-800 outline-none focus:border-indigo-500 dark:border-indigo-800 dark:bg-slate-950 dark:text-slate-100"
                                  />
                                  <button
                                    type="button"
                                    disabled={previewLoadingId === s.issueId || committingId === s.issueId}
                                    onClick={() => handleStage1GithubPreview(s)}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    {previewLoadingId === s.issueId ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Search className="h-3.5 w-3.5" />
                                    )}
                                    {previewLoadingId === s.issueId
                                      ? lang === 'bm'
                                        ? 'Menyemak GitHub...'
                                        : 'Checking GitHub...'
                                      : lang === 'bm'
                                        ? 'Peringkat 1: Semak & Sedia Pembetulan'
                                        : 'Stage 1: Preview GitHub Fix'}
                                  </button>
                                </div>

                                {githubErrors[s.issueId] && (
                                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                    <span>{githubErrors[s.issueId]}</span>
                                  </div>
                                )}

                                {previews[s.issueId] && (
                                  <div className="space-y-2.5 rounded-lg border border-emerald-200 bg-white p-3 dark:border-emerald-900/50 dark:bg-slate-900">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                        ✅ {lang === 'bm' ? 'Peringkat 2: Semak Perubahan Sebenar GitHub' : 'Stage 2: Review Live GitHub Patch'} —{' '}
                                        <span className="font-mono">{previews[s.issueId].filePath}</span>
                                      </p>
                                      <button
                                        type="button"
                                        disabled={committingId === s.issueId}
                                        onClick={() => handleStage2GithubCommit(s)}
                                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                                      >
                                        {committingId === s.issueId ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <Rocket className="h-3.5 w-3.5" />
                                        )}
                                        {committingId === s.issueId
                                          ? lang === 'bm'
                                            ? 'Menghantar...'
                                            : 'Pushing...'
                                          : lang === 'bm'
                                            ? 'Peringkat 3: Hantar Terus Ke GitHub'
                                            : 'Stage 3: Push Directly to GitHub'}
                                      </button>
                                    </div>
                                    <p className="text-xs text-slate-600 dark:text-slate-300">
                                      {previews[s.issueId].summaryBm}
                                    </p>
                                    <div className="grid gap-2 lg:grid-cols-2">
                                      <pre className="max-h-40 overflow-x-auto rounded-lg border border-red-200/70 bg-[#0F172A] p-2.5 font-mono text-[10px] leading-relaxed text-red-200">
                                        <code>{previews[s.issueId].findExact}</code>
                                      </pre>
                                      <pre className="max-h-40 overflow-x-auto rounded-lg border border-emerald-300/70 bg-[#0F172A] p-2.5 font-mono text-[10px] leading-relaxed text-emerald-200">
                                        <code>{previews[s.issueId].replaceWith}</code>
                                      </pre>
                                    </div>
                                  </div>
                                )}

                                {commitResults[s.issueId] && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                                    <div className="flex items-center gap-2">
                                      <GitCommit className="h-4 w-4 text-emerald-600" />
                                      <span>
                                        {lang === 'bm'
                                          ? 'Berjaya dihantar ke GitHub & ditanda Selesai!'
                                          : 'Pushed to GitHub & marked Fixed!'}{' '}
                                        <strong className="font-mono">{commitResults[s.issueId].commitSha}</strong>
                                      </span>
                                      <a
                                        href={commitResults[s.issueId].commitUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 underline hover:text-emerald-950"
                                      >
                                        GitHub <ExternalLink className="h-3 w-3" />
                                      </a>
                                    </div>
                                    {onRerunAudit && (
                                      <button
                                        type="button"
                                        disabled={rerunningAudit || auditing}
                                        onClick={handleRerunAuditInPlace}
                                        className="inline-flex h-7 items-center gap-1.5 rounded-md bg-emerald-700 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                                      >
                                        <RefreshCw
                                          className={`h-3 w-3 ${rerunningAudit || auditing ? 'animate-spin' : ''}`}
                                        />
                                        {rerunningAudit || auditing
                                          ? lang === 'bm'
                                            ? 'Sedang Audit Semula...'
                                            : 'Re-auditing...'
                                          : lang === 'bm'
                                            ? 'Jalankan Audit Semula'
                                            : 'Re-run Audit'}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>

                              {linkedItem && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={applyingId !== null}
                                    onClick={() => handleApply(s, false)}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-[#4F46E5] disabled:opacity-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                  >
                                    {applyingId === `${s.issueId}-note` ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Wrench className="h-3.5 w-3.5" />
                                    )}
                                    {lang === 'bm' ? 'Simpan Nota ke Isu QC' : 'Save Note to QC Issue'}
                                  </button>

                                  {linkedItem.status !== 'fixed' && (
                                    <button
                                      type="button"
                                      disabled={applyingId !== null}
                                      onClick={() => handleApply(s, true)}
                                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                                    >
                                      {applyingId === `${s.issueId}-fix` ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                      )}
                                      {lang === 'bm' ? 'Tanda Selesai' : 'Mark Fixed'}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
