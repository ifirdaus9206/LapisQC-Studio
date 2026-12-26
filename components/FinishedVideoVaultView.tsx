'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CloudUpload,
  Download,
  Film,
  FolderArchive,
  PlusCircle,
  Trash2,
} from 'lucide-react';
import { ProjectRecord, UiLang } from '@/lib/types';
import { triggerDownload } from '@/lib/mediaClient';
import { RestoredArchivedVideo } from '@/lib/mediaVault';

interface FinishedVideoVaultViewProps {
  project: ProjectRecord;
  videoArchive: RestoredArchivedVideo[];
  lang: UiLang;
  onStartFreshVideo: () => Promise<void>;
  onGoToVideoEditor: () => void;
  onDeleteArchivedVideo?: (archiveId: string) => Promise<void>;
}

function formatRemainingTo24h(createdAt: number, nowMs: number): { ready: boolean; label: string } {
  const targetMs = createdAt + 24 * 60 * 60 * 1000;
  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return { ready: true, label: 'Sedia Auto-Hantar ke Google Drive (≥ 24 jam)' };
  }
  const hrs = Math.floor(diff / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return { ready: false, label: `${hrs}j ${mins}m lagi → Google Drive` };
}

export function FinishedVideoVaultView({
  project,
  videoArchive,
  lang,
  onStartFreshVideo,
  onGoToVideoEditor,
  onDeleteArchivedVideo,
}: FinishedVideoVaultViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [resetting, setResetting] = useState(false);
  const slug = (project.appName || 'projek-fz').toLowerCase().replace(/[^a-z0-9]+/g, '-');

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  async function handleStartNew() {
    setResetting(true);
    try {
      await onStartFreshVideo();
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header Simpanan Video Berasingan */}
      <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm dark:border-emerald-900/60 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <FolderArchive className="h-3.5 w-3.5" />
              {lang === 'bm'
                ? 'SIMPANAN VIDEO SIAP BERASINGAN · 24 JAM → GOOGLE DRIVE'
                : 'SEPARATE FINISHED VIDEO VAULT · 24H → GOOGLE DRIVE'}
            </span>
            <h2 className="mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100">
              {project.appName || 'Projek Bersama FZ'} —{' '}
              {lang === 'bm'
                ? `Video Siap (${videoArchive.length} Fail Tersimpan)`
                : `Finished Videos (${videoArchive.length} Saved)`}
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {lang === 'bm'
                ? 'Setiap video yang siap dieksport dipindahkan ke sini secara automatik (Video #1, #2, #3 ikut tarikh) supaya TIDAK BERCAMPUR dengan video baharu yang hendak anda bina. Selepas 24 jam, fail sedia dipindahkan ke folder projek Google Drive anda.'
                : 'Every exported video is stored separately here (Video #1, #2, #3 by date) so it never mixes with your next new video. After 24 hours, files are flagged ready for Google Drive archival.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleStartNew()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#4F46E5] px-4 text-xs font-bold text-white shadow hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
            >
              <PlusCircle className="h-4 w-4" />
              <span>
                {resetting
                  ? 'Membersihkan Meja Kerja...'
                  : '✨ Mula Video Baharu (Jangan Campur Video Lama)'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Senarai Video Siap (Video #1, #2, #3...) */}
      {videoArchive.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <Film className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
            {lang === 'bm' ? 'Belum ada video siap disimpan di sini' : 'No finished videos archived yet'}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            {lang === 'bm'
              ? 'Buka Tab 4 (Editor Video) dan tekan "Eksport 1 Video" — video siap anda akan terus masuk ke sini sebagai Video #1.'
              : 'Open Tab 4 (Video Editor) and tap "Export 1 Video" — your finished video will appear here as Video #1.'}
          </p>
          <button
            type="button"
            onClick={onGoToVideoEditor}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <Film className="h-3.5 w-3.5" />
            <span>Buka Tab 4 (Editor Video)</span>
          </button>
        </section>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videoArchive.map((vid, idx) => {
            const driveStatus = formatRemainingTo24h(vid.createdAt, nowMs);
            const displayNum = videoArchive.length - idx;
            return (
              <div
                key={vid.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                  <div>
                    <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      VIDEO #{displayNum} · {vid.dateStr}
                    </span>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{vid.label}</p>
                  </div>
                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {vid.resolution}
                  </span>
                </div>

                <div className="bg-black">
                  <video
                    src={vid.url}
                    controls
                    playsInline
                    className="aspect-[9/16] max-h-[340px] w-full object-contain"
                  />
                </div>

                <div className="space-y-2.5 p-3.5">
                  <div
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                      driveStatus.ready
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                    }`}
                  >
                    {driveStatus.ready ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">{driveStatus.label}</span>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          vid.url,
                          `${slug}-video-${displayNum}-${vid.dateStr}-${vid.resolution}.mp4`
                        )
                      }
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Muat Turun MP4</span>
                    </button>
                    <a
                      href="https://drive.google.com/drive/my-drive"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <CloudUpload className="h-3.5 w-3.5 text-[#2563EB]" />
                      <span>Drive</span>
                    </a>
                    {onDeleteArchivedVideo && (
                      <button
                        type="button"
                        onClick={() => void onDeleteArchivedVideo(vid.id)}
                        aria-label="Padam video ini"
                        title="Padam video yang tak jadi"
                        className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-bold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Padam</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
