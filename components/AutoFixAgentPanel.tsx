'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GitCommit,
  Loader2,
  RefreshCw,
  Rocket,
  Search,
  Sparkles,
} from 'lucide-react';
import { ProjectRecord, QcItemRecord, UiLang } from '@/lib/types';

interface AutoFixAgentPanelProps {
  project: ProjectRecord;
  qcItems: QcItemRecord[];
  auditing?: boolean;
  lang: UiLang;
  onRerunAudit: () => Promise<void>;
}

interface PreviewPatch {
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

export function AutoFixAgentPanel({
  project,
  qcItems,
  auditing = false,
  lang,
  onRerunAudit,
}: AutoFixAgentPanelProps) {
  const openItems = useMemo(() => qcItems.filter((i) => i.status !== 'fixed'), [qcItems]);
  const defaultRepo = useMemo(
    () => guessGithubRepo(project.targetDomain || project.targetUrl || ''),
    [project.targetDomain, project.targetUrl]
  );

  const [repo, setRepo] = useState(defaultRepo);
  const [branch, setBranch] = useState('main');
  const [selectedIssueId, setSelectedIssueId] = useState<string>(openItems[0]?.id || 'custom');
  const [filePath, setFilePath] = useState('next.config.ts');
  const [customNotes, setCustomNotes] = useState('');

  const [loadingPreview, setLoadingPreview] = useState(false);
  const [preview, setPreview] = useState<PreviewPatch | null>(null);
  const [committing, setCommitting] = useState(false);
  const [rerunning, setRerunning] = useState(false);
  const [commitResult, setCommitResult] = useState<{ commitSha: string; commitUrl: string } | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedIssue = openItems.find((i) => i.id === selectedIssueId) ?? null;

  async function handleStage1Preview() {
    setLoadingPreview(true);
    setErrorMsg(null);
    setPreview(null);
    setCommitResult(null);

    const issueTitle = selectedIssue
      ? selectedIssue.titleBm || selectedIssue.titleEn
      : customNotes.trim() || 'Pembetulan QC Umum';
    const fixInstructions = selectedIssue
      ? `${selectedIssue.findingBm}\nLangkah: ${selectedIssue.fixStepsBm}\n${customNotes}`.trim()
      : customNotes.trim() || 'Baiki isu keselamatan & prestasi mengikut piawaian terbaik.';

    try {
      const res = await fetch('/api/audit/auto-fix-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'preview',
          repo: repo.trim(),
          branch: branch.trim() || 'main',
          filePath: filePath.trim(),
          issueTitle,
          fixInstructions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menjana pratonton pembetulan.');
      setPreview(data as PreviewPatch);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyemak fail GitHub.');
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleStage3Commit() {
    if (!preview) return;
    setCommitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/audit/auto-fix-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'commit',
          repo: repo.trim(),
          branch: branch.trim() || 'main',
          filePath: preview.filePath,
          findExact: preview.findExact,
          replaceWith: preview.replaceWith,
          commitMessage: preview.commitMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghantar komit ke GitHub.');
      setCommitResult({ commitSha: data.commitSha, commitUrl: data.commitUrl });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghantar ke GitHub.');
    } finally {
      setCommitting(false);
    }
  }

  return (
    <section className="rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50/60 via-white to-emerald-50/40 p-5 sm:p-6 dark:border-indigo-900/60 dark:from-indigo-950/30 dark:via-slate-900 dark:to-emerald-950/20">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
            <Sparkles className="h-3 w-3" />
            {lang === 'bm'
              ? '⚡ AUTO-BAIKI EJEN KE GITHUB (BERPERINGKAT 1 → 2 → 3)'
              : '⚡ AUTO-FIX AGENT TO GITHUB (STAGED 1 → 2 → 3)'}
          </span>
          <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-slate-100">
            {lang === 'bm'
              ? 'Semak Dulu Perubahan Kod, Kemudian Tekan 1 Butang Terus Hantar Ke GitHub'
              : 'Review Code Patch First, Then Push to GitHub in 1 Click'}
          </h3>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            {lang === 'bm'
              ? 'Peringkat 1: Ejen baca fail sebenar & cadang baiki → Peringkat 2: Anda semak Sebelum & Selepas → Peringkat 3: Tekan Hantar Ke GitHub (auto-deploy Vercel) & Audit Semula.'
              : 'Stage 1: Agent reads live repo file & drafts patch → Stage 2: You review Before & After → Stage 3: Push to GitHub & Re-Audit.'}
          </p>
        </div>
      </div>

      {/* PERINGKAT 1: Pilih Repositori, Isu & Fail Sasaran */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Repositori GitHub
          </label>
          <input
            type="text"
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
            placeholder="ifirdaus9206/morning-glow-ai"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Fail Sasaran (cth: next.config.ts)
          </label>
          <input
            type="text"
            value={filePath}
            onChange={(e) => setFilePath(e.target.value)}
            placeholder="components/SinarPagiApp.tsx"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Cawangan (Branch)
          </label>
          <input
            type="text"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Pilih Isu QC Untuk Dibaiki ({openItems.length} terbuka)
          </label>
          <select
            value={selectedIssueId}
            onChange={(e) => setSelectedIssueId(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {openItems.map((item) => (
              <option key={item.id} value={item.id}>
                [{item.severity.toUpperCase()}] {item.titleBm || item.titleEn}
              </option>
            ))}
            <option value="custom">✏️ Arahan Baiki Tersuai (Tulis Sendiri)</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Nota Tambahan / Arahan Khusus (Pilihan)
          </label>
          <input
            type="text"
            value={customNotes}
            onChange={(e) => setCustomNotes(e.target.value)}
            placeholder="cth: Buang tanda titik bertindih berganda atau kemas kontras teks..."
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={loadingPreview || !repo.trim() || !filePath.trim()}
          onClick={handleStage1Preview}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
        >
          {loadingPreview ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          <span>
            {loadingPreview
              ? 'Peringkat 1: Membaca Fail & Menyedia Pembetulan...'
              : 'Peringkat 1: Semak & Sediakan Pembetulan'}
          </span>
        </button>
      </div>

      {errorMsg && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* PERINGKAT 2: Semakan Sebelum & Selepas + Butang Hantar Ke GitHub (Peringkat 3) */}
      {preview && (
        <div className="mt-4 space-y-3 rounded-xl border border-indigo-200 bg-white p-4 dark:border-indigo-800/60 dark:bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="rounded bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                PERINGKAT 2 · SEMAK DAHULU SEBELUM HANTAR
              </span>
              <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                {preview.summaryBm}
              </p>
              <p className="font-mono text-[11px] text-slate-500">
                Fail: {preview.filePath} · Komit: {preview.commitMessage}
              </p>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-red-200 bg-red-50/50 p-3 dark:border-red-900/40 dark:bg-red-950/20">
              <p className="mb-1.5 text-[11px] font-bold text-red-700 dark:text-red-300">
                Sebelum (Kod Asal Di GitHub)
              </p>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-slate-800 dark:text-slate-200">
                {preview.findExact}
              </pre>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
              <p className="mb-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                Selepas (Kod Baharu Yang Dibaiki)
              </p>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-slate-800 dark:text-slate-200">
                {preview.replaceWith}
              </pre>
            </div>
          </div>

          {/* PERINGKAT 3: Sahkan & Hantar Terus Ke GitHub */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={committing || Boolean(commitResult)}
              onClick={handleStage3Commit}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
            >
              {committing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Rocket className="h-4 w-4" />
              )}
              <span>
                {committing
                  ? 'Menghantar Komit Ke GitHub...'
                  : commitResult
                    ? `✓ Sudah Dihantar (${commitResult.commitSha})`
                    : 'Peringkat 3: Sahkan & Hantar Terus Ke GitHub'}
              </span>
            </button>

            {commitResult && (
              <>
                <a
                  href={commitResult.commitUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <GitCommit className="h-4 w-4 text-emerald-600" />
                  <span>Lihat Komit ({commitResult.commitSha})</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  disabled={auditing || rerunning}
                  onClick={async () => {
                    setRerunning(true);
                    if (typeof window !== 'undefined') {
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                    try {
                      await onRerunAudit();
                    } finally {
                      setRerunning(false);
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 ${auditing || rerunning ? 'animate-spin' : ''}`} />
                  <span>
                    {auditing || rerunning
                      ? 'Sedang Audit Semula...'
                      : 'Jalankan Audit Semula'}
                  </span>
                </button>
              </>
            )}
          </div>

          {commitResult && (
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                Berjaya dihantar ke GitHub ({commitResult.commitSha})! Vercel sedang membina semula secara automatik (~30 saat), kemudian tekan &ldquo;Jalankan Audit Semula&rdquo;.
              </span>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
