'use client';

import React, { useState } from 'react';
import { Check, Copy, Download, Film, FolderArchive, ImageIcon, Mic, Music, Trash2 } from 'lucide-react';
import { ProjectRecord, UiLang } from '@/lib/types';
import { triggerDownload } from '@/lib/mediaClient';
import { RestoredArchivedVideo } from '@/lib/mediaVault';
import { PanelMediaAsset } from './ImageStudioView';

interface AssetVaultRackProps {
  project: ProjectRecord;
  panelMedia: Record<number, PanelMediaAsset>;
  bgmUrl?: string | null;
  ttsBmUrl?: string | null;
  finalVideoUrl?: string | null;
  finalVideoResolution?: '720p' | '1080p';
  videoArchive?: RestoredArchivedVideo[];
  lang: UiLang;
  onClearVault: () => Promise<void>;
}

export function AssetVaultRack({
  project,
  panelMedia,
  bgmUrl,
  ttsBmUrl,
  finalVideoUrl,
  finalVideoResolution,
  videoArchive = [],
  lang,
  onClearVault,
}: AssetVaultRackProps) {
  const [copied, setCopied] = useState(false);
  const slug = (project.appName || 'projek-fz').toLowerCase().replace(/[^a-z0-9]+/g, '-');

  const imgCount = [1, 2, 3, 4].filter((n) => Boolean(panelMedia[n]?.dataUrl)).length;
  const vidCount = [1, 2, 3, 4].filter((n) => Boolean(panelMedia[n]?.videoUrl)).length;

  const captionBlock = [
    project.tiktokPack?.captionBm || '',
    project.tiktokPack?.hashtags || '',
  ]
    .filter(Boolean)
    .join('\n\n');

  function handleCopyCaption() {
    if (!captionBlock) return;
    navigator.clipboard?.writeText(captionBlock);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <FolderArchive className="h-3 w-3" />
            {lang === 'bm' ? 'PETI HASIL RAPI · TERSIMPAN AUTOMATIK' : 'PROJECT ASSET VAULT · AUTO-SAVED'}
          </span>
          <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
            {project.appName || 'Projek Bersama FZ'} — {lang === 'bm' ? 'Semua Aset Siap Muat Turun' : 'All Ready Assets'}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {lang === 'bm'
              ? `Disimpan automatik dalam pelayar (tidak hilang bila refresh): ${imgCount}/4 Imej · ${vidCount}/4 Klip · ${ttsBmUrl ? 'Suara BM ✓' : 'Suara —'} · ${bgmUrl ? 'Muzik ✓' : 'Muzik —'}`
              : `Auto-persisted locally across reloads: ${imgCount}/4 Images · ${vidCount}/4 Clips · ${ttsBmUrl ? 'Voice ✓' : 'Voice —'} · ${bgmUrl ? 'Music ✓' : 'Music —'}`}
          </p>
        </div>

        <button
          type="button"
          onClick={onClearVault}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 text-[11px] font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{lang === 'bm' ? 'Kosongkan Cache Projek' : 'Clear Project Cache'}</span>
        </button>
      </div>

      {/* Sejarah Arkib Video Siap Mengikut Tarikh (Video #1, #2, #3 — tidak menimpa video lama) */}
      {videoArchive.length > 0 && (
        <div className="mt-4 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
              📅 {lang === 'bm' ? `Arkib Video Tersimpan (${videoArchive.length} fail — ikut tarikh)` : `Saved Video Archive (${videoArchive.length} files — by date)`}
            </p>
            <span className="text-[11px] text-emerald-700/90 dark:text-emerald-400">
              {lang === 'bm' ? 'Auto-simpan setiap eksport · Sedia pindah ke Google Drive selepas 24 jam' : 'Auto-saved per export · Ready for Google Drive after 24h'}
            </span>
          </div>
          <div className="mt-3 flex flex-nowrap gap-3 overflow-x-auto pb-1">
            {videoArchive.map((vid) => (
              <div
                key={vid.id}
                className="w-[220px] shrink-0 rounded-lg border border-emerald-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{vid.dateStr}</span>
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {vid.resolution}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {vid.label}
                </p>
                <video
                  src={vid.url}
                  controls
                  playsInline
                  className="mt-2 aspect-video w-full rounded bg-black object-contain"
                />
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      vid.url,
                      `${slug}-${vid.dateStr}-${vid.label.replace(/[^a-zA-Z0-9]+/g, '_')}-${vid.resolution}.mp4`
                    )
                  }
                  className="mt-2 inline-flex h-7 w-full items-center justify-center gap-1 rounded bg-emerald-600 text-[11px] font-semibold text-white hover:bg-emerald-700"
                >
                  <Download className="h-3 w-3" />
                  <span>{lang === 'bm' ? 'Muat Turun' : 'Download'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Video Akhir */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Film className="h-4 w-4 text-emerald-600" />
            <span>Video Akhir ({finalVideoResolution || '720p'})</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {finalVideoUrl ? 'Lengkap suara, muzik, kapsyen & logo' : 'Tekan Eksport 1 Video di atas'}
          </p>
          {finalVideoUrl && (
            <button
              type="button"
              onClick={() =>
                triggerDownload(finalVideoUrl, `${slug}-video-lengkap-${finalVideoResolution || '720p'}.mp4`)
              }
              className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 text-[11px] font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Muat Turun MP4</span>
            </button>
          )}
        </div>

        {/* 4 Imej Babak */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <ImageIcon className="h-4 w-4 text-[#2563EB]" />
            <span>4 Imej Babak ({imgCount}/4)</span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {([1, 2, 3, 4] as const).map((n) => (
              <button
                key={n}
                type="button"
                disabled={!panelMedia[n]?.dataUrl}
                onClick={() =>
                  panelMedia[n]?.dataUrl &&
                  triggerDownload(panelMedia[n].dataUrl, `${slug}-imej-${n}.png`)
                }
                className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Imej {n}
              </button>
            ))}
          </div>
        </div>

        {/* Suara & Muzik */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Music className="h-4 w-4 text-amber-600" />
            <span>Suara &amp; Muzik</span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={!ttsBmUrl}
              onClick={() => ttsBmUrl && triggerDownload(ttsBmUrl, `${slug}-suara-bm.wav`)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <Mic className="h-3 w-3" /> Suara BM
            </button>
            <button
              type="button"
              disabled={!bgmUrl}
              onClick={() => bgmUrl && triggerDownload(bgmUrl, `${slug}-muzik-latar.mp3`)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <Music className="h-3 w-3" /> Muzik
            </button>
          </div>
        </div>

        {/* Kapsyen & Hashtag TikTok */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Copy className="h-4 w-4 text-violet-600" />
            <span>Kapsyen &amp; Hashtag</span>
          </div>
          <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
            {captionBlock || 'Jana skrip 4 babak dahulu untuk kapsyen TikTok automatik.'}
          </p>
          {captionBlock && (
            <button
              type="button"
              onClick={handleCopyCaption}
              className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Disalin!' : 'Salin Kapsyen + Hashtag'}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
