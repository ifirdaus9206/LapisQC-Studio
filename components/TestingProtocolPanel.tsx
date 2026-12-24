'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Globe,
  Layers,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  AuditArchitectureProfile,
  AuditProtocolStage,
  QC_LAYERS,
  QcLayerId,
  UiLang,
} from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';

interface TestingProtocolPanelProps {
  auditing: boolean;
  architectureProfile: AuditArchitectureProfile | null;
  protocolStages: AuditProtocolStage[];
  activeLayerFilter: 'all' | QcLayerId;
  lang: UiLang;
  onSelectLayer: (layer: 'all' | QcLayerId) => void;
}

export function TestingProtocolPanel({
  auditing,
  architectureProfile,
  protocolStages,
  activeLayerFilter,
  lang,
  onSelectLayer,
}: TestingProtocolPanelProps) {
  const [liveStepIdx, setLiveStepIdx] = useState(0);

  useEffect(() => {
    if (!auditing) return;
    const id = setInterval(() => {
      setLiveStepIdx((prev) => (prev < 6 ? prev + 1 : 6));
    }, 1800);
    return () => {
      clearInterval(id);
      setLiveStepIdx(0);
    };
  }, [auditing]);

  if (!auditing && !architectureProfile && protocolStages.length === 0) {
    return null;
  }

  return (
    <section className="bento-card bento-hero-tint p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <Cpu className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
            {pick(UI_COPY.qc.protocolTitle, lang)}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {pick(UI_COPY.qc.protocolSubtitle, lang)}
          </p>
        </div>

        {auditing && (
          <div className="inline-flex items-center gap-2 font-mono text-xs font-medium text-[#4F46E5] dark:text-indigo-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>
              {lang === 'bm'
                ? `Menjalankan Tahap ${Math.min(6, liveStepIdx + 1)}/6...`
                : `Running Stage ${Math.min(6, liveStepIdx + 1)}/6...`}
            </span>
          </div>
        )}
      </div>

      {/* Live Execution Progress Strip while Auditing */}
      {auditing && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          {QC_LAYERS.map((layer, idx) => {
            const done = idx < liveStepIdx;
            const running = idx === liveStepIdx;
            return (
              <div
                key={layer.id}
                className={`rounded-lg border px-3 py-2.5 text-xs transition-colors ${
                  running
                    ? 'border-[#2563EB] bg-blue-50/70 text-[#2563EB] dark:bg-blue-950/40 dark:text-blue-400'
                    : done
                      ? 'border-emerald-200 bg-emerald-50/60 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-400'
                      : 'border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                  <span>STAGE 0{idx + 1}</span>
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : running ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <span>···</span>
                  )}
                </div>
                <p className="mt-1 truncate font-medium">
                  {lang === 'bm' ? layer.labelBm : layer.labelEn}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Architecture Discovery & Live Probe Telemetry */}
      {architectureProfile && !auditing && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Globe className="h-3.5 w-3.5 text-[#2563EB]" />
              {lang === 'bm'
                ? 'Profil Seni Bina Aplikasi & Imbasan HTTP Langsung'
                : 'Application Architecture Profile & Live HTTP Probe'}
            </span>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              {architectureProfile.probeNote}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">HTTP Status</span>
              <p
                className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                  architectureProfile.httpStatus &&
                  architectureProfile.httpStatus >= 200 &&
                  architectureProfile.httpStatus < 400
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {architectureProfile.httpStatus ?? 'N/A'}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'bm' ? 'Latensi' : 'Latency'}
              </span>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                {architectureProfile.responseTimeMs !== null
                  ? `${architectureProfile.responseTimeMs}ms`
                  : '—'}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">HTTPS / TLS</span>
              <p
                className={`mt-0.5 font-mono text-sm font-semibold ${
                  architectureProfile.httpsEnabled
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {architectureProfile.httpsEnabled ? 'PASS' : 'HTTP ONLY'}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'bm' ? 'Viewport Mudah Alih' : 'Mobile Viewport'}
              </span>
              <p
                className={`mt-0.5 font-mono text-sm font-semibold ${
                  architectureProfile.hasViewportMeta
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {architectureProfile.hasViewportMeta ? 'OK' : 'MISSING'}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">PWA / OG Meta</span>
              <p className="mt-0.5 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                {architectureProfile.hasManifest ? 'Manifest OK' : 'No Manifest'} ·{' '}
                {architectureProfile.hasOpenGraph ? 'OG OK' : 'No OG'}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'bm' ? 'Pengepala Keselamatan' : 'Security Headers'}
              </span>
              <p
                className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                  architectureProfile.securityHeadersPresent.length >= 3
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {architectureProfile.securityHeadersPresent.length}/
                {Math.max(
                  5,
                  architectureProfile.securityHeadersPresent.length +
                    architectureProfile.missingSecurityHeaders.length
                )}
              </p>
            </div>
          </div>

          {/* Detected Stack + Security Headers Summary */}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                {lang === 'bm' ? 'Seni Bina / Timbunan:' : 'Detected Stack:'}
              </strong>{' '}
              {architectureProfile.detectedStack.length > 0
                ? architectureProfile.detectedStack.join(' · ')
                : lang === 'bm'
                  ? 'Web App (dikaji melalui URL & skrin)'
                  : 'Web App (inspected via URL & screenshots)'}
            </span>
            {architectureProfile.missingSecurityHeaders.length > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                {lang === 'bm' ? 'Tiada pengepala:' : 'Missing headers:'}{' '}
                <span className="font-mono text-[11px]">
                  {architectureProfile.missingSecurityHeaders.join(', ')}
                </span>
              </span>
            )}
          </div>

          {(architectureProfile.architectureSummaryBm || architectureProfile.architectureSummaryEn) && (
            <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {lang === 'bm'
                ? architectureProfile.architectureSummaryBm
                : architectureProfile.architectureSummaryEn}
            </p>
          )}
        </div>
      )}

      {/* 6-Stage Deep Functional Protocol Matrix */}
      {protocolStages.length > 0 && !auditing && (
        <div className="mt-4">
          <div className="mb-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
              <Layers className="h-3.5 w-3.5 text-[#2563EB]" />
              {lang === 'bm'
                ? 'Matriks Ujian Mendalam 6 Lapisan (Klik untuk tapis senarai pepijat)'
                : '6-Layer Deep Test Protocol Matrix (Click a stage to filter exact bugs)'}
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {protocolStages.map((stage) => {
              const isSelected = activeLayerFilter === stage.layer;
              const statusColor =
                stage.status === 'pass'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : stage.status === 'warn'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-red-600 dark:text-red-400';

              return (
                <motion.button
                  key={stage.layer}
                  type="button"
                  onClick={() => onSelectLayer(isSelected ? 'all' : stage.layer)}
                  whileHover={{ y: -2, transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] } }}
                  whileTap={{ scale: 0.99, transition: { duration: 0.1 } }}
                  className={`rounded-xl border p-3.5 text-left transition-colors duration-150 ${
                    isSelected
                      ? 'border-[#4F46E5] bg-indigo-50/50 dark:border-indigo-500 dark:bg-indigo-950/35'
                      : 'border-slate-200/90 hover:border-indigo-200 dark:border-slate-800 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'bm' ? stage.stageNameBm : stage.stageNameEn}
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-semibold uppercase ${statusColor}`}
                    >
                      {stage.status === 'pass' ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : stage.status === 'warn' ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {stage.status}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {stage.passedChecks}/{stage.checksRun}{' '}
                    {lang === 'bm' ? 'lulus' : 'passed'} · {stage.failedChecks}{' '}
                    {lang === 'bm' ? 'isu' : 'failed'}
                  </p>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {lang === 'bm' ? stage.summaryBm : stage.summaryEn}
                  </p>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
