'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  Save,
  Wand2,
} from 'lucide-react';
import {
  clampStr,
  FIELD_LIMITS,
  LanguageMode,
  ProjectRecord,
  UiLang,
} from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';

interface PlayStoreInviteOutreachCardProps {
  project: ProjectRecord;
  rosterCount: number;
  estimatedUnlockDate: string | null;
  lang: UiLang;
  onUpdateProjectSettings: (patch: Partial<ProjectRecord>) => Promise<void>;
}

const PACKAGE_ID_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

function extractPackageIdFromInput(raw: string): string {
  const s = raw.trim();
  const testingMatch = s.match(/play\.google\.com\/apps\/testing\/([a-zA-Z0-9_.]+)/i);
  if (testingMatch?.[1]) return testingMatch[1];
  const detailsMatch = s.match(/[?&]id=([a-zA-Z0-9_.]+)/i);
  if (detailsMatch?.[1]) return detailsMatch[1];
  return s;
}

function suggestPackageId(appName: string, targetDomain: string): string {
  const cleanHost = targetDomain
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split(':')[0]
    .replace(/^www\./i, '');
  const parts = cleanHost
    .split('.')
    .map((p) => p.toLowerCase().replace(/[^a-z0-9]/g, ''))
    .filter(Boolean);
  const appSlug =
    appName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 18) || 'app';

  if (parts.length >= 2) {
    const tld = parts[parts.length - 1];
    const dom = parts[parts.length - 2];
    return `${tld}.${dom}.${appSlug}`;
  }
  return `com.lapisqc.${appSlug}`;
}

