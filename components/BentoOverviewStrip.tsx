'use client';

import React, { useMemo, useState } from 'react';
import { LayoutGroup, motion } from 'motion/react';
import {
  ArrowUpRight,
  Check,
  Clapperboard,
  FileDown,
  MessageSquareHeart,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  computeFeedbackSentimentMetrics,
  computePlayStoreContinuity,
  computeQcSummary,
  computeSeverityMetrics,
  getSocialPlatformLabel,
  PlayTestDayRecord,
  ProjectRecord,
  QcItemRecord,
  StoryPanelRecord,
  TesterFeedbackRecord,
  UiLang,
  WorkspaceTabId,
} from '@/lib/types';

interface BentoOverviewStripProps {
  project: ProjectRecord;
  qcItems: QcItemRecord[];
  playTestDays: PlayTestDayRecord[];
  testerFeedback: TesterFeedbackRecord[];
  storyPanels: StoryPanelRecord[];
  activeTab: WorkspaceTabId;
  lang: UiLang;
  onSelectTab: (tab: WorkspaceTabId) => void;
  onExportPlayStoreCsv?: () => void;
}

const BENTO_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const CARD_SPRING = { type: 'spring' as const, stiffness: 360, damping: 28, mass: 0.78 };
const INDICATOR_SPRING = { type: 'spring' as const, stiffness: 420, damping: 32, mass: 0.8 };

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.02,
    },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 16, scale: 0.98 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring' as const, stiffness: 380, damping: 28 },
  },
};

