import type { Metadata } from 'next';
import './globals.css';
import { FirebaseProvider } from '@/components/FirebaseProvider';
import { ErrorBoundary } from '@/components/ErrorBoundary';

export const metadata: Metadata = {
  title: 'LapisQC Studio — Audit QC & Video Viral TikTok 36s',
  description:
    'Dwibahasa BM & EN layered app/web QC audit studio, Google Play Store closed testing tracker, and 4-panel viral TikTok 36s image-to-video campaign builder.',
  openGraph: {
    title: 'LapisQC Studio — Audit QC & Video Viral TikTok 36s',
    description:
      'Dwibahasa BM & EN layered app/web QC audit studio, Google Play Store closed testing tracker, and 4-panel viral TikTok 36s image-to-video campaign builder.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LapisQC Studio — Audit QC & Video Viral TikTok 36s',
    description:
      'Dwibahasa BM & EN layered app/web QC audit studio, Google Play Store closed testing tracker, and 4-panel viral TikTok 36s image-to-video campaign builder.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ms" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#F4F6FB] text-[#0F172A] antialiased transition-colors duration-200 dark:bg-[#090E1A] dark:text-slate-100"
      >
        <div className="sticky top-0 z-50 flex items-center justify-between border-b border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-slate-200">
          <div className="flex items-center gap-2">
            <a
              href="https://admin.fzhab.online"
              className="rounded-md bg-slate-800 px-2.5 py-1 font-semibold text-sky-300 transition hover:bg-slate-700"
            >
              ← Hab Ejen Bersama FZ
            </a>
            <span className="rounded-md bg-indigo-600 px-2.5 py-1 font-semibold text-white">
              🧪 LapisQC Studio
            </span>
          </div>
          <a
            href="https://fzhab.online"
            className="hidden text-[11px] text-slate-400 hover:text-amber-300 sm:inline"
          >
            fzhab.online
          </a>
        </div>
        <ErrorBoundary>
          <FirebaseProvider>{children}</FirebaseProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