export function PlayStoreInviteOutreachCard({
  project,
  rosterCount,
  estimatedUnlockDate,
  lang,
  onUpdateProjectSettings,
}: PlayStoreInviteOutreachCardProps) {
  const storageKey = `lapisqc_playstore_links_${project.id}`;
  const [pkgDraft, setPkgDraft] = useState(project.androidPackageName ?? '');
  const [groupDraft, setGroupDraft] = useState(project.playTestGroupUrl ?? '');
  const [templateLang, setTemplateLang] = useState<LanguageMode>('both');
  const [senderName, setSenderName] = useState('');
  const [savingLinks, setSavingLinks] = useState(false);
  const [autoSavedAt, setAutoSavedAt] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Restore saved links when switching projects (Firestore + localStorage instant backup)
  useEffect(() => {
    let nextPkg = project.androidPackageName ?? '';
    let nextGroup = project.playTestGroupUrl ?? '';
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { pkg?: string; group?: string };
        if (!nextPkg && parsed.pkg) nextPkg = parsed.pkg;
        if (!nextGroup && parsed.group) nextGroup = parsed.group;
      }
    } catch {
      // ignore storage restrictions
    }
    setPkgDraft(nextPkg);
    setGroupDraft(nextGroup);
  }, [project.id, project.androidPackageName, project.playTestGroupUrl, storageKey]);

  const normalizedPkg = extractPackageIdFromInput(pkgDraft);
  const isPkgValid = normalizedPkg.length > 0 && PACKAGE_ID_REGEX.test(normalizedPkg);
  const normalizedGroup = groupDraft.trim();

  const webOptInUrl = isPkgValid
    ? `https://play.google.com/apps/testing/${encodeURIComponent(normalizedPkg)}`
    : '';
  const androidInstallUrl = isPkgValid
    ? `https://play.google.com/store/apps/details?id=${encodeURIComponent(normalizedPkg)}`
    : '';

  const appDisplay =
    (typeof project.appName === 'string' ? project.appName.trim() : '') || 'App Anda / Your App';
  const startStr = project.playTestStartDate || (lang === 'bm' ? 'Hari Ini' : 'Today');
  const unlockStr = estimatedUnlockDate || (lang === 'bm' ? '+14 hari' : '+14 days');
  const senderDisplay = senderName.trim() || `${appDisplay} Team`;

  const emailData = useMemo(() => {
    const webLine = webOptInUrl || 'https://play.google.com/apps/testing/<your.package.id>';
    const androidLine =
      androidInstallUrl || 'https://play.google.com/store/apps/details?id=<your.package.id>';

    const bmSubject = `Jemputan Penguji Tertutup (14 Hari) — ${appDisplay} di Google Play`;
    const enSubject = `Closed Testing Invite (14 Days) — ${appDisplay} on Google Play`;

    const bmGroupStep = normalizedGroup
      ? `1. Sertai Google Group penguji dahulu (guna emel Google Play anda):\n   ${normalizedGroup}\n2. Buka pautan Opt-In Web dan klik "Become a tester":\n   ${webLine}\n3. Muat turun & pasang di Android melalui Google Play:\n   ${androidLine}`
      : `1. Buka pautan Opt-In Web (guna akaun Google Play anda) dan klik "Become a tester":\n   ${webLine}\n2. Muat turun & pasang di Android melalui Google Play:\n   ${androidLine}`;

    const enGroupStep = normalizedGroup
      ? `1. Join our Tester Google Group first (using your Google Play email):\n   ${normalizedGroup}\n2. Open the Web Opt-In link and click "Become a tester":\n   ${webLine}\n3. Install the app on Android via Google Play:\n   ${androidLine}`
      : `1. Open the Web Opt-In link (with your Google Play email) and click "Become a tester":\n   ${webLine}\n2. Install the app on Android via Google Play:\n   ${androidLine}`;

    const bmBody = [
      'Assalamualaikum / Hai,',
      '',
      `Kami menjemput anda menjadi salah seorang daripada 12+ penguji awal (Closed Testing) untuk aplikasi ${appDisplay} sebelum dilancarkan ke Google Play Production.`,
      '',
      'Langkah menyertai (ambil masa ~1 minit):',
      bmGroupStep,
      '',
      `Tempoh ujian rasmi: ${startStr} hingga ${unlockStr} (14 hari berturut-turut).`,
      'Mohon kekalkan aplikasi terpasang (jangan uninstall) dan buka sekurang-kurangnya 1–2 minit setiap beberapa hari sepanjang 14 hari ini. Balas emel ini jika anda jumpa sebarang pepijat atau cadangan penambahbaikan.',
      '',
      'Terima kasih banyak atas sokongan anda!',
      `— ${senderDisplay}`,
    ].join('\n');

    const enBody = [
      'Hi there,',
      '',
      `You are invited to join our 12+ Closed Testing group for ${appDisplay} ahead of our Google Play Production launch.`,
      '',
      'How to join (~1 minute):',
      enGroupStep,
      '',
      `Testing window: ${startStr} to ${unlockStr} (14 consecutive days).`,
      'Please keep the app installed (do not opt out or uninstall) and open it briefly every couple of days during the 14-day window. Reply directly to this email if you spot any bug or UI issue.',
      '',
      'Thank you for helping us launch cleanly!',
      `— ${senderDisplay}`,
    ].join('\n');

    const subject =
      templateLang === 'bm'
        ? bmSubject
        : templateLang === 'en'
          ? enSubject
          : `${bmSubject} / ${enSubject}`;

    const body =
      templateLang === 'bm'
        ? bmBody
        : templateLang === 'en'
          ? enBody
          : `${bmBody}\n\n────────────────────────────────────────\n\n${enBody}`;

    const shortChat =
      templateLang === 'bm'
        ? `Hai! Boleh bantu jadi penguji tertutup 14 hari untuk ${appDisplay}?${
            normalizedGroup ? `\n1) Join Group: ${normalizedGroup}` : ''
          }\n${normalizedGroup ? '2' : '1'}) Opt-In Web: ${webLine}\n${
            normalizedGroup ? '3' : '2'
          }) Install Android: ${androidLine}\nMohon kekalkan app selama 14 hari. Terima kasih!`
        : templateLang === 'en'
          ? `Hi! Could you join our 14-day Google Play closed test for ${appDisplay}?${
              normalizedGroup ? `\n1) Join Group: ${normalizedGroup}` : ''
            }\n${normalizedGroup ? '2' : '1'}) Web Opt-In: ${webLine}\n${
              normalizedGroup ? '3' : '2'
            }) Android Install: ${androidLine}\nPlease keep it installed for 14 days. Thank you!`
          : `Hai! Jemputan Penguji 14 Hari / 14-Day Closed Test Invite — ${appDisplay}:${
              normalizedGroup ? `\n• Google Group: ${normalizedGroup}` : ''
            }\n• Web Opt-In: ${webLine}\n• Android Play: ${androidLine}\nMohon kekal pasang 14 hari / Please keep installed for 14 days!`;

    const mailtoHref = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    return { subject, body, shortChat, mailtoHref };
  }, [
    webOptInUrl,
    androidInstallUrl,
    appDisplay,
    normalizedGroup,
    startStr,
    unlockStr,
    senderDisplay,
    templateLang,
  ]);

  function copyValue(key: string, text: string) {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  }

  async function persistLinksNow(nextPkgRaw: string, nextGroupRaw: string) {
    const cleanPkg = clampStr(extractPackageIdFromInput(nextPkgRaw), FIELD_LIMITS.androidPackageName);
    const cleanGroup = clampStr(nextGroupRaw.trim(), FIELD_LIMITS.playTestGroupUrl);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ pkg: cleanPkg, group: cleanGroup }));
    } catch {
      // ignore
    }
    setSavingLinks(true);
    try {
      const patch: Partial<ProjectRecord> = {
        androidPackageName: cleanPkg,
        playTestGroupUrl: cleanGroup,
      };
      // Auto-start 14-day countdown from today as soon as a real link/package ID is entered
      if ((cleanPkg || cleanGroup) && !project.playTestStartDate) {
        patch.playTestStartDate = new Date().toISOString().slice(0, 10);
      }
      await onUpdateProjectSettings(patch);
      setAutoSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } finally {
      setSavingLinks(false);
    }
  }

  function scheduleAutoSave(nextPkgRaw: string, nextGroupRaw: string) {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void persistLinksNow(nextPkgRaw, nextGroupRaw);
    }, 800);
  }

  async function handleSaveLinks() {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    await persistLinksNow(pkgDraft, groupDraft);
  }

  const hasUnsavedChanges =
    pkgDraft.trim() !== (project.androidPackageName ?? '') ||
    groupDraft.trim() !== (project.playTestGroupUrl ?? '');

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <Link2 className="h-4 w-4 text-[#2563EB]" />
            {pick(UI_COPY.playstore.inviteTitle, lang)}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {lang === 'bm'
              ? `Jana pautan rasmi Google Play Console (Opt-In Web & Android) serta emel jemputan BM/EN · Roster semasa: ${rosterCount}/12 min.`
              : `Auto-build official Google Play Console Web Opt-In & Android links plus bilingual BM/EN tester outreach emails · Current roster: ${rosterCount}/12 min.`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {autoSavedAt && !savingLinks && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <Check className="h-3 w-3" />
              {lang === 'bm' ? `Auto-tersimpan (${autoSavedAt})` : `Auto-saved (${autoSavedAt})`}
            </span>
          )}
          <button
            type="button"
            onClick={handleSaveLinks}
            disabled={savingLinks}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#2563EB] px-3 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            {savingLinks ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            {pick(UI_COPY.playstore.saveLinksBtn, lang)}
          </button>
        </div>
      </div>

      {/* Inputs: Android Package ID + Optional Google Group URL */}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {pick(UI_COPY.playstore.packageIdLabel, lang)}
            </label>
            <button
              type="button"
              onClick={() =>
                setPkgDraft(
                  suggestPackageId(project.appName, project.targetDomain || project.targetUrl)
                )
              }
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
            >
              <Wand2 className="h-3 w-3" />
              {lang === 'bm' ? 'Cadang ID' : 'Suggest ID'}
            </button>
          </div>
          <input
            type="text"
            maxLength={FIELD_LIMITS.androidPackageName}
            value={pkgDraft}
            onChange={(e) => {
              const val = extractPackageIdFromInput(e.target.value);
              setPkgDraft(val);
              scheduleAutoSave(val, groupDraft);
            }}
            onBlur={() => void persistLinksNow(pkgDraft, groupDraft)}
            placeholder="com.bersamafz.app atau tampal pautan Google Play"
            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          {normalizedPkg && !isPkgValid && (
            <p className="mt-1 flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              {lang === 'bm'
                ? 'Format sah: sekurang-kurangnya dua segmen dipisah titik (cth. com.brand.app).'
                : 'Valid format: at least two dot-separated segments (e.g. com.brand.app).'}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
            {pick(UI_COPY.playstore.groupUrlLabel, lang)}
          </label>
          <input
            type="url"
            maxLength={FIELD_LIMITS.playTestGroupUrl}
            value={groupDraft}
            onChange={(e) => {
              const val = e.target.value;
              setGroupDraft(val);
              scheduleAutoSave(pkgDraft, val);
            }}
            onBlur={() => void persistLinksNow(pkgDraft, groupDraft)}
            placeholder="https://groups.google.com/g/your-app-testers"
            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Auto-generated Invite Links */}
      <div className="mt-4 space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {lang === 'bm' ? 'Pautan Jemputan Auto-Jana' : 'Auto-Generated Closed Testing Links'}
          </span>
          {isPkgValid && (
            <button
              type="button"
              onClick={() =>
                copyValue(
                  'all_links',
                  [
                    normalizedGroup ? `Google Group: ${normalizedGroup}` : null,
                    `Web Opt-In: ${webOptInUrl}`,
                    `Android Play Store: ${androidInstallUrl}`,
                  ]
                    .filter(Boolean)
                    .join('\n')
                )
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
            >
              {copiedKey === 'all_links' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  {pick(UI_COPY.video.copied, lang)}
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  {pick(UI_COPY.playstore.copyAllLinks, lang)}
                </>
              )}
            </button>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {pick(UI_COPY.playstore.webOptInLabel, lang)}
            </span>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={
                  webOptInUrl ||
                  (lang === 'bm'
                    ? 'Masukkan ID Pakej Android di atas...'
                    : 'Enter Android Package Name above...')
                }
                className="h-9 flex-1 rounded-md border border-slate-200 bg-white px-2.5 font-mono text-[11px] text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              />
              <button
                type="button"
                disabled={!isPkgValid}
                onClick={() => copyValue('web_optin', webOptInUrl)}
                className="inline-flex h-9 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {copiedKey === 'web_optin' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === 'web_optin'
                  ? pick(UI_COPY.video.copied, lang)
                  : pick(UI_COPY.video.copy, lang)}
              </button>
            </div>
          </div>

          <div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {pick(UI_COPY.playstore.androidLinkLabel, lang)}
            </span>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={
                  androidInstallUrl ||
                  (lang === 'bm'
                    ? 'Masukkan ID Pakej Android di atas...'
                    : 'Enter Android Package Name above...')
                }
                className="h-9 flex-1 rounded-md border border-slate-200 bg-white px-2.5 font-mono text-[11px] text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              />
              <button
                type="button"
                disabled={!isPkgValid}
                onClick={() => copyValue('android_link', androidInstallUrl)}
                className="inline-flex h-9 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {copiedKey === 'android_link' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === 'android_link'
                  ? pick(UI_COPY.video.copied, lang)
                  : pick(UI_COPY.video.copy, lang)}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bilingual Tester Outreach Email Template */}
      <div className="mt-5 border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Mail className="h-4 w-4 text-[#2563EB]" />
            {pick(UI_COPY.playstore.outreachTitle, lang)}
          </h4>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              maxLength={60}
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder={lang === 'bm' ? 'Nama pengirim (pilihan)' : 'Sender name (optional)'}
              className="h-8 w-44 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {(
                [
                  { id: 'both', label: 'BM + EN' },
                  { id: 'bm', label: 'BM' },
                  { id: 'en', label: 'EN' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTemplateLang(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    templateLang === tab.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Email Subject Line */}
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'bm' ? 'Subjek:' : 'Subject:'}
          </span>
          <input
            type="text"
            readOnly
            value={emailData.subject}
            className="h-8 flex-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
          />
          <button
            type="button"
            onClick={() => copyValue('subject', emailData.subject)}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {copiedKey === 'subject' ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedKey === 'subject'
              ? pick(UI_COPY.video.copied, lang)
              : pick(UI_COPY.playstore.copySubject, lang)}
          </button>
        </div>

        {/* Email Body Preview */}
        <pre className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-sans text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
          {emailData.body}
        </pre>

        {/* Action Row: Copy Full Email, Copy Short WhatsApp/Chat Invite, Open Mailto Draft */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                copyValue('full_email', `Subject: ${emailData.subject}\n\n${emailData.body}`)
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
            >
              {copiedKey === 'full_email' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400 dark:text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedKey === 'full_email'
                ? pick(UI_COPY.video.copied, lang)
                : pick(UI_COPY.playstore.copyEmail, lang)}
            </button>

            <button
              type="button"
              onClick={() => copyValue('short_chat', emailData.shortChat)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {copiedKey === 'short_chat' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5 text-[#2563EB]" />
              )}
              {copiedKey === 'short_chat'
                ? pick(UI_COPY.video.copied, lang)
                : lang === 'bm'
                  ? 'Salin Mesej Ringkas (WhatsApp)'
                  : 'Copy Short Invite (WhatsApp)'}
            </button>
          </div>

          <a
            href={emailData.mailtoHref}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-xs font-medium text-[#2563EB] transition-colors hover:bg-blue-100 whitespace-nowrap dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-400"
          >
            <Mail className="h-3.5 w-3.5" />
            {pick(UI_COPY.playstore.openMailDraft, lang)}
          </a>
        </div>
      </div>
    </section>
  );
}
