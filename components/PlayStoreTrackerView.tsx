'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Bug,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  FileDown,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  computePlayStoreContinuity,
  PlayTestDayRecord,
  ProjectRecord,
  QcItemRecord,
  TesterFeedbackRecord,
  UiLang,
} from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';
import { downloadPlayStoreComplianceCsv } from '@/lib/csvReport';
import { PlayStoreActivityChart } from './PlayStoreActivityChart';
import { PlayStoreFeedbackSentiment } from './PlayStoreFeedbackSentiment';
import { PlayStoreInviteOutreachCard } from './PlayStoreInviteOutreachCard';

interface PlayStoreTrackerViewProps {
  project: ProjectRecord;
  days: PlayTestDayRecord[];
  qcItems: QcItemRecord[];
  feedbackEntries: TesterFeedbackRecord[];
  isLiveSynced?: boolean;
  auditingPlayStore?: boolean;
  lang: UiLang;
  onUpdateProjectSettings: (patch: Partial<ProjectRecord>) => Promise<void>;
  onSaveDay: (dayNumber: number, payload: Partial<PlayTestDayRecord>) => Promise<void>;
  onBulkSyncRoster: (testerNames: string[]) => Promise<void>;
  onReportBugToQc: (title: string, detail: string) => Promise<void>;
  onRunPlayStoreAudit?: () => Promise<void>;
  onMarkPlayStoreQcFixed?: (itemId: string, note: string) => Promise<void>;
  onAddFeedback: (
    entry: Omit<TesterFeedbackRecord, 'id' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onToggleFeedbackResolved: (feedbackId: string, resolved: boolean) => Promise<void>;
  onDeleteFeedback: (feedbackId: string) => Promise<void>;
}

type RosterFilterId = 'all' | 'active_day' | 'missing_day';

function formatCountdown(remainingMs: number): {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
  elapsed: boolean;
} {
  if (remainingMs <= 0) {
    return { days: '00', hours: '00', minutes: '00', seconds: '00', elapsed: true };
  }
  const totalSec = Math.floor(remainingMs / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return {
    days: String(d).padStart(2, '0'),
    hours: String(h).padStart(2, '0'),
    minutes: String(m).padStart(2, '0'),
    seconds: String(s).padStart(2, '0'),
    elapsed: false,
  };
}

export function PlayStoreTrackerView({
  project,
  days,
  qcItems,
  feedbackEntries,
  isLiveSynced = true,
  auditingPlayStore = false,
  lang,
  onUpdateProjectSettings,
  onSaveDay,
  onBulkSyncRoster,
  onReportBugToQc,
  onRunPlayStoreAudit,
  onMarkPlayStoreQcFixed,
  onAddFeedback,
  onToggleFeedbackResolved,
  onDeleteFeedback,
}: PlayStoreTrackerViewProps) {
  const [selectedDay, setSelectedDay] = useState(1);
  const [testerInput, setTesterInput] = useState('');
  const [bulkInput, setBulkInput] = useState('');
  const [showBulkBox, setShowBulkBox] = useState(false);
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterFilter, setRosterFilter] = useState<RosterFilterId>('all');
  const [saving, setSaving] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [bugFeedback, setBugFeedback] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [exportedCsvName, setExportedCsvName] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Auto-Baiki GitHub terus di dalam Tab 2 Google Play Store
  const [playFixLoadingId, setPlayFixLoadingId] = useState<string | null>(null);
  const [playFixPreviews, setPlayFixPreviews] = useState<
    Record<
      string,
      { filePath: string; fileSha: string; summaryBm: string; commitMessage: string; findExact: string; replaceWith: string }
    >
  >({});
  const [playFixCommittingId, setPlayFixCommittingId] = useState<string | null>(null);
  const [playFixErrors, setPlayFixErrors] = useState<Record<string, string>>({});

  function guessPlayRepo(): string {
    const s = `${project.targetDomain || ''} ${project.targetUrl || ''}`.toLowerCase();
    if (s.includes('morningglow')) return 'ifirdaus9206/morning-glow-ai';
    if (s.includes('studio.fzhab')) return 'ifirdaus9206/LapisQC-Studio';
    if (s.includes('admin.fzhab')) return 'ifirdaus9206/perojek-AI-agent-';
    if (s.includes('fzhab.online')) return 'ifirdaus9206/FZHub';
    return 'ifirdaus9206/morning-glow-ai';
  }

  async function handlePlayStoreFixPreview(item: QcItemRecord) {
    setPlayFixLoadingId(item.id);
    setPlayFixErrors((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    try {
      const res = await fetch('/api/audit/auto-fix-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'preview',
          repo: guessPlayRepo(),
          branch: 'main',
          filePath: 'app/privacy/page.tsx',
          issueTitle: item.titleBm || item.titleEn,
          fixInstructions: `${item.findingBm}\nLangkah: ${item.fixStepsBm}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyemak fail GitHub.');
      setPlayFixPreviews((prev) => ({ ...prev, [item.id]: data }));
    } catch (err) {
      setPlayFixErrors((prev) => ({
        ...prev,
        [item.id]: err instanceof Error ? err.message : 'Gagal menyemak fail GitHub.',
      }));
    } finally {
      setPlayFixLoadingId(null);
    }
  }

  async function handlePlayStoreFixCommit(item: QcItemRecord) {
    const patch = playFixPreviews[item.id];
    if (!patch) return;
    setPlayFixCommittingId(item.id);
    try {
      const res = await fetch('/api/audit/auto-fix-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'commit',
          repo: guessPlayRepo(),
          branch: 'main',
          filePath: patch.filePath,
          fileSha: patch.fileSha,
          findExact: patch.findExact,
          replaceWith: patch.replaceWith,
          commitMessage: patch.commitMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghantar pembetulan ke GitHub.');
      setPlayFixPreviews((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      if (onMarkPlayStoreQcFixed) {
        await onMarkPlayStoreQcFixed(
          item.id,
          `[Auto-Baiki PlayStore ${data.commitSha} · ${patch.filePath}] ${patch.summaryBm}`
        );
      }
    } catch (err) {
      setPlayFixErrors((prev) => ({
        ...prev,
        [item.id]: err instanceof Error ? err.message : 'Gagal menghantar komit ke GitHub.',
      }));
    } finally {
      setPlayFixCommittingId(null);
    }
  }

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const dayMap = useMemo(() => {
    const map = new Map<number, PlayTestDayRecord>();
    for (const d of days) map.set(d.dayNumber, d);
    return map;
  }, [days]);

  const [draftNames, setDraftNames] = useState<Record<number, string[]>>({});
  const [draftFeedback, setDraftFeedback] = useState<Record<number, string>>({});
  const [draftBug, setDraftBug] = useState<Record<number, boolean>>({});
  const [draftDone, setDraftDone] = useState<Record<number, boolean>>({});
  const [extraRoster, setExtraRoster] = useState<string[]>([]);
  const [removedFromRoster, setRemovedFromRoster] = useState<string[]>([]);

  const effectiveDays = useMemo<PlayTestDayRecord[]>(() => {
    const list: PlayTestDayRecord[] = [];
    for (let i = 1; i <= 14; i++) {
      const rec = dayMap.get(i);
      const names = draftNames[i] ?? rec?.testerNames ?? [];
      list.push({
        id: rec?.id ?? `day_${i}`,
        ownerId: project.ownerId,
        projectId: project.id,
        dayNumber: i,
        testerNames: names,
        activeTesterCount: names.length,
        feedbackSummary: draftFeedback[i] ?? rec?.feedbackSummary ?? '',
        bugReported: draftBug[i] ?? rec?.bugReported ?? false,
        completed: draftDone[i] ?? rec?.completed ?? false,
      });
    }
    return list;
  }, [dayMap, draftNames, draftFeedback, draftBug, draftDone, project.id, project.ownerId]);

  const continuity = useMemo(
    () => computePlayStoreContinuity(effectiveDays, project.playTestStartDate),
    [effectiveDays, project.playTestStartDate]
  );

  const masterRoster = useMemo(() => {
    const removed = new Set(removedFromRoster);
    const set = new Set<string>([...continuity.uniqueTesters, ...extraRoster]);
    return Array.from(set)
      .filter((name) => !removed.has(name))
      .slice(0, 30);
  }, [continuity.uniqueTesters, extraRoster, removedFromRoster]);

  const currentDay = effectiveDays[selectedDay - 1];
  const activeNames = currentDay.testerNames;
  const activeFeedback = currentDay.feedbackSummary;
  const activeBug = currentDay.bugReported;
  const activeDone = currentDay.completed;

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return masterRoster.filter((name) => {
      if (q && !name.toLowerCase().includes(q)) return false;
      const isOnDay = activeNames.includes(name);
      if (rosterFilter === 'active_day' && !isOnDay) return false;
      if (rosterFilter === 'missing_day' && isOnDay) return false;
      return true;
    });
  }, [masterRoster, rosterSearch, rosterFilter, activeNames]);

  const playStoreQcItems = useMemo(
    () => qcItems.filter((item) => item.layer === 'playstore'),
    [qcItems]
  );
  const openPlayStoreIssues = useMemo(
    () => playStoreQcItems.filter((item) => item.status !== 'fixed').length,
    [playStoreQcItems]
  );

  const countdown = useMemo(() => {
    if (!continuity.unlockTimestampMs) return null;
    return formatCountdown(continuity.unlockTimestampMs - nowMs);
  }, [continuity.unlockTimestampMs, nowMs]);

  function dateForDay(dayNum: number): string | null {
    if (!project.playTestStartDate) return null;
    const base = new Date(`${project.playTestStartDate}T00:00:00`);
    if (Number.isNaN(base.getTime())) return null;
    base.setDate(base.getDate() + (dayNum - 1));
    return base.toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US', {
      month: 'short',
      day: 'numeric',
    });
  }

  function handleAddTester() {
    const name = testerInput.trim().slice(0, 40);
    if (!name) return;
    setRemovedFromRoster((prev) => prev.filter((n) => n !== name));
    if (!masterRoster.includes(name) && masterRoster.length < 30) {
      setExtraRoster((prev) => [...prev, name]);
    }
    if (!activeNames.includes(name) && activeNames.length < 30) {
      setDraftNames((prev) => ({
        ...prev,
        [selectedDay]: [...activeNames, name],
      }));
    }
    setTesterInput('');
  }

  function handleBulkAdd() {
    const entries = bulkInput
      .split(/[\n,;]+/)
      .map((s) => s.trim().slice(0, 40))
      .filter(Boolean);
    if (!entries.length) return;
    const entrySet = new Set(entries);
    setRemovedFromRoster((prev) => prev.filter((n) => !entrySet.has(n)));
    const combinedRoster = Array.from(new Set([...masterRoster, ...entries])).slice(0, 30);
    setExtraRoster(combinedRoster);
    const nextForDay = Array.from(new Set([...activeNames, ...entries])).slice(0, 30);
    setDraftNames((prev) => ({
      ...prev,
      [selectedDay]: nextForDay,
    }));
    setBulkInput('');
    setShowBulkBox(false);
  }

  function handleQuickFill12() {
    const needed = Math.max(0, 12 - masterRoster.length);
    if (needed === 0) return;
    const generated: string[] = [];
    let idx = 1;
    while (generated.length < needed && masterRoster.length + generated.length < 30) {
      const candidate = `Tester ${String(idx).padStart(2, '0')}`;
      idx += 1;
      if (!masterRoster.includes(candidate) && !generated.includes(candidate)) {
        generated.push(candidate);
      }
    }
    const nextRoster = Array.from(new Set([...masterRoster, ...generated])).slice(0, 30);
    setRemovedFromRoster((prev) => prev.filter((n) => !generated.includes(n)));
    setExtraRoster(nextRoster);
    setDraftNames((prev) => ({
      ...prev,
      [selectedDay]: Array.from(new Set([...activeNames, ...generated])).slice(0, 30),
    }));
  }

  function handleToggleTesterForDay(name: string) {
    const exists = activeNames.includes(name);
    const next = exists
      ? activeNames.filter((n) => n !== name)
      : activeNames.length < 30
        ? [...activeNames, name]
        : activeNames;
    setDraftNames((prev) => ({
      ...prev,
      [selectedDay]: next,
    }));
  }

  function handleRemoveFromRoster(name: string) {
    setRemovedFromRoster((prev) => (prev.includes(name) ? prev : [...prev, name]));
    setExtraRoster((prev) => prev.filter((n) => n !== name));
    setDraftNames((prev) => ({
      ...prev,
      [selectedDay]: activeNames.filter((n) => n !== name),
    }));
  }

  function handleApplyRosterToDay() {
    if (!masterRoster.length) return;
    setDraftNames((prev) => ({
      ...prev,
      [selectedDay]: [...masterRoster],
    }));
  }

  async function handleSyncRosterAllDays() {
    if (!masterRoster.length) return;
    setSyncingAll(true);
    try {
      await onBulkSyncRoster(masterRoster);
      const nextDrafts: Record<number, string[]> = {};
      for (let i = 1; i <= 14; i++) {
        nextDrafts[i] = [...masterRoster];
      }
      setDraftNames(nextDrafts);
    } finally {
      setSyncingAll(false);
    }
  }

  async function handleSaveCurrentDay() {
    setSaving(true);
    try {
      await onSaveDay(selectedDay, {
        testerNames: activeNames,
        activeTesterCount: activeNames.length,
        feedbackSummary: activeFeedback.slice(0, 1000),
        bugReported: activeBug,
        completed: activeDone,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSendBug() {
    if (!activeFeedback.trim()) return;
    setSaving(true);
    try {
      await onReportBugToQc(
        `Play Store Hari ${selectedDay} — Pepijat Penguji`,
        activeFeedback.trim()
      );
      setDraftBug((prev) => ({ ...prev, [selectedDay]: true }));
      await onSaveDay(selectedDay, {
        testerNames: activeNames,
        activeTesterCount: activeNames.length,
        feedbackSummary: activeFeedback.slice(0, 1000),
        bugReported: true,
        completed: activeDone,
      });
      setBugFeedback(true);
      setTimeout(() => setBugFeedback(false), 3500);
    } finally {
      setSaving(false);
    }
  }

  const questionnaireReport = useMemo(() => {
    const feedbackLines = effectiveDays
      .filter((d) => typeof d.feedbackSummary === 'string' && d.feedbackSummary.trim())
      .map(
        (d) =>
          `- Day ${d.dayNumber} (${d.activeTesterCount} testers): ${String(d.feedbackSummary ?? '').trim()}`
      )
      .join('\n');
    const resolvedQc = qcItems.filter((i) => i.status === 'fixed').length;

    return [
      `App: ${project.appName || project.targetUrl}`,
      `Closed Testing Window: ${project.playTestStartDate || 'Not set'} -> ${continuity.estimatedUnlockDate || 'TBD'} (14 consecutive days)`,
      `Opted-in Tester Pool: ${masterRoster.length} testers (Google Play minimum: 12)`,
      `Continuous Qualifying Days (>=12 testers): ${continuity.longestStreak}/14`,
      `QC Issues Resolved During Testing: ${resolvedQc}/${qcItems.length}`,
      feedbackLines ? `\nTester Engagement & Feedback Highlights:\n${feedbackLines}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, [
    effectiveDays,
    qcItems,
    project.appName,
    project.targetUrl,
    project.playTestStartDate,
    continuity.estimatedUnlockDate,
    continuity.longestStreak,
    masterRoster.length,
  ]);

  function handleCopySummary() {
    navigator.clipboard?.writeText(questionnaireReport);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  }

  function handleQuickExportComplianceCsv() {
    const filename = downloadPlayStoreComplianceCsv({
      project,
      days: effectiveDays,
      feedbackEntries,
      rosterNames: masterRoster,
    });
    setExportedCsvName(filename);
    setTimeout(() => setExportedCsvName(null), 3200);
  }

  const rosterMeetsMin = masterRoster.length >= 12;
  const rosterHasBuffer = masterRoster.length >= 15;
  const dayActiveCount = activeNames.length;
  const dayMeetsMin = dayActiveCount >= 12;
  const streakPct = Math.min(100, Math.round((continuity.longestStreak / 14) * 100));
  const calendarPct = Math.min(100, Math.round((continuity.calendarDaysElapsed / 14) * 100));
  const rosterMinPct = Math.min(100, Math.round((masterRoster.length / 12) * 100));
  const rosterTargetPct = Math.min(
    100,
    Math.round((masterRoster.length / Math.max(12, project.playTestTargetTesters)) * 100)
  );

  return (
    <div className="space-y-6">
      {/* Section 1: 14-Day Countdown Clock & Progress Bars */}
      <section className="bento-card bento-hero-tint p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{pick(UI_COPY.playstore.policyTitle, lang)}</span>
              {isLiveSynced && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {pick(UI_COPY.playstore.liveSyncLabel, lang)}
                  </span>
                </>
              )}
            </div>
            <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
              {pick(UI_COPY.playstore.countdownTitle, lang)}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {pick(UI_COPY.playstore.policyBody, lang)}
            </p>
          </div>

          {/* Live 14-Day Countdown Digital Display + Direct CSV Export */}
          <div className="flex flex-col items-stretch gap-2.5 sm:items-end">
            <div className="rounded-xl border border-slate-200/90 bg-white/90 px-4 py-3 dark:border-slate-800 dark:bg-[#0D1424]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Clock className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" />
                <span>
                  {continuity.isProductionReady
                    ? lang === 'bm'
                      ? 'Syarat 14 Hari Lengkap'
                      : '14-Day Target Complete'
                    : lang === 'bm'
                      ? 'Baki Masa Tetingkap 14 Hari'
                      : '14-Day Window Countdown'}
                </span>
              </div>
              {countdown ? (
                countdown.elapsed ? (
                  <p className="mt-1 font-mono text-sm font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                    {continuity.isProductionReady
                      ? lang === 'bm'
                        ? 'SEDIA PRODUCTION'
                        : 'PRODUCTION READY'
                      : lang === 'bm'
                        ? 'Tetingkap 14 Hari Tamat — Sahkan Log Hari'
                        : '14-Day Window Elapsed — Verify Logs'}
                  </p>
                ) : (
                  <div className="mt-1 flex items-baseline gap-1.5 font-mono text-xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                    <span>{countdown.days}d</span>
                    <span className="text-slate-400">:</span>
                    <span>{countdown.hours}h</span>
                    <span className="text-slate-400">:</span>
                    <span>{countdown.minutes}m</span>
                    <span className="text-slate-400">:</span>
                    <span className="text-[#4F46E5] dark:text-indigo-400">{countdown.seconds}s</span>
                  </div>
                )
              ) : (
                <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'bm' ? 'Tetapkan tarikh mula di bawah' : 'Set start date below'}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleQuickExportComplianceCsv}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#4F46E5] px-3.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 whitespace-nowrap"
            >
              {exportedCsvName ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  {lang === 'bm' ? 'CSV Pematuhan Dimuat Turun' : 'Compliance CSV Downloaded'}
                </>
              ) : (
                <>
                  <FileDown className="h-3.5 w-3.5" />
                  {lang === 'bm'
                    ? 'Eksport CSV Aktiviti & Sentimen'
                    : 'Export Activity & Sentiment CSV'}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Status Banners */}
        {continuity.isProductionReady && openPlayStoreIssues === 0 && (
          <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{pick(UI_COPY.playstore.productionReadyBanner, lang)}</span>
          </div>
        )}

        {continuity.droppedDays.length > 0 && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {pick(UI_COPY.playstore.continuityDropWarn, lang)}{' '}
              <strong className="font-mono">
                {continuity.droppedDays.map((d) => `D${d}`).join(', ')}
              </strong>
            </span>
          </div>
        )}

        {/* Dual 14-Day Progress Bars + 12-Tester Threshold Bar */}
        <div className="mt-5 grid gap-5 border-t border-slate-200 pt-5 lg:grid-cols-3 dark:border-slate-800">
          {/* Bar 1: Continuous 14-Day Streak Progress */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {pick(UI_COPY.playstore.streakBarLabel, lang)}
              </span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                {continuity.longestStreak}/14 ({streakPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full transition-all duration-300 ${
                  continuity.isProductionReady ? 'bg-emerald-600' : 'bg-[#2563EB]'
                }`}
                style={{ width: `${streakPct}%` }}
              />
            </div>
            {/* 14-Segment Visual Strip */}
            <div className="grid grid-cols-14 gap-1 pt-0.5" aria-label="14 day streak segments">
              {effectiveDays.map((d) => {
                const ok = d.completed && d.activeTesterCount >= 12;
                const warn = d.completed && d.activeTesterCount < 12;
                return (
                  <button
                    key={d.dayNumber}
                    type="button"
                    title={`Day ${d.dayNumber}: ${d.activeTesterCount} testers`}
                    onClick={() => setSelectedDay(d.dayNumber)}
                    className={`h-2 rounded-sm transition-opacity hover:opacity-80 ${
                      d.bugReported || warn
                        ? 'bg-red-500'
                        : ok
                          ? 'bg-emerald-500'
                          : d.activeTesterCount >= 12
                            ? 'bg-blue-400'
                            : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                );
              })}
            </div>
            <p className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              {continuity.daysRemaining === 0
                ? lang === 'bm'
                  ? '0 hari berbaki · Syarat 14 hari lengkap'
                  : '0 days left · 14-day streak complete'
                : lang === 'bm'
                  ? `${continuity.daysRemaining} hari lagi untuk buka Production`
                  : `${continuity.daysRemaining} days left to unlock Production`}
            </p>
          </div>

          {/* Bar 2: Calendar Window Elapsed Progress */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {pick(UI_COPY.playstore.calendarBarLabel, lang)}
              </span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                {continuity.calendarDaysElapsed}/14 ({calendarPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full bg-slate-700 transition-all duration-300 dark:bg-slate-300"
                style={{ width: `${calendarPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              <span>{project.playTestStartDate || '—'}</span>
              <span>→</span>
              <span>{continuity.estimatedUnlockDate || '—'}</span>
            </div>
            <p className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              {lang === 'bm'
                ? `${continuity.calendarDaysRemaining} hari kalendar berbaki`
                : `${continuity.calendarDaysRemaining} calendar days remaining`}
            </p>
          </div>

          {/* Bar 3: Live 12-Tester Threshold Progress */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {pick(UI_COPY.playstore.rosterBarLabel, lang)}
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  rosterMeetsMin
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {masterRoster.length}/12 min
              </span>
            </div>
            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full transition-all duration-300 ${
                  rosterHasBuffer
                    ? 'bg-emerald-600'
                    : rosterMeetsMin
                      ? 'bg-[#2563EB]'
                      : 'bg-amber-500'
                }`}
                style={{ width: `${rosterMeetsMin ? rosterTargetPct : rosterMinPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              <span>
                {lang === 'bm' ? `Hari ${selectedDay}:` : `Day ${selectedDay}:`}{' '}
                <strong
                  className={
                    dayMeetsMin
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }
                >
                  {dayActiveCount}/12
                </strong>
              </span>
              <span>
                {lang === 'bm' ? 'Sasaran:' : 'Target:'} {masterRoster.length}/
                {project.playTestTargetTesters}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {rosterHasBuffer
                ? lang === 'bm'
                  ? 'Penampan selamat (15+ penguji) aktif'
                  : 'Safe buffer active (15+ testers)'
                : rosterMeetsMin
                  ? lang === 'bm'
                    ? 'Minimum 12 dipenuhi · syor tambah 3+ sebagai penampan'
                    : '12 minimum met · add 3+ as drop-off buffer'
                  : lang === 'bm'
                    ? `Perlukan ${12 - masterRoster.length} penguji lagi untuk syarat minimum`
                    : `Need ${12 - masterRoster.length} more testers to meet minimum`}
            </p>
          </div>
        </div>

        {/* Configuration Row */}
        <div className="mt-5 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {pick(UI_COPY.playstore.startDate, lang)}
            </label>
            <input
              type="date"
              value={project.playTestStartDate ?? ''}
              onChange={(e) => onUpdateProjectSettings({ playTestStartDate: e.target.value })}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {pick(UI_COPY.playstore.targetTesters, lang)}
            </label>
            <input
              type="number"
              min={12}
              max={100}
              value={project.playTestTargetTesters}
              onChange={(e) => {
                const val = Math.max(12, Math.min(100, Number(e.target.value) || 12));
                onUpdateProjectSettings({ playTestTargetTesters: val });
              }}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-col justify-center">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {pick(UI_COPY.playstore.estimatedUnlock, lang)}
            </span>
            <p className="mt-1 flex items-center gap-1.5 font-mono text-base font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              <Calendar className="h-4 w-4 text-slate-400" />
              {continuity.estimatedUnlockDate ?? '—'}
            </p>
          </div>

          <div className="flex flex-col justify-center">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bm' ? 'Isu Play Store (Ejen 6)' : 'Play Store Policy Issues (Agent 6)'}
            </span>
            <p
              className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                openPlayStoreIssues === 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {openPlayStoreIssues === 0
                ? lang === 'bm'
                  ? '0 Terbuka · Bersih'
                  : '0 Open · Clear'
                : `${openPlayStoreIssues} ${lang === 'bm' ? 'Terbuka' : 'Open'}`}
            </p>
          </div>
        </div>
      </section>

      {/* Section 1B: Visual 14-Day Tester Activity Trend Chart */}
      <PlayStoreActivityChart
        days={effectiveDays}
        selectedDay={selectedDay}
        targetTesters={project.playTestTargetTesters}
        startDate={project.playTestStartDate}
        lang={lang}
        onSelectDay={setSelectedDay}
      />

      {/* Section 2: Live 12-Tester Roster Status Table */}
      <section className="bento-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Users className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
              {pick(UI_COPY.playstore.rosterTitle, lang)}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bm'
                ? `Status langsung setiap penguji merentas 14 hari · Klik status untuk togol Hari ${selectedDay}.`
                : `Live attendance & retention across all 14 days · Toggle opt-in status for Day ${selectedDay}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {masterRoster.length < 12 && (
              <button
                type="button"
                onClick={handleQuickFill12}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-[#2563EB] hover:bg-blue-100 whitespace-nowrap dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-400"
              >
                <UserCheck className="h-3.5 w-3.5" />
                {pick(UI_COPY.playstore.fillSample12, lang)}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowBulkBox((v) => !v)}
              className="h-8 rounded-md border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {lang === 'bm' ? 'Tampal Pukal' : 'Bulk Paste'}
            </button>
            <button
              type="button"
              disabled={masterRoster.length === 0 || syncingAll}
              onClick={handleSyncRosterAllDays}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
            >
              {syncingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {syncingAll
                ? pick(UI_COPY.playstore.syncingAll, lang)
                : pick(UI_COPY.playstore.syncAllDays, lang)}
            </button>
          </div>
        </div>

        {/* Add Single Tester + Search/Filter Toolbar */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex min-w-[240px] flex-1 gap-2">
            <input
              type="text"
              maxLength={40}
              value={testerInput}
              onChange={(e) => setTesterInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTester())}
              placeholder={pick(UI_COPY.playstore.addTester, lang)}
              className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleAddTester}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              {lang === 'bm' ? 'Tambah' : 'Add'}
            </button>
          </div>

          <div className="relative min-w-[190px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
              placeholder={pick(UI_COPY.playstore.rosterSearchPlaceholder, lang)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                { id: 'all', label: lang === 'bm' ? 'Semua' : 'All' },
                { id: 'active_day', label: lang === 'bm' ? `Aktif D${selectedDay}` : `Active D${selectedDay}` },
                { id: 'missing_day', label: lang === 'bm' ? `Tiada D${selectedDay}` : `Missing D${selectedDay}` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRosterFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  rosterFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {showBulkBox && (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <textarea
              rows={3}
              value={bulkInput}
              onChange={(e) => setBulkInput(e.target.value)}
              placeholder={pick(UI_COPY.playstore.bulkPastePlaceholder, lang)}
              className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkBox(false)}
                className="h-8 rounded-md border border-slate-200 px-3 text-xs text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
              >
                {lang === 'bm' ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleBulkAdd}
                className="h-8 rounded-md bg-[#2563EB] px-3 text-xs font-medium text-white hover:bg-blue-700"
              >
                {lang === 'bm' ? 'Masukkan Semua' : 'Import All'}
              </button>
            </div>
          </div>
        )}

        {/* Live Roster Table */}
        {masterRoster.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-300 px-6 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            <p>
              {lang === 'bm'
                ? 'Belum ada penguji dalam senarai induk. Tambah sekurang-kurangnya 12 penguji untuk memulakan kiraan 14 hari Google Play.'
                : 'No testers in the roster yet. Add at least 12 opted-in testers to begin Google Play’s 14-day clock.'}
            </p>
            <button
              type="button"
              onClick={handleQuickFill12}
              className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md bg-[#2563EB] px-3.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <UserCheck className="h-3.5 w-3.5" />
              {pick(UI_COPY.playstore.fillSample12, lang)}
            </button>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <th className="w-10 px-3 py-2.5 font-mono">#</th>
                  <th className="px-3 py-2.5">{lang === 'bm' ? 'Penguji (Opt-In)' : 'Opted-In Tester'}</th>
                  <th className="px-3 py-2.5">
                    {lang === 'bm' ? `Status Hari ${selectedDay}` : `Day ${selectedDay} Status`}
                  </th>
                  <th className="px-3 py-2.5">{lang === 'bm' ? 'Kehadiran 14 Hari' : '14-Day Attendance'}</th>
                  <th className="px-3 py-2.5">{lang === 'bm' ? 'Kesihatan Retensi' : 'Retention Health'}</th>
                  <th className="w-10 px-3 py-2.5 text-right" aria-label="Remove" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredRoster.map((name, idx) => {
                  const checkedOnDay = activeNames.includes(name);
                  const stat = continuity.testerAttendance[name] ?? {
                    name,
                    daysActive: checkedOnDay ? 1 : 0,
                    completedDaysActive: 0,
                    latestDay: checkedOnDay ? selectedDay : 0,
                    status: 'consistent' as const,
                  };
                  const attendancePct = Math.min(100, Math.round((stat.daysActive / 14) * 100));

                  return (
                    <tr
                      key={name}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-3 py-2 font-mono text-slate-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                        {name}
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => handleToggleTesterForDay(name)}
                          className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            checkedOnDay
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                          }`}
                        >
                          {checkedOnDay ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                          {checkedOnDay
                            ? lang === 'bm'
                              ? 'Aktif Opt-In'
                              : 'Active Opt-In'
                            : lang === 'bm'
                              ? 'Tidak Aktif'
                              : 'Missing'}
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className={`h-full ${
                                stat.daysActive >= 14
                                  ? 'bg-emerald-600'
                                  : stat.daysActive >= 7
                                    ? 'bg-[#2563EB]'
                                    : 'bg-slate-400'
                              }`}
                              style={{ width: `${attendancePct}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-400">
                            {stat.daysActive}/14
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`font-medium ${
                            stat.status === 'consistent'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : stat.status === 'at_risk'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {stat.status === 'consistent'
                            ? pick(UI_COPY.playstore.statusConsistent, lang)
                            : stat.status === 'at_risk'
                              ? pick(UI_COPY.playstore.statusAtRisk, lang)
                              : pick(UI_COPY.playstore.statusDropped, lang)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveFromRoster(name)}
                          className="text-slate-400 hover:text-red-600"
                          aria-label={`Remove ${name} from roster`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 2B: Automated Invite Link Generator & Bilingual Tester Outreach Email */}
      <PlayStoreInviteOutreachCard
        key={project.id}
        project={project}
        rosterCount={masterRoster.length}
        estimatedUnlockDate={continuity.estimatedUnlockDate}
        lang={lang}
        onUpdateProjectSettings={onUpdateProjectSettings}
      />

      {/* Section 3: 14-Day Interactive Calendar & Daily Log Editor */}
      <section className="bento-card p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {pick(UI_COPY.playstore.title, lang)}
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'bm'
              ? 'Hijau = Sah (≥12 penguji) · Merah = Jatuh bawah 12 / Pepijat'
              : 'Green = Qualified (≥12 testers) · Red = Below 12 / Bug'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
          {effectiveDays.map((dayRec) => {
            const num = dayRec.dayNumber;
            const qualified = dayRec.completed && dayRec.activeTesterCount >= 12;
            const dropped = dayRec.completed && dayRec.activeTesterCount < 12;
            const isSelected = selectedDay === num;
            const dateStr = dateForDay(num);
            const dayPct = Math.min(100, Math.round((dayRec.activeTesterCount / 12) * 100));

            return (
              <motion.button
                key={num}
                type="button"
                onClick={() => setSelectedDay(num)}
                whileHover={{ y: -2, scale: 1.015 }}
                whileTap={{ scale: 0.975 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition-colors tabular-nums ${
                  isSelected
                    ? 'border-[#2563EB] bg-blue-50 text-[#2563EB] ring-1 ring-blue-500/25 dark:bg-blue-950/60 dark:text-blue-400'
                    : qualified
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : dropped || dayRec.bugReported
                        ? 'border-red-200 bg-red-50/60 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-mono text-xs font-semibold">D{num}</span>
                  <span className="font-mono text-[10px] opacity-80">
                    {dayRec.activeTesterCount}/12
                  </span>
                </div>
                {dateStr && <span className="mt-0.5 text-[10px] opacity-70">{dateStr}</span>}
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                  <motion.div
                    initial={false}
                    animate={{ scaleX: dayPct / 100 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                    className={`h-full w-full origin-left ${
                      dayRec.bugReported || dropped
                        ? 'bg-red-500'
                        : qualified
                          ? 'bg-emerald-600'
                          : 'bg-[#2563EB]'
                    }`}
                  />
                </div>
                <span className="mt-1 text-[10px] font-medium">
                  {dayRec.bugReported
                    ? 'Bug'
                    : qualified
                      ? 'PASS'
                      : dropped
                        ? 'LOW <12'
                        : lang === 'bm'
                          ? 'Belum'
                          : 'Pending'}
                </span>
              </motion.button>
            );
          })}
        </div>

        {/* Selected Day Editor */}
        <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {pick(UI_COPY.playstore.dayLabel, lang)} {selectedDay} / 14
                {dateForDay(selectedDay) && (
                  <span className="ml-2 font-mono text-xs font-normal text-slate-500">
                    ({dateForDay(selectedDay)})
                  </span>
                )}
              </h4>
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  dayMeetsMin
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {activeNames.length}/12 min
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {masterRoster.length > 0 && (
                <button
                  type="button"
                  onClick={handleApplyRosterToDay}
                  className="text-xs font-medium text-[#2563EB] hover:underline"
                >
                  {pick(UI_COPY.playstore.applyToDay, lang)}
                </button>
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={activeDone}
                  onChange={(e) =>
                    setDraftDone((prev) => ({ ...prev, [selectedDay]: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-[#2563EB]"
                />
                {pick(UI_COPY.playstore.markComplete, lang)}
              </label>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>
                  {lang === 'bm'
                    ? `Penguji Opt-In Aktif pada Hari ${selectedDay}`
                    : `Active Opted-In Testers on Day ${selectedDay}`}
                </span>
                <span className="font-mono tabular-nums">
                  {activeNames.length}/{project.playTestTargetTesters}
                </span>
              </div>

              {activeNames.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 p-4 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  {lang === 'bm'
                    ? 'Togol nama penguji dalam jadual Senarai Induk di atas atau klik "Guna pada Hari Dipilih".'
                    : 'Toggle testers in the Live Roster table above or click "Apply to Selected Day".'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {activeNames.map((name) => (
                    <span
                      key={name}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-300"
                    >
                      {name}
                      <button
                        type="button"
                        onClick={() => handleToggleTesterForDay(name)}
                        className="text-slate-400 hover:text-red-500"
                        aria-label={`Remove ${name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="mb-2 block text-xs text-slate-600 dark:text-slate-400">
                {lang === 'bm' ? 'Maklum Balas & Nota Pepijat Harian' : 'Daily Engagement & Bug Notes'}
              </label>
              <textarea
                rows={4}
                maxLength={1000}
                value={activeFeedback}
                onChange={(e) =>
                  setDraftFeedback((prev) => ({ ...prev, [selectedDay]: e.target.value }))
                }
                placeholder={pick(UI_COPY.playstore.feedbackPlaceholder, lang)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleSendBug}
              disabled={saving || !activeFeedback.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
            >
              <Bug className="h-3.5 w-3.5" />
              {pick(UI_COPY.playstore.logBugToQc, lang)}
            </button>

            <button
              type="button"
              onClick={handleSaveCurrentDay}
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {pick(UI_COPY.playstore.saveDay, lang)}
            </button>
          </div>

          {bugFeedback && (
            <div className="mt-3 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <span>{pick(UI_COPY.playstore.bugLogged, lang)}</span>
            </div>
          )}
        </div>
      </section>

      {/* Section 3B: Tester Feedback Log & AI Sentiment Analysis Dashboard */}
      <PlayStoreFeedbackSentiment
        key={project.id}
        project={project}
        days={effectiveDays}
        feedbackEntries={feedbackEntries}
        rosterNames={masterRoster}
        selectedDay={selectedDay}
        lang={lang}
        onAddFeedback={onAddFeedback}
        onToggleResolved={onToggleFeedbackResolved}
        onDeleteFeedback={onDeleteFeedback}
        onEscalateToQc={onReportBugToQc}
      />

      {/* Section 4: Play Store Production Readiness & Questionnaire Export */}
      <section className="bento-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {pick(UI_COPY.playstore.questionnaireTitle, lang)}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {copiedSummary ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                {pick(UI_COPY.video.copied, lang)}
              </>
            ) : (
              <>
                <ClipboardCopy className="h-3.5 w-3.5" />
                {pick(UI_COPY.playstore.copyReport, lang)}
              </>
            )}
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
          <span>
            {lang === 'bm'
              ? 'Salin ringkasan di bawah untuk menjawab borang permohonan akses Production di Google Play Console selepas 14 hari.'
              : 'Copy this summary to complete the Google Play Console Production access questionnaire after Day 14.'}
          </span>
        </div>

        <pre className="mt-4 overflow-x-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
          {questionnaireReport}
        </pre>
      </section>

      {/* Ejen 6 · Audit Pematuhan Google Play Store (Dipindahkan khas ke Tab Google Play) */}
      <section className="bento-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'bm'
                  ? 'Ejen 8 (Terakhir) · Ujian Pematuhan Google Play Store'
                  : 'Agent 8 (Final) · Google Play Store Compliance Audit'}
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bm'
                ? 'Semak Dasar Privasi, Padam Akaun, Data Safety, dan kesediaan ujian tertutup 12 penguji × 14 hari khas di sini.'
                : 'Audit Privacy Policy, Account Deletion, Data Safety, and 12-tester × 14-day closed testing readiness right here.'}
            </p>
          </div>
          {onRunPlayStoreAudit && (
            <button
              type="button"
              disabled={auditingPlayStore}
              onClick={() => void onRunPlayStoreAudit()}
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${auditingPlayStore ? 'animate-spin' : ''}`} />
              {auditingPlayStore
                ? lang === 'bm'
                  ? 'Sedang Uji Ejen 8...'
                  : 'Running Agent 8...'
                : lang === 'bm'
                  ? 'Jalankan Ujian Ejen 8 (Google Play)'
                  : 'Run Agent 8 (Google Play Audit)'}
            </button>
          )}
        </div>

        {(() => {
          const playItems = qcItems.filter((i) => i.layer === 'playstore' && i.status !== 'fixed');
          if (playItems.length === 0) {
            return (
              <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {lang === 'bm'
                    ? '0 isu terbuka Ejen 8! Pematuhan Google Play anda bersih — teruskan pengumpulan 12 penguji × 14 hari di atas.'
                    : '0 open Agent 8 issues! Google Play compliance is clean — continue your 12-tester × 14-day tracking above.'}
                </span>
              </div>
            );
          }
          return (
            <div className="mt-4 space-y-2.5">
              {playItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'bm' ? item.titleBm : item.titleEn}
                    </p>
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      {item.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {lang === 'bm' ? item.findingBm : item.findingEn}
                  </p>
                  <p className="mt-1.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                    {lang === 'bm' ? 'Cara Betulkan: ' : 'How to Fix: '}
                    {lang === 'bm' ? item.fixStepsBm : item.fixStepsEn}
                  </p>

                  {/* Butang Auto-Baiki Terus Ke GitHub + Tanda Selesai terus dalam Tab 2 Google Play */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={playFixLoadingId === item.id || playFixCommittingId === item.id}
                      onClick={() => void handlePlayStoreFixPreview(item)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {playFixLoadingId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Search className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {playFixLoadingId === item.id
                          ? 'Menyemak GitHub...'
                          : '⚡ Peringkat 1: Semak & Sedia Pembetulan'}
                      </span>
                    </button>

                    {onMarkPlayStoreQcFixed && (
                      <button
                        type="button"
                        onClick={() =>
                          void onMarkPlayStoreQcFixed(item.id, 'Disahkan selesai secara manual di Tab 2 Google Play.')
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Tanda Selesai</span>
                      </button>
                    )}
                  </div>

                  {playFixErrors[item.id] && (
                    <p className="mt-2 text-[11px] font-medium text-red-600 dark:text-red-400">
                      ⚠️ {playFixErrors[item.id]}
                    </p>
                  )}

                  {playFixPreviews[item.id] && (
                    <div className="mt-2.5 space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                          ✅ Fail: {playFixPreviews[item.id].filePath}
                        </span>
                        <button
                          type="button"
                          disabled={playFixCommittingId === item.id}
                          onClick={() => void handlePlayStoreFixCommit(item)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {playFixCommittingId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {playFixCommittingId === item.id
                              ? 'Menghantar...'
                              : '🚀 Hantar Pembetulan Ke GitHub'}
                          </span>
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-700 dark:text-slate-300">
                        {playFixPreviews[item.id].summaryBm}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })()}
      </section>
    </div>
  );
}
