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
        <ErrorBoundary>
          <FirebaseProvider>{children}</FirebaseProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