export function BentoOverviewStrip({
  project,
  qcItems,
  playTestDays,
  testerFeedback,
  storyPanels,
  activeTab,
  lang,
  onSelectTab,
  onExportPlayStoreCsv,
}: BentoOverviewStripProps) {
  const [csvDone, setCsvDone] = useState(false);

  const qcSummary = useMemo(() => computeQcSummary(qcItems), [qcItems]);
  const severity = useMemo(() => computeSeverityMetrics(qcItems), [qcItems]);
  const continuity = useMemo(
    () => computePlayStoreContinuity(playTestDays, project.playTestStartDate),
    [playTestDays, project.playTestStartDate]
  );
  const sentiment = useMemo(
    () => computeFeedbackSentimentMetrics(testerFeedback),
    [testerFeedback]
  );

  const blockers = qcSummary.criticalOpen + qcSummary.visualOpen;
  const ringRadius = 19;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const targetOffset =
    qcItems.length === 0
      ? ringCircumference * 0.75
      : ringCircumference * (1 - Math.max(0, Math.min(100, severity.healthScore)) / 100);

  const scoreTone =
    severity.healthScore >= 85
      ? '#16A34A'
      : severity.healthScore >= 55
        ? '#D97706'
        : '#DC2626';

  const platformName = getSocialPlatformLabel(project.socialPlatform || 'tiktok', lang);
  const targetSec = project.targetVideoDurationSeconds ?? 36;
  const videoTabTarget: WorkspaceTabId = project.gateImagesApproved ? 'video' : 'images';

  function handleQuickCsvExport(e: React.MouseEvent) {
    e.stopPropagation();
    if (!onExportPlayStoreCsv) return;
    onExportPlayStoreCsv();
    setCsvDone(true);
    setTimeout(() => setCsvDone(false), 2000);
  }

  return (
    <LayoutGroup id="bento-kpi-strip">
      <motion.section
        variants={containerVariants}
        initial="hidden"
        animate="show"
        aria-label={lang === 'bm' ? 'Ringkasan KPI Projek' : 'Project KPI Overview'}
        className="mb-6 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* Tile 1: Focal Bento Anchor — Layered QC Readiness */}
        <motion.button
          type="button"
          variants={cardVariants}
          onClick={() => onSelectTab('audit')}
          whileHover={{ y: -3, scale: 1.008, transition: CARD_SPRING }}
          whileTap={{ scale: 0.985, transition: { duration: 0.1 } }}
          className={`bento-card bento-hero-tint group relative flex flex-col justify-between overflow-hidden p-4 text-left hover:border-indigo-300 dark:hover:border-indigo-700 ${
            activeTab === 'audit'
              ? 'border-indigo-300 ring-1 ring-indigo-500/35 dark:border-indigo-600/70'
              : ''
          }`}
        >
          {activeTab === 'audit' && (
            <motion.span
              layoutId="bento-kpi-active-bar"
              transition={INDICATOR_SPRING}
              className="absolute inset-x-4 top-0 h-[2.5px] rounded-b-full bg-[#4F46E5] dark:bg-indigo-400"
            />
          )}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <ShieldCheck className="h-4 w-4 text-[#4F46E5] transition-transform duration-200 group-hover:scale-110 dark:text-indigo-400" />
              <span>{lang === 'bm' ? 'Kesediaan Audit QC' : 'QC Audit Readiness'}</span>
            </div>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#4F46E5]" />
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                  {severity.healthScore}
                </span>
                <span className="font-mono text-xs text-slate-400">/100</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                {blockers === 0 && qcItems.length > 0
                  ? lang === 'bm'
                    ? '0 penyekat · Lulus Gerbang 1'
                    : '0 blockers · Gate 1 clear'
                  : lang === 'bm'
                    ? `${blockers} penyekat · ${qcSummary.fixedCount}/${qcSummary.totalCount} selesai`
                    : `${blockers} blockers · ${qcSummary.fixedCount}/${qcSummary.totalCount} fixed`}
              </p>
            </div>

            <svg className="h-12 w-12 shrink-0 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
              <circle
                cx="24"
                cy="24"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                className="text-slate-200/90 dark:text-slate-800"
              />
              <motion.circle
                cx="24"
                cy="24"
                r={ringRadius}
                fill="none"
                stroke={qcItems.length === 0 ? '#6366F1' : scoreTone}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                initial={{ strokeDashoffset: ringCircumference }}
                animate={{ strokeDashoffset: targetOffset }}
                transition={{ duration: 0.5, ease: BENTO_EASE }}
              />
            </svg>
          </div>
        </motion.button>

        {/* Tile 2: Google Play 14-Day Closed Testing */}
        <motion.button
          type="button"
          variants={cardVariants}
          onClick={() => onSelectTab('playstore')}
          whileHover={{ y: -3, scale: 1.008, transition: CARD_SPRING }}
          whileTap={{ scale: 0.985, transition: { duration: 0.1 } }}
          className={`bento-card group relative flex flex-col justify-between overflow-hidden p-4 text-left hover:border-indigo-300 dark:hover:border-indigo-700 ${
            activeTab === 'playstore'
              ? 'border-indigo-300 ring-1 ring-indigo-500/35 dark:border-indigo-600/70'
              : ''
          }`}
        >
          {activeTab === 'playstore' && (
            <motion.span
              layoutId="bento-kpi-active-bar"
              transition={INDICATOR_SPRING}
              className="absolute inset-x-4 top-0 h-[2.5px] rounded-b-full bg-[#4F46E5] dark:bg-indigo-400"
            />
          )}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Smartphone className="h-4 w-4 text-[#2563EB] transition-transform duration-200 group-hover:scale-110 dark:text-blue-400" />
              <span>{lang === 'bm' ? 'Ujian Play Store 14 Hari' : 'Play Store 14-Day Track'}</span>
            </div>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#4F46E5]" />
          </div>

          <div className="mt-3">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                  {continuity.longestStreak}
                </span>
                <span className="font-mono text-xs text-slate-400">/14d</span>
              </div>
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  continuity.uniqueTesters.length >= 12
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {continuity.uniqueTesters.length}/12 {lang === 'bm' ? 'penguji' : 'testers'}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-14 gap-0.5" aria-hidden="true">
              {Array.from({ length: 14 }, (_, i) => {
                const d = playTestDays.find((rec) => rec.dayNumber === i + 1);
                const ok = d && d.completed && d.activeTesterCount >= 12;
                const warn = d && (d.bugReported || (d.completed && d.activeTesterCount < 12));
                return (
                  <span
                    key={i}
                    className={`h-1.5 rounded-[2px] transition-colors duration-200 ${
                      warn
                        ? 'bg-red-500'
                        : ok
                          ? 'bg-emerald-500'
                          : d && d.activeTesterCount >= 12
                            ? 'bg-indigo-400'
                            : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </motion.button>

        {/* Tile 3: Tester Feedback & AI Sentiment + Instant CSV Export */}
        <motion.div
          role="button"
          tabIndex={0}
          variants={cardVariants}
          onClick={() => onSelectTab('playstore')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectTab('playstore');
            }
          }}
          whileHover={{ y: -3, scale: 1.008, transition: CARD_SPRING }}
          whileTap={{ scale: 0.985, transition: { duration: 0.1 } }}
          className="bento-card group relative flex cursor-pointer flex-col justify-between overflow-hidden p-4 text-left hover:border-indigo-300 focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:outline-none dark:hover:border-indigo-700"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <MessageSquareHeart className="h-4 w-4 text-emerald-600 transition-transform duration-200 group-hover:scale-110 dark:text-emerald-400" />
              <span>{lang === 'bm' ? 'Sentimen Penguji' : 'Tester Sentiment'}</span>
            </div>

            {onExportPlayStoreCsv ? (
              <motion.button
                type="button"
                onClick={handleQuickCsvExport}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                title={
                  lang === 'bm'
                    ? 'Eksport segera log penguji & analitik sentimen ke CSV Google Play'
                    : 'Instant export tester activity log & sentiment analytics to Google Play CSV'
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  csvDone
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-slate-200 bg-white/90 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300'
                }`}
              >
                {csvDone ? (
                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <FileDown className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                )}
                <span>{csvDone ? (lang === 'bm' ? 'Dimuat' : 'Saved') : 'CSV'}</span>
              </motion.button>
            ) : (
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#4F46E5]" />
            )}
          </div>

          <div className="mt-3">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                  {sentiment.total > 0 ? sentiment.avgSentimentScore : '—'}
                </span>
                <span className="font-mono text-xs text-slate-400">/100</span>
              </div>
              <span className="font-mono text-xs font-medium text-amber-600 tabular-nums dark:text-amber-400">
                {sentiment.total > 0 ? `${sentiment.avgRating.toFixed(1)}★` : '—★'}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              {sentiment.total > 0
                ? lang === 'bm'
                  ? `${sentiment.positivePct}% positif · ${sentiment.unresolvedCount} belum selesai`
                  : `${sentiment.positivePct}% positive · ${sentiment.unresolvedCount} open`
                : lang === 'bm'
                  ? 'Belum ada log ulasan · Sedia eksport CSV'
                  : 'No feedback logged · CSV ready'}
            </p>
          </div>
        </motion.div>

        {/* Tile 4: 36s Video & AI Audio Studio */}
        <motion.button
          type="button"
          variants={cardVariants}
          onClick={() => onSelectTab(videoTabTarget)}
          whileHover={{ y: -3, scale: 1.008, transition: CARD_SPRING }}
          whileTap={{ scale: 0.985, transition: { duration: 0.1 } }}
          className={`bento-card group relative flex flex-col justify-between overflow-hidden p-4 text-left hover:border-indigo-300 dark:hover:border-indigo-700 ${
            activeTab === 'images' || activeTab === 'video'
              ? 'border-indigo-300 ring-1 ring-indigo-500/35 dark:border-indigo-600/70'
              : ''
          }`}
        >
          {(activeTab === 'images' || activeTab === 'video') && (
            <motion.span
              layoutId="bento-kpi-active-bar"
              transition={INDICATOR_SPRING}
              className="absolute inset-x-4 top-0 h-[2.5px] rounded-b-full bg-[#4F46E5] dark:bg-indigo-400"
            />
          )}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Clapperboard className="h-4 w-4 text-[#4F46E5] transition-transform duration-200 group-hover:scale-110 dark:text-indigo-400" />
              <span>{lang === 'bm' ? 'Kempen Video & Audio' : 'Video & Audio Studio'}</span>
            </div>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#4F46E5]" />
          </div>

          <div className="mt-3">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                  {storyPanels.length}
                </span>
                <span className="font-mono text-xs text-slate-400">
                  /4 {lang === 'bm' ? 'panel' : 'panels'}
                </span>
              </div>
              <span className="font-mono text-xs font-semibold text-[#4F46E5] tabular-nums dark:text-indigo-400">
                {targetSec}s
              </span>
            </div>
            <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
              {platformName} ·{' '}
              {project.gateImagesApproved
                ? lang === 'bm'
                  ? 'Sedia Video & Waveform'
                  : 'Video & Waveform Ready'
                : project.gateQcApproved
                  ? lang === 'bm'
                    ? 'Gerbang 2: Studio Imej'
                    : 'Gate 2: Image Studio'
                  : lang === 'bm'
                    ? 'Terkunci hingga QC Lulus'
                    : 'Locked until QC Approved'}
            </p>
          </div>
        </motion.button>
      </motion.section>
    </LayoutGroup>
  );
}
