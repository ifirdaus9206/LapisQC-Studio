import {
  computeFeedbackSentimentMetrics,
  computePlayStoreContinuity,
  formatIssueTimestamp,
  PlayTestDayRecord,
  ProjectRecord,
  SentimentDigestReport,
  TesterFeedbackRecord,
} from './types';

function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  // Normalize embedded newlines to spaces/pipes cleanly while preserving readability
  str = str.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Neutralize spreadsheet formula injection characters (=, +, -, @, tab)
  if (/^[=+\-@\t]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells: unknown[]): string {
  return cells.map(escapeCsvCell).join(',');
}

export interface PlayStoreComplianceCsvInput {
  project: ProjectRecord;
  days: PlayTestDayRecord[];
  feedbackEntries: TesterFeedbackRecord[];
  rosterNames: string[];
  digest?: SentimentDigestReport | null;
}

export function buildPlayStoreComplianceCsv({
  project,
  days,
  feedbackEntries,
  rosterNames,
  digest,
}: PlayStoreComplianceCsvInput): string {
  const continuity = computePlayStoreContinuity(days, project.playTestStartDate);
  const metrics = computeFeedbackSentimentMetrics(feedbackEntries);
  const exportedIso = new Date().toISOString();

  const lines: string[] = [];

  // Section 1: Google Play Closed Testing Compliance Summary
  lines.push(csvRow(['SECTION 1: GOOGLE PLAY CLOSED TESTING COMPLIANCE SUMMARY']));
  lines.push(csvRow(['Field', 'Value']));
  lines.push(csvRow(['App Name', project.appName || project.targetUrl || 'Untitled App']));
  lines.push(csvRow(['Android Package ID', project.androidPackageName || 'Not set']));
  lines.push(csvRow(['Target URL', project.targetUrl || 'Not set']));
  lines.push(csvRow(['Main Domain', project.targetDomain || 'Not set']));
  lines.push(csvRow(['Closed Testing Start Date', project.playTestStartDate || 'Not set']));
  lines.push(csvRow(['Estimated Production Unlock Date', continuity.estimatedUnlockDate || 'TBD']));
  lines.push(csvRow(['Opted-In Master Roster Size', rosterNames.length]));
  lines.push(csvRow(['Target Tester Buffer', project.playTestTargetTesters]));
  lines.push(csvRow(['Google Play Minimum Testers', 12]));
  lines.push(csvRow(['Continuous Qualifying Days (>=12 Testers)', `${continuity.longestStreak}/14`]));
  lines.push(csvRow(['Total Qualifying Days Logged', `${continuity.qualifyingDays}/14`]));
  lines.push(
    csvRow([
      'Production Access Readiness',
      continuity.isProductionReady ? 'READY (14/14 consecutive days met)' : `IN PROGRESS (${continuity.daysRemaining} days remaining)`,
    ])
  );
  lines.push(csvRow(['Report Generated (UTC)', exportedIso]));
  lines.push('');

  // Section 2: Tester Feedback & Sentiment Analytics Summary
  lines.push(csvRow(['SECTION 2: TESTER FEEDBACK & SENTIMENT ANALYTICS SUMMARY']));
  lines.push(csvRow(['Metric', 'Value', 'Notes']));
  lines.push(csvRow(['Total Feedback Entries', metrics.total, 'All logged tester comments']));
  lines.push(csvRow(['Average Sentiment Score (0-100)', metrics.total > 0 ? metrics.avgSentimentScore : 'N/A', 'Healthy target >= 65']));
  lines.push(csvRow(['Positive Feedback', `${metrics.positiveCount} (${metrics.positivePct}%)`, 'Score >= 65']));
  lines.push(csvRow(['Neutral Feedback', `${metrics.neutralCount} (${metrics.neutralPct}%)`, 'Score 41-64']));
  lines.push(csvRow(['Negative Feedback', `${metrics.negativeCount} (${metrics.negativePct}%)`, 'Score <= 40']));
  lines.push(csvRow(['Average Star Rating (1-5)', metrics.total > 0 ? metrics.avgRating.toFixed(1) : 'N/A', 'Healthy target >= 4.2']));
  lines.push(csvRow(['Resolved Action Items', metrics.resolvedCount, `${metrics.unresolvedCount} remaining open`]));
  lines.push(
    csvRow([
      'Category Counts',
      `Bug: ${metrics.byCategory.bug} | UX: ${metrics.byCategory.ux} | Performance: ${metrics.byCategory.performance} | Feature: ${metrics.byCategory.feature} | Praise: ${metrics.byCategory.praise}`,
      '',
    ])
  );
  lines.push(
    csvRow([
      'Top Recurring Themes',
      metrics.topThemes.map((t) => `${t.theme} (${t.count})`).join('; ') || 'None yet',
      '',
    ])
  );
  if (digest) {
    lines.push(csvRow(['AI Release Readiness Verdict', digest.readinessVerdict.toUpperCase(), '']));
    lines.push(csvRow(['AI Executive Summary (EN)', digest.overallSummaryEn, '']));
    lines.push(csvRow(['AI Executive Summary (BM)', digest.overallSummaryBm, '']));
    lines.push(csvRow(['Play Console Questionnaire Draft (EN)', digest.questionnaireDraftEn, '']));
    lines.push(csvRow(['Play Console Questionnaire Draft (BM)', digest.questionnaireDraftBm, '']));
  }
  lines.push('');

  // Section 3: 14-Day Daily Activity & Sentiment Compliance Log
  lines.push(csvRow(['SECTION 3: 14-DAY DAILY ACTIVITY & SENTIMENT COMPLIANCE LOG']));
  lines.push(
    csvRow([
      'Day',
      'Active Testers',
      'Meets 12-Tester Min',
      'Day Verified Complete',
      'Bug Flagged',
      'Feedback Logs Count',
      'Avg Daily Sentiment (0-100)',
      'Active Tester Names',
      'Daily Log Notes',
    ])
  );

  const dayMap = new Map<number, PlayTestDayRecord>();
  for (const d of days) dayMap.set(d.dayNumber, d);

  for (let dayNum = 1; dayNum <= 14; dayNum++) {
    const rec = dayMap.get(dayNum);
    const trend = metrics.dailyTrend[dayNum - 1];
    const count = rec?.activeTesterCount ?? 0;
    const namesJoined = Array.isArray(rec?.testerNames) ? rec.testerNames.join('; ') : '';
    lines.push(
      csvRow([
        `Day ${dayNum}`,
        count,
        count >= 12 ? 'YES' : 'NO',
        rec?.completed ? 'YES' : 'NO',
        rec?.bugReported ? 'YES' : 'NO',
        trend?.count ?? 0,
        trend?.avgScore !== null && trend?.avgScore !== undefined ? trend.avgScore : '—',
        namesJoined,
        rec?.feedbackSummary ?? '',
      ])
    );
  }
  lines.push('');

  // Section 3B: Per-Tester Attendance & Activity Continuity Matrix
  lines.push(csvRow(['SECTION 3B: PER-TESTER ATTENDANCE & ACTIVITY CONTINUITY MATRIX']));
  lines.push(
    csvRow([
      'Tester Name',
      'Total Days Active',
      'Verified Completed Days',
      'Latest Active Day',
      'Attendance Status',
    ])
  );
  const allNames = Array.from(new Set([...rosterNames, ...continuity.uniqueTesters]));
  for (const name of allNames) {
    const stat = continuity.testerAttendance[name];
    lines.push(
      csvRow([
        name,
        stat?.daysActive ?? 0,
        stat?.completedDaysActive ?? 0,
        stat?.latestDay ? `Day ${stat.latestDay}` : '—',
        (stat?.status ?? 'dropped').toUpperCase(),
      ])
    );
  }
  lines.push('');

  // Section 4: Detailed Tester Feedback & Sentiment Register
  lines.push(csvRow(['SECTION 4: DETAILED TESTER FEEDBACK & SENTIMENT REGISTER']));
  lines.push(
    csvRow([
      'Feedback ID',
      'Day',
      'Logged Timestamp',
      'Tester Name',
      'Android Device',
      'Category',
      'Rating (1-5)',
      'Sentiment',
      'Sentiment Score (0-100)',
      'Resolution Status',
      'Themes',
      'Tester Comment',
      'AI Summary (BM)',
      'AI Summary (EN)',
      'Recommended Action (BM)',
      'Recommended Action (EN)',
    ])
  );

  const sortedEntries = [...feedbackEntries].sort((a, b) => a.dayNumber - b.dayNumber);
  for (const entry of sortedEntries) {
    lines.push(
      csvRow([
        entry.id,
        `Day ${entry.dayNumber}`,
        formatIssueTimestamp(entry.createdAt, 'iso'),
        entry.testerName,
        entry.deviceInfo || 'Android',
        entry.category,
        entry.rating,
        String(entry.sentiment ?? 'neutral').toUpperCase(),
        entry.sentimentScore,
        entry.resolved ? 'RESOLVED' : 'OPEN',
        (entry.themes ?? []).join('; '),
        entry.comment,
        entry.aiSummaryBm,
        entry.aiSummaryEn,
        entry.actionItemBm,
        entry.actionItemEn,
      ])
    );
  }

  // UTF-8 BOM ensures Excel & Google Sheets display bilingual text & symbols cleanly
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadPlayStoreComplianceCsv(input: PlayStoreComplianceCsvInput): string {
  const csvContent = buildPlayStoreComplianceCsv(input);
  const slug = (input.project.appName || input.project.androidPackageName || 'app')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'app';
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `lapisqc-playstore-compliance-${slug}-${dateStamp}.csv`;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export function downloadPlayStoreComplianceJson(input: PlayStoreComplianceCsvInput): string {
  const continuity = computePlayStoreContinuity(input.days, input.project.playTestStartDate);
  const metrics = computeFeedbackSentimentMetrics(input.feedbackEntries);
  const reportPayload = {
    generatedAtUtc: new Date().toISOString(),
    project: input.project,
    complianceSummary: continuity,
    sentimentMetrics: metrics,
    dailyActivityLogs: input.days,
    testerAttendanceMatrix: continuity.testerAttendance,
    feedbackEntries: input.feedbackEntries,
    aiDigest: input.digest ?? null,
  };
  const jsonStr = JSON.stringify(reportPayload, null, 2);
  const slug = (input.project.appName || input.project.androidPackageName || 'app')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'app';
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `lapisqc-playstore-compliance-${slug}-${dateStamp}.json`;

  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
