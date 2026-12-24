'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Loader2,
  MessageSquarePlus,
  Search,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  clampStr,
  computeFeedbackSentimentMetrics,
  FeedbackCategoryId,
  FeedbackSentimentId,
  FIELD_LIMITS,
  formatIssueTimestamp,
  PlayTestDayRecord,
  ProjectRecord,
  SentimentDigestReport,
  TesterFeedbackRecord,
  UiLang,
} from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';
import { downloadPlayStoreComplianceCsv } from '@/lib/csvReport';

interface PlayStoreFeedbackSentimentProps {
  project: ProjectRecord;
  days: PlayTestDayRecord[];
  feedbackEntries: TesterFeedbackRecord[];
  rosterNames: string[];
  selectedDay: number;
  lang: UiLang;
  onAddFeedback: (
    entry: Omit<TesterFeedbackRecord, 'id' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onToggleResolved: (feedbackId: string, resolved: boolean) => Promise<void>;
  onDeleteFeedback: (feedbackId: string) => Promise<void>;
  onEscalateToQc: (title: string, detail: string) => Promise<void>;
}

const CATEGORIES: { id: FeedbackCategoryId; bm: string; en: string }[] = [
  { id: 'bug', bm: 'Pepijat / Ralat', en: 'Bug / Crash' },
  { id: 'ux', bm: 'UX & Visual', en: 'UX & Visual' },
  { id: 'performance', bm: 'Prestasi / Laju', en: 'Performance' },
  { id: 'feature', bm: 'Cadangan Ciri', en: 'Feature Request' },
  { id: 'praise', bm: 'Pujian / Puas Hati', en: 'Praise' },
];

type LogFilterId = 'all' | FeedbackSentimentId | 'unresolved';

export function PlayStoreFeedbackSentiment({
  project,
  days,
  feedbackEntries,
  rosterNames,
  selectedDay,
  lang,
  onAddFeedback,
  onToggleResolved,
  onDeleteFeedback,
  onEscalateToQc,
}: PlayStoreFeedbackSentimentProps) {
  const [testerName, setTesterName] = useState(rosterNames[0] ?? '');
  const [dayNumber, setDayNumber] = useState(selectedDay);
  const [category, setCategory] = useState<FeedbackCategoryId>('ux');
  const [deviceInfo, setDeviceInfo] = useState('');
  const [rating, setRating] = useState(4);
  const [comment, setComment] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [digest, setDigest] = useState<SentimentDigestReport | null>(null);
  const [loadingDigest, setLoadingDigest] = useState(false);
  const [digestError, setDigestError] = useState<string | null>(null);
  const [copiedDigest, setCopiedDigest] = useState(false);
  const [exportedCsv, setExportedCsv] = useState(false);

  const [filter, setFilter] = useState<LogFilterId>('all');
  const [search, setSearch] = useState('');
  const [escalatingId, setEscalatingId] = useState<string | null>(null);

  const metrics = useMemo(
    () => computeFeedbackSentimentMetrics(feedbackEntries),
    [feedbackEntries]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return feedbackEntries.filter((e) => {
      if (filter === 'unresolved' && e.resolved) return false;
      if (
        (filter === 'positive' || filter === 'neutral' || filter === 'negative') &&
        e.sentiment !== filter
      ) {
        return false;
      }
      if (q) {
        const hay = `${e.testerName} ${e.comment} ${e.deviceInfo} ${e.themes.join(' ')} ${e.aiSummaryBm} ${e.aiSummaryEn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [feedbackEntries, filter, search]);

  async function handleAnalyzeAndLog(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = clampStr(testerName || rosterNames[0] || 'Tester', FIELD_LIMITS.testerName);
    const cleanComment = clampStr(comment, FIELD_LIMITS.feedbackComment);
    if (!cleanComment || cleanComment.length < 3) {
      setFormError(
        lang === 'bm'
          ? 'Sila masukkan ulasan penguji (sekurang-kurangnya 3 aksara).'
          : 'Please enter tester feedback text (at least 3 characters).'
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch('/api/playstore/sentiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'single',
          appName: project.appName || project.targetUrl || 'App',
          comment: cleanComment,
          rating,
          category,
          deviceInfo: clampStr(deviceInfo, FIELD_LIMITS.deviceInfo),
          dayNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Sentiment analysis failed.');
      }

      const finalCategory: FeedbackCategoryId =
        data.suggestedCategory && ['bug', 'ux', 'performance', 'feature', 'praise'].includes(data.suggestedCategory)
          ? data.suggestedCategory
          : category;

      await onAddFeedback({
        testerName: cleanName,
        dayNumber: Math.max(1, Math.min(14, dayNumber)),
        category: finalCategory,
        deviceInfo: clampStr(deviceInfo || 'Android', FIELD_LIMITS.deviceInfo),
        rating: Math.max(1, Math.min(5, rating)),
        comment: cleanComment,
        sentiment: data.sentiment,
        sentimentScore: data.sentimentScore,
        themes: Array.isArray(data.themes) ? data.themes.slice(0, FIELD_LIMITS.maxFeedbackThemes) : [],
        aiSummaryBm: clampStr(data.aiSummaryBm, FIELD_LIMITS.feedbackAiSummary),
        aiSummaryEn: clampStr(data.aiSummaryEn, FIELD_LIMITS.feedbackAiSummary),
        actionItemBm: clampStr(data.actionItemBm, FIELD_LIMITS.feedbackActionItem),
        actionItemEn: clampStr(data.actionItemEn, FIELD_LIMITS.feedbackActionItem),
        resolved: finalCategory === 'praise',
      });

      setComment('');
      setDeviceInfo('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to analyze feedback.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRunSentimentDigest() {
    if (feedbackEntries.length === 0) return;
    setLoadingDigest(true);
    setDigestError(null);
    try {
      const res = await fetch('/api/playstore/sentiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'batch',
          appName: project.appName || project.targetUrl || 'App',
          entries: feedbackEntries.slice(0, 40).map((e) => ({
            testerName: e.testerName,
            dayNumber: e.dayNumber,
            category: e.category,
            rating: e.rating,
            sentiment: e.sentiment,
            sentimentScore: e.sentimentScore,
            comment: e.comment,
            resolved: e.resolved,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate sentiment digest.');
      setDigest(data.digest);
    } catch (err) {
      setDigestError(err instanceof Error ? err.message : 'Failed to generate digest.');
    } finally {
      setLoadingDigest(false);
    }
  }

  async function handleEscalateEntry(entry: TesterFeedbackRecord) {
    setEscalatingId(entry.id);
    try {
      await onEscalateToQc(
        `Play Store D${entry.dayNumber} · ${entry.testerName} (${entry.category})`,
        `${entry.comment} | AI Action: ${entry.actionItemEn || entry.actionItemBm}`
      );
    } finally {
      setEscalatingId(null);
    }
  }

  function handleCopyQuestionnaireDraft() {
    if (!digest) return;
    const text = lang === 'bm' ? digest.questionnaireDraftBm : digest.questionnaireDraftEn;
    navigator.clipboard?.writeText(text);
    setCopiedDigest(true);
    setTimeout(() => setCopiedDigest(false), 2000);
  }

  function handleExportComplianceCsv() {
    downloadPlayStoreComplianceCsv({
      project,
      days,
      feedbackEntries,
      rosterNames,
      digest,
    });
    setExportedCsv(true);
    setTimeout(() => setExportedCsv(false), 2500);
  }

  // SVG chart coordinates for 14-day sentiment trend
  const svgW = 520;
  const svgH = 140;
  const padL = 30;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const xForDay = (day: number) => padL + ((day - 1) / 13) * plotW;
  const yForScore = (score: number) => padT + plotH - (Math.max(0, Math.min(100, score)) / 100) * plotH;

  const trendPoints = metrics.dailyTrend
    .filter((d) => d.avgScore !== null)
    .map((d) => ({
      dayNumber: d.dayNumber,
      score: d.avgScore as number,
      count: d.count,
      x: xForDay(d.dayNumber),
      y: yForScore(d.avgScore as number),
    }));
  const trendPolyline = trendPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const trendAreaPath =
    trendPoints.length >= 2
      ? `M ${trendPoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} ` +
        trendPoints.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') +
        ` L ${trendPoints[trendPoints.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  return (
    <section className="bento-card p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <TrendingUp className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
            {pick(UI_COPY.playstore.feedbackTitle, lang)}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {pick(UI_COPY.playstore.feedbackSubtitle, lang)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportComplianceCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50/60 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/40"
          >
            {exportedCsv ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Download className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" />
            )}
            {exportedCsv
              ? lang === 'bm'
                ? 'CSV Dimuat Turun'
                : 'CSV Exported'
              : pick(UI_COPY.playstore.exportCsvBtn, lang)}
          </button>

          <button
            type="button"
            disabled={feedbackEntries.length === 0 || loadingDigest}
            onClick={handleRunSentimentDigest}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#4F46E5] px-4 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
          >
            {loadingDigest ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {pick(UI_COPY.playstore.runDigestBtn, lang)}
          </button>
        </div>
      </div>

      {/* Sentiment KPI Strip */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'bm' ? 'Skor Sentimen Purata' : 'Avg Sentiment Score'}
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-bold tabular-nums ${
                metrics.total === 0
                  ? 'text-slate-400'
                  : metrics.avgSentimentScore >= 65
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : metrics.avgSentimentScore >= 45
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-red-600 dark:text-red-400'
              }`}
            >
              {metrics.total > 0 ? `${metrics.avgSentimentScore}` : '—'}
            </span>
            <span className="font-mono text-xs text-slate-400">/100</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {metrics.total} {lang === 'bm' ? 'rekod maklum balas' : 'logged responses'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'bm' ? 'Nisbah Positif / Negatif' : 'Positive / Negative Split'}
          </span>
          <div className="mt-1 flex items-baseline gap-2 font-mono text-lg font-bold tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400">{metrics.positivePct}%+</span>
            <span className="text-slate-400">/</span>
            <span className="text-red-600 dark:text-red-400">{metrics.negativePct}%-</span>
          </div>
          <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            {metrics.positivePct > 0 && (
              <div className="bg-emerald-500" style={{ width: `${metrics.positivePct}%` }} />
            )}
            {metrics.neutralPct > 0 && (
              <div className="bg-slate-400" style={{ width: `${metrics.neutralPct}%` }} />
            )}
            {metrics.negativePct > 0 && (
              <div className="bg-red-500" style={{ width: `${metrics.negativePct}%` }} />
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'bm' ? 'Penilaian Bintang Purata' : 'Avg Tester Rating'}
          </span>
          <div className="mt-1 flex items-center gap-1.5">
            <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
              {metrics.total > 0 ? metrics.avgRating.toFixed(1) : '—'}
            </span>
            <span className="font-mono text-xs text-slate-400">/ 5.0</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'bm' ? 'Sasaran selamat ≥ 4.2★' : 'Healthy release target ≥ 4.2★'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'bm' ? 'Tindakan Belum Selesai' : 'Unresolved Action Items'}
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-bold tabular-nums ${
                metrics.unresolvedCount === 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {metrics.unresolvedCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              / {metrics.total} {lang === 'bm' ? 'terbuka' : 'open'}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {metrics.resolvedCount} {lang === 'bm' ? 'selesai ditangani' : 'resolved'}
          </p>
        </div>
      </div>

      {/* Analytics Row: 14-Day Sentiment Trend SVG + Category Breakdown & Themes */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 p-4 lg:col-span-7 dark:border-slate-800">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'bm'
                ? 'Trend Sentimen Penguji (Hari 1 – Hari 14)'
                : 'Tester Sentiment Trend (Day 1 – Day 14)'}
            </span>
            <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
              {lang === 'bm' ? 'Garis sihat: 65+' : 'Healthy line: 65+'}
            </span>
          </div>

          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="h-36 w-full"
            role="img"
            aria-label="14-day tester sentiment trend chart"
          >
            <defs>
              <linearGradient id="sentimentAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines */}
            {[0, 50, 100].map((val) => (
              <g key={val}>
                <line
                  x1={padL}
                  y1={yForScore(val)}
                  x2={svgW - padR}
                  y2={yForScore(val)}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeWidth={1}
                />
                <text
                  x={padL - 6}
                  y={yForScore(val) + 3}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[9px]"
                >
                  {val}
                </text>
              </g>
            ))}

            {/* Healthy 65 threshold line */}
            <line
              x1={padL}
              y1={yForScore(65)}
              x2={svgW - padR}
              y2={yForScore(65)}
              stroke="#10B981"
              strokeDasharray="4 4"
              strokeWidth={1.2}
            />

            {/* Area fill under trend */}
            {trendAreaPath && <path d={trendAreaPath} fill="url(#sentimentAreaGrad)" />}

            {/* Trend polyline */}
            {trendPoints.length >= 2 && (
              <polyline
                fill="none"
                stroke="#4F46E5"
                strokeWidth={2.2}
                strokeLinejoin="round"
                strokeLinecap="round"
                points={trendPolyline}
              />
            )}

            {/* Data dots */}
            {trendPoints.map((pt) => (
              <g key={pt.dayNumber}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={4.2}
                  fill={pt.score >= 65 ? '#10B981' : pt.score >= 45 ? '#F59E0B' : '#EF4444'}
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                >
                  <title>{`Day ${pt.dayNumber}: ${pt.score}/100 (${pt.count} logs)`}</title>
                </circle>
              </g>
            ))}

            {/* X-axis day ticks */}
            {[1, 4, 7, 10, 14].map((d) => (
              <text
                key={d}
                x={xForDay(d)}
                y={svgH - 6}
                textAnchor="middle"
                className="fill-slate-400 font-mono text-[9px]"
              >
                D{d}
              </text>
            ))}
          </svg>
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-slate-200 p-4 lg:col-span-5 dark:border-slate-800">
          <div>
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'bm' ? 'Pecahan Kategori Maklum Balas' : 'Feedback Category Breakdown'}
            </span>
            <div className="mt-3 space-y-2">
              {CATEGORIES.map((cat) => {
                const count = metrics.byCategory[cat.id];
                const pct = metrics.total > 0 ? Math.round((count / metrics.total) * 100) : 0;
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">
                        {lang === 'bm' ? cat.bm : cat.en}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full ${
                          cat.id === 'bug'
                            ? 'bg-red-500'
                            : cat.id === 'praise'
                              ? 'bg-emerald-500'
                              : 'bg-[#2563EB]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {metrics.topThemes.length > 0 && (
            <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {lang === 'bm' ? 'Tema Kerap Disebut Penguji' : 'Top Recurring Tester Themes'}
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {metrics.topThemes.map((t) => (
                  <span
                    key={t.theme}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                  >
                    #{t.theme} ({t.count})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* AI Executive Sentiment Digest Banner */}
      {digestError && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{digestError}</span>
        </div>
      )}

      {digest && (
        <div className="mt-5 rounded-lg border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900/60 dark:bg-blue-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#2563EB]" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'bm'
                  ? 'Laporan Eksekutif Sentimen AI (Google Play Release Readiness)'
                  : 'AI Executive Sentiment Digest (Google Play Release Readiness)'}
              </span>
              <span
                className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                  digest.readinessVerdict === 'ready'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : digest.readinessVerdict === 'caution'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                }`}
              >
                {digest.readinessVerdict.replace('_', ' ')}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyQuestionnaireDraft}
              className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {copiedDigest ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" />
                  {pick(UI_COPY.video.copied, lang)}
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-3 w-3" />
                  {lang === 'bm' ? 'Salin Draf Soal Selidik Play' : 'Copy Play Questionnaire Draft'}
                </>
              )}
            </button>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {lang === 'bm' ? digest.overallSummaryBm : digest.overallSummaryEn}
          </p>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                {lang === 'bm' ? 'Isu Utama Perlu Dibaiki' : 'Top Pain Points to Address'}
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600 dark:text-slate-300">
                {(lang === 'bm' ? digest.topPainPointsBm : digest.topPainPointsEn).map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-md border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {lang === 'bm' ? 'Kekuatan Dipuji Penguji' : 'Top Praised Strengths'}
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600 dark:text-slate-300">
                {(lang === 'bm' ? digest.topStrengthsBm : digest.topStrengthsEn).map((st, i) => (
                  <li key={i}>{st}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-3 rounded-md border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'bm'
                ? 'Cadangan Jawapan Soal Selidik Production Google Play:'
                : 'Suggested Google Play Production Questionnaire Response:'}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {lang === 'bm' ? digest.questionnaireDraftBm : digest.questionnaireDraftEn}
            </p>
          </div>
        </div>
      )}

      {/* New Tester Feedback Entry Form */}
      <form
        onSubmit={handleAnalyzeAndLog}
        className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <MessageSquarePlus className="h-4 w-4 text-[#2563EB]" />
          {lang === 'bm'
            ? 'Catat Maklum Balas Penguji Baharu (Auto-Analisis Sentimen BM/EN)'
            : 'Log New Tester Feedback (Auto AI Sentiment Scoring BM/EN)'}
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {lang === 'bm' ? 'Nama Penguji' : 'Tester Name'}
            </label>
            <input
              type="text"
              list="playstore-roster-datalist"
              maxLength={FIELD_LIMITS.testerName}
              value={testerName}
              onChange={(e) => setTesterName(e.target.value)}
              placeholder={rosterNames[0] || 'Tester 01'}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <datalist id="playstore-roster-datalist">
              {rosterNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {lang === 'bm' ? 'Hari Ujian (1–14)' : 'Testing Day (1–14)'}
            </label>
            <select
              value={dayNumber}
              onChange={(e) => setDayNumber(Number(e.target.value))}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {Array.from({ length: 14 }, (_, idx) => idx + 1).map((d) => (
                <option key={d} value={d}>
                  {lang === 'bm' ? `Hari ${d}` : `Day ${d}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {lang === 'bm' ? 'Kategori' : 'Category'}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FeedbackCategoryId)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'bm' ? c.bm : c.en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {lang === 'bm' ? 'Peranti Android' : 'Android Device'}
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.deviceInfo}
              value={deviceInfo}
              onChange={(e) => setDeviceInfo(e.target.value)}
              placeholder="Samsung A54 · Android 14"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="mt-3 grid gap-3 lg:grid-cols-12">
          <div className="lg:col-span-9">
            <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {lang === 'bm'
                ? 'Ulasan / Laporan Penguji (BM atau EN)'
                : 'Tester Feedback Comment (BM or EN)'}
            </label>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.feedbackComment}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                lang === 'bm'
                  ? 'Cth: "Skrin log masuk sangat laju, tapi butang muat naik gambar di skrin kecil sedikit terpotong."'
                  : 'e.g. "Onboarding feels very fast, but the upload button clips slightly on smaller Android screens."'
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-col justify-between lg:col-span-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {lang === 'bm' ? 'Penilaian Penguji' : 'Tester Rating'} ({rating}/5)
              </label>
              <div className="flex items-center gap-1 pt-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-0.5 transition-transform hover:scale-110"
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= rating
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300 dark:text-slate-700'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !comment.trim()}
              className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#4F46E5] px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {pick(UI_COPY.playstore.analyzeLogBtn, lang)}
            </button>
          </div>
        </div>

        {formError && (
          <p className="mt-2 text-xs text-red-600 dark:text-red-400">{formError}</p>
        )}
      </form>

      {/* Filter Toolbar & Feedback Log List */}
      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                { id: 'all', label: `${lang === 'bm' ? 'Semua' : 'All'} (${metrics.total})` },
                { id: 'positive', label: `${lang === 'bm' ? 'Positif' : 'Positive'} (${metrics.positiveCount})` },
                { id: 'neutral', label: `${lang === 'bm' ? 'Neutral' : 'Neutral'} (${metrics.neutralCount})` },
                { id: 'negative', label: `${lang === 'bm' ? 'Negatif' : 'Negative'} (${metrics.negativeCount})` },
                { id: 'unresolved', label: `${lang === 'bm' ? 'Belum Selesai' : 'Open'} (${metrics.unresolvedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                lang === 'bm' ? 'Cari ulasan, peranti, atau tema...' : 'Search comments, device, themes...'
              }
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-300 px-6 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {feedbackEntries.length === 0
              ? lang === 'bm'
                ? 'Belum ada log maklum balas penguji. Rekod ulasan penguji di atas untuk memulakan papan pemuka analisis sentimen.'
                : 'No tester feedback logged yet. Submit a tester comment above to populate the sentiment dashboard.'
              : lang === 'bm'
                ? 'Tiada rekod sepadan dengan penapis carian anda.'
                : 'No feedback entries match your current filter.'}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {filteredEntries.map((entry) => {
              const catObj = CATEGORIES.find((c) => c.id === entry.category);
              const sentimentStyle =
                entry.sentiment === 'positive'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : entry.sentiment === 'negative'
                    ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                    : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';

              return (
                <article
                  key={entry.id}
                  className="rounded-lg border border-slate-200 p-4 transition-colors hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {entry.testerName}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        D{entry.dayNumber}
                      </span>
                      <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                        {'★'.repeat(entry.rating)}
                        {'☆'.repeat(5 - entry.rating)}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {catObj ? (lang === 'bm' ? catObj.bm : catObj.en) : entry.category}
                      </span>
                      {entry.deviceInfo && (
                        <span className="font-mono text-[10px] text-slate-400">
                          · {entry.deviceInfo}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${sentimentStyle}`}
                      >
                        {entry.sentiment === 'positive' ? (
                          <ThumbsUp className="h-3 w-3" />
                        ) : entry.sentiment === 'negative' ? (
                          <ThumbsDown className="h-3 w-3" />
                        ) : null}
                        {entry.sentimentScore}/100
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {formatIssueTimestamp(entry.createdAt, lang)}
                      </span>
                    </div>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                    “{entry.comment}”
                  </p>

                  <div className="mt-3 grid gap-2 rounded-md bg-slate-50 p-2.5 text-[11px] md:grid-cols-2 dark:bg-slate-950">
                    <div>
                      <span className="font-semibold text-slate-600 dark:text-slate-400">
                        {lang === 'bm' ? 'Ringkasan AI:' : 'AI Summary:'}
                      </span>{' '}
                      <span className="text-slate-700 dark:text-slate-300">
                        {lang === 'bm' ? entry.aiSummaryBm : entry.aiSummaryEn}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#2563EB] dark:text-blue-400">
                        {lang === 'bm' ? 'Tindakan Disyorkan:' : 'Recommended Action:'}
                      </span>{' '}
                      <span className="text-slate-700 dark:text-slate-300">
                        {lang === 'bm' ? entry.actionItemBm : entry.actionItemEn}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {(Array.isArray(entry.themes) ? entry.themes : []).map((theme) => (
                        <span
                          key={theme}
                          className="rounded border border-slate-200 px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:text-slate-400"
                        >
                          #{theme}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleResolved(entry.id, !entry.resolved)}
                        className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                          entry.resolved
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {entry.resolved
                          ? lang === 'bm'
                            ? 'Selesai'
                            : 'Resolved'
                          : lang === 'bm'
                            ? 'Tanda Selesai'
                            : 'Mark Resolved'}
                      </button>

                      {entry.sentiment !== 'positive' && (
                        <button
                          type="button"
                          disabled={escalatingId === entry.id}
                          onClick={() => handleEscalateEntry(entry)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                        >
                          {escalatingId === entry.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Bug className="h-3 w-3" />
                          )}
                          {lang === 'bm' ? 'Hantar ke QC' : 'Send to QC'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onDeleteFeedback(entry.id)}
                        aria-label="Delete feedback entry"
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
