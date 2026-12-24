'use client';

import { X, Globe, ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { UiLang } from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';

interface DomainGuideModalProps {
  open: boolean;
  onClose: () => void;
  lang: UiLang;
}

export function DomainGuideModal({ open, onClose, lang }: DomainGuideModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {pick(UI_COPY.domainGuide.title, lang)}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {pick(UI_COPY.domainGuide.subtitle, lang)}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {UI_COPY.domainGuide.steps.map((step, i) => (
                <p
                  key={i}
                  className="py-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
                >
                  {pick(step, lang)}
                </p>
              ))}
            </div>

            <div className="mt-4 flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-400">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <p>{pick(UI_COPY.domainGuide.freeNote, lang)}</p>
            </div>

            <div className="mt-6 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Globe className="h-3.5 w-3.5" />
                TXT · A · AAAA · SSL
              </span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
              >
                {lang === 'bm' ? 'Faham' : 'Got it'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
