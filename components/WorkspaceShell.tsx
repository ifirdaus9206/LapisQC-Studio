'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  FileDown,
  Globe,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Sun,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'motion/react';
import { db, logOut, signInWithGoogle } from '@/lib/firebase';
import { handleFirestoreError, OperationType } from '@/lib/firestoreErrors';
import { pick, UI_COPY } from '@/lib/i18n';
import { composeRealAppPromoPanel3 } from '@/lib/panel3Composite';
import { renderRealScreenshotPromoVideo } from '@/lib/panel3VideoMaker';
import {
  clearActiveDraftVaultOnly,
  clearProjectVault,
  deleteArchivedVideoFromVault,
  deletePromoClipFromLibrary,
  loadProjectVault,
  RestoredArchivedVideo,
  RestoredPromoClip,
  saveFinalVideoToVault,
  savePanelImageToVault,
  savePanelVideoToVault,
  saveProjectAudioToVault,
  savePromoClipToLibrary,
  setLockedPromoClipId,
} from '@/lib/mediaVault';
import { downloadPlayStoreComplianceCsv } from '@/lib/csvReport';
import {
  AspectRatioId,
  AuditArchitectureProfile,
  AuditProtocolStage,
  clampStr,
  computePanelSchedule,
  computePlayStoreContinuity,
  computeQcSummary,
  FIELD_LIMITS,
  getSocialPlatformLabel,
  PlayTestDayRecord,
  ProjectRecord,
  QC_LAYERS,
  QcItemRecord,
  QcLayerId,
  SessionUploadedImage,
  StoryPanelRecord,
  TesterFeedbackRecord,
  UiLang,
  ViralIdeaOption,
  WorkspaceTabId,
} from '@/lib/types';
import { useFirebaseAuth } from './FirebaseProvider';
import { ProjectSidebar } from './ProjectSidebar';
import { BentoOverviewStrip } from './BentoOverviewStrip';
import { AuditQcView, ManualQcIssueInput } from './AuditQcView';
import { PlayStoreTrackerView } from './PlayStoreTrackerView';
import { EditablePanelFields, ImageStudioView, PanelMediaAsset } from './ImageStudioView';
import { VideoStudioView } from './VideoStudioView';
import { FinishedVideoVaultView } from './FinishedVideoVaultView';
import { DomainGuideModal } from './DomainGuideModal';

type ThemeMode = 'light' | 'dark' | 'system';

function safeStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function normalizeProjectRecord(id: string, raw: Record<string, unknown>): ProjectRecord {
  return {
    ...(raw as Omit<ProjectRecord, 'id'>),
    id,
    ownerId: safeStr(raw.ownerId),
    appName: safeStr(raw.appName),
    targetUrl: safeStr(raw.targetUrl),
    targetDomain: safeStr(raw.targetDomain),
    brandTagline: safeStr(raw.brandTagline),
    selectedIdeaSummary: safeStr(raw.selectedIdeaSummary),
    androidPackageName: safeStr(raw.androidPackageName),
    playTestGroupUrl: safeStr(raw.playTestGroupUrl),
    socialPlatform: safeStr(raw.socialPlatform, 'tiktok') || 'tiktok',
    playTestStartDate: safeStr(raw.playTestStartDate),
    playTestTargetTesters:
      typeof raw.playTestTargetTesters === 'number' && Number.isFinite(raw.playTestTargetTesters)
        ? raw.playTestTargetTesters
        : 12,
    targetVideoDurationSeconds:
      typeof raw.targetVideoDurationSeconds === 'number' &&
      Number.isFinite(raw.targetVideoDurationSeconds)
        ? raw.targetVideoDurationSeconds
        : 36,
    gateQcApproved: Boolean(raw.gateQcApproved),
    gateImagesApproved: Boolean(raw.gateImagesApproved),
  };
}

export function WorkspaceShell() {
  const { user, authReady } = useFirebaseAuth();
  const [lang, setLang] = useState<UiLang>('bm');
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('audit');
  const [hoveredNavTab, setHoveredNavTab] = useState<WorkspaceTabId | null>(null);
  const [csvJustExported, setCsvJustExported] = useState(false);
  const [domainGuideOpen, setDomainGuideOpen] = useState(false);

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [savingProject, setSavingProject] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [qcItems, setQcItems] = useState<QcItemRecord[]>([]);
  const [storyPanels, setStoryPanels] = useState<StoryPanelRecord[]>([]);
  const [playTestDays, setPlayTestDays] = useState<PlayTestDayRecord[]>([]);
  const [testerFeedback, setTesterFeedback] = useState<TesterFeedbackRecord[]>([]);

  // Session-only media & draft states
  const [logo, setLogo] = useState<SessionUploadedImage | null>(null);
  const [screenshots, setScreenshots] = useState<SessionUploadedImage[]>([]);
  const [extraNotes, setExtraNotes] = useState('');
  const [panelMedia, setPanelMedia] = useState<Record<number, PanelMediaAsset>>({});
  const [vaultBgmUrl, setVaultBgmUrl] = useState<string | null>(null);
  const [vaultTtsBmUrl, setVaultTtsBmUrl] = useState<string | null>(null);
  const [finalVideoUrl, setFinalVideoUrl] = useState<string | null>(null);
  const [finalVideoResolution, setFinalVideoResolution] = useState<'720p' | '1080p'>('720p');
  const [pendingFinalVideo, setPendingFinalVideo] = useState<{
    blob: Blob;
    resolution: '720p' | '1080p';
    mimeType: string;
  } | null>(null);
  const [videoArchive, setVideoArchive] = useState<RestoredArchivedVideo[]>([]);
  const [promoLibrary, setPromoLibrary] = useState<RestoredPromoClip[]>([]);
  const [lockedPromoId, setLockedPromoId] = useState<string | null>(null);
  const [buildingSyncAll, setBuildingSyncAll] = useState(false);

  // Fasa 1: Muat semula semua imej, video, suara, muzik & video akhir dari IndexedDB bila buka/refresh projek
  useEffect(() => {
    if (!activeProjectId) return;
    let cancelled = false;
    void loadProjectVault(activeProjectId).then((restored) => {
      if (cancelled) return;
      const lockedPromo = restored.promoLibrary?.find((p) => p.id === restored.lockedPromoId);
      const nextPanels = { ...restored.panels };
      if (lockedPromo && !nextPanels[3]?.videoUrl) {
        nextPanels[3] = {
          dataUrl: lockedPromo.imageDataUrl,
          dataBase64: lockedPromo.imageBase64,
          mimeType: lockedPromo.imageMimeType,
          videoUrl: lockedPromo.videoUrl,
          videoBlob: lockedPromo.videoBlob,
        };
      }
      if (Object.keys(nextPanels).length > 0) {
        setPanelMedia(nextPanels);
      }
      setVaultBgmUrl(restored.bgmUrl ?? null);
      setVaultTtsBmUrl(restored.ttsBmUrl ?? null);
      setFinalVideoUrl(restored.finalVideoUrl ?? null);
      setVideoArchive(restored.videoArchive ?? []);
      setPromoLibrary(restored.promoLibrary ?? []);
      setLockedPromoId(restored.lockedPromoId ?? null);
      if (restored.finalVideoResolution) {
        setFinalVideoResolution(restored.finalVideoResolution);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeProjectId]);
  const [ideas, setIdeas] = useState<ViralIdeaOption[]>([]);

  const [auditing, setAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditSources, setAuditSources] = useState<Array<{ url: string; title?: string }>>([]);
  const [auditSummary, setAuditSummary] = useState<{ bm: string; en: string } | null>(null);
  const [auditArchitecture, setAuditArchitecture] = useState<AuditArchitectureProfile | null>(null);
  const [auditProtocolStages, setAuditProtocolStages] = useState<AuditProtocolStage[]>([]);

  const [findingIdeas, setFindingIdeas] = useState(false);
  const [planningScript, setPlanningScript] = useState(false);
  const [activeBuildingScene, setActiveBuildingScene] = useState<number | null>(null);
  const [regeneratingScene, setRegeneratingScene] = useState<number | null>(null);
  const [characterBible, setCharacterBible] = useState('');
  const [actorType, setActorType] = useState<'human' | 'cat' | 'cartoon3d'>('human');
  const [appBriefNote, setAppBriefNote] = useState('');
  const [analyzingBrief, setAnalyzingBrief] = useState(false);

  // Muat semula Nota Kunci Profil App yang kekal mengikut projek/link (TIDAK dipadam bila bina video baharu)
  useEffect(() => {
    if (!activeProjectId) return;
    try {
      const savedBrief = (localStorage.getItem(`lapisqc_app_brief_${activeProjectId}`) || '').trim();
      // Jika tersimpan hanya domain kosong (cth. "morningglowai.fzhab.online"), kosongkan supaya sedia dianalisis penuh
      const isBareDomainOnly = savedBrief && !savedBrief.includes(' ') && !savedBrief.includes('\n');
      setAppBriefNote(isBareDomainOnly ? '' : savedBrief);
    } catch {
      setAppBriefNote('');
    }
  }, [activeProjectId]);

  function handleChangeAppBriefNote(note: string) {
    setAppBriefNote(note);
    if (!activeProjectId) return;
    try {
      localStorage.setItem(`lapisqc_app_brief_${activeProjectId}`, note);
    } catch {
      // ignore
    }
  }

  async function handleAnalyzeAndLockAppBrief() {
    const rawTarget = (activeProject?.targetUrl || activeProject?.targetDomain || '').trim();
    if (!rawTarget) {
      setStudioError('Sila masukkan pautan atau domain aplikasi terlebih dahulu.');
      return;
    }
    const normalizedUrl = /^https?:\/\//i.test(rawTarget) ? rawTarget : `https://${rawTarget}`;
    setStudioError(null);
    setAnalyzingBrief(true);
    try {
      const res = await fetch('/api/brand/auto-fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUrl: normalizedUrl,
          targetDomain: activeProject?.targetDomain,
          appName: activeProject?.appName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menganalisis pautan app.');
      const builtNote =
        (typeof data.appBriefNoteBm === 'string' && data.appBriefNoteBm.trim()) ||
        [
          `📌 App Ini Dibina Untuk Apa: ${data.appName || activeProject?.appName || 'Aplikasi Web'}`,
          `⚙️ Cara Kerja Link & App Ini: ${data.brandTagline || ''} ${data.howToTryPanel3Bm || ''}`.trim(),
          `🌐 Link & Domain Dikunci: ${data.targetUrl || normalizedUrl}`,
        ].join('\n');
      handleChangeAppBriefNote(builtNote);
      showToast('🔒 Nota Kunci Profil App berjaya dianalisis & dikunci kekal pada link!');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Gagal menganalisis pautan app.');
    } finally {
      setAnalyzingBrief(false);
    }
  }
  const [playDaysLiveSynced, setPlayDaysLiveSynced] = useState(false);
  const [generatingPanels, setGeneratingPanels] = useState<Record<number, boolean>>({});
  const [renderingPanels, setRenderingPanels] = useState<Record<number, boolean>>({});
  const [studioError, setStudioError] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('lapisqc_theme_mode');
      if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system') {
        queueMicrotask(() => setThemeMode(savedTheme));
      }
      const savedCollapsed = localStorage.getItem('lapisqc_sidebar_collapsed');
      if (savedCollapsed === 'true') {
        queueMicrotask(() => setSidebarCollapsed(true));
      }
    } catch {
      // Ignore storage access restrictions in private iframes
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark = themeMode === 'dark' || (themeMode === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', isDark);
    };
    applyTheme();
    try {
      localStorage.setItem('lapisqc_theme_mode', themeMode);
    } catch {
      // Ignore storage write errors
    }
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [themeMode]);

  function handleToggleSidebarCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('lapisqc_sidebar_collapsed', String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
        const key = e.key.toLowerCase();
        const curProj = projects.find((p) => p.id === activeProjectId) ?? null;
        if (key === '1') {
          e.preventDefault();
          setActiveTab('audit');
        } else if (key === '2') {
          e.preventDefault();
          setActiveTab('playstore');
        } else if (key === '3') {
          e.preventDefault();
          if (curProj?.gateQcApproved) setActiveTab('images');
        } else if (key === '4') {
          e.preventDefault();
          if (curProj?.gateImagesApproved) setActiveTab('video');
        } else if (key === 'n') {
          e.preventDefault();
          handleCreateNewProject();
        } else if (key === 'e') {
          e.preventDefault();
          handleInstantExportPlayStoreCsv();
        } else if (key === 'l') {
          e.preventDefault();
          setLang((l) => (l === 'bm' ? 'en' : 'bm'));
        } else if (key === 'b') {
          e.preventDefault();
          handleToggleSidebarCollapse();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProjectId, lang, sidebarCollapsed, projects]);

  const uid = user?.uid;

  // Load user's projects once auth is ready
  useEffect(() => {
    if (!authReady || !uid) return;
    let active = true;
    const q = query(
      collection(db, 'projects'),
      where('ownerId', '==', uid),
      limit(20)
    );
    queueMicrotask(() => {
      if (active) setLoadingProjects(true);
    });
    getDocs(q)
      .then((snap) => {
        if (!active) return;
        const map = new Map<string, ProjectRecord>();
        for (const d of snap.docs) {
          const rec = normalizeProjectRecord(d.id, d.data() as Record<string, unknown>);
          if (rec.id && !map.has(rec.id)) {
            map.set(rec.id, rec);
          }
        }
        const list = Array.from(map.values()).sort((a, b) => {
          const ta = (a.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
          const tb = (b.updatedAt as { seconds?: number } | undefined)?.seconds ?? 0;
          return tb - ta;
        });
        setProjects(list);
        setActiveProjectId((curr) =>
          curr && list.some((p) => p.id === curr) ? curr : (list[0]?.id ?? null)
        );
      })
      .catch((err) => handleFirestoreError(err, OperationType.LIST, 'projects'))
      .finally(() => {
        if (active) setLoadingProjects(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, uid]);

  // Load active project qcItems & storyPanels (one-time) + live onSnapshot for playTestDays
  useEffect(() => {
    if (!authReady || !uid || !activeProjectId || !projects.some((p) => p.id === activeProjectId)) return;
    let active = true;
    const base = `projects/${activeProjectId}`;

    Promise.all([
      getDocs(
        query(collection(db, `${base}/qcItems`), where('ownerId', '==', uid), limit(60))
      ).catch((err) => handleFirestoreError(err, OperationType.LIST, `${base}/qcItems`)),
      getDocs(
        query(collection(db, `${base}/storyPanels`), where('ownerId', '==', uid), limit(10))
      ).catch((err) => handleFirestoreError(err, OperationType.LIST, `${base}/storyPanels`)),
      getDocs(
        query(collection(db, `${base}/testerFeedback`), where('ownerId', '==', uid), limit(50))
      ).catch((err) => handleFirestoreError(err, OperationType.LIST, `${base}/testerFeedback`)),
    ]).then(([qcSnap, panelSnap, fbSnap]) => {
      if (!active) return;
      if (qcSnap) {
        const validLayers = new Set<QcLayerId>([
          'ux_beauty',
          'functional',
          'performance',
          'security',
          'content',
          'playstore',
        ]);
        const validSev = new Set(['critical', 'visual_issue', 'medium', 'suggestion']);
        const validStatus = new Set(['open', 'in_progress', 'fixed']);
        setQcItems(
          qcSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as Omit<QcItemRecord, 'id'>),
              id: d.id,
              layer: validLayers.has(data.layer as QcLayerId)
                ? (data.layer as QcLayerId)
                : 'functional',
              severity: validSev.has(String(data.severity))
                ? (data.severity as QcItemRecord['severity'])
                : 'medium',
              status: validStatus.has(String(data.status))
                ? (data.status as QcItemRecord['status'])
                : 'open',
              agentName: safeStr(data.agentName),
              titleBm: safeStr(data.titleBm),
              titleEn: safeStr(data.titleEn),
              findingBm: safeStr(data.findingBm),
              findingEn: safeStr(data.findingEn),
              fixStepsBm: safeStr(data.fixStepsBm),
              fixStepsEn: safeStr(data.fixStepsEn),
              evidence: safeStr(data.evidence),
              fixNote: safeStr(data.fixNote),
            };
          })
        );
      }
      if (panelSnap) {
        const loaded = panelSnap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as Omit<StoryPanelRecord, 'id'>),
              id: d.id,
              timeRange: safeStr(data.timeRange, '0–9s'),
              captionBm: safeStr(data.captionBm),
              captionEn: safeStr(data.captionEn),
              voiceoverBm: safeStr(data.voiceoverBm),
              voiceoverEn: safeStr(data.voiceoverEn),
              onScreenTextBm: safeStr(data.onScreenTextBm),
              onScreenTextEn: safeStr(data.onScreenTextEn),
              imagePrompt: safeStr(data.imagePrompt),
              imagePromptBm: safeStr(data.imagePromptBm),
              videoMotionPrompt: safeStr(data.videoMotionPrompt),
              videoMotionPromptBm: safeStr(data.videoMotionPromptBm),
              howToSteps: Array.isArray(data.howToSteps) ? data.howToSteps : [],
            };
          })
          .sort((a, b) => a.panelNumber - b.panelNumber);
        setStoryPanels(loaded);
      }
      if (fbSnap) {
        const loadedFb = fbSnap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as Omit<TesterFeedbackRecord, 'id'>),
              id: d.id,
              testerName: safeStr(data.testerName, 'Tester'),
              deviceInfo: safeStr(data.deviceInfo),
              comment: safeStr(data.comment),
              aiSummaryBm: safeStr(data.aiSummaryBm),
              aiSummaryEn: safeStr(data.aiSummaryEn),
              actionItemBm: safeStr(data.actionItemBm),
              actionItemEn: safeStr(data.actionItemEn),
              themes: Array.isArray(data.themes)
                ? data.themes.filter((t): t is string => typeof t === 'string')
                : [],
            };
          })
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
            return tb - ta;
          });
        setTesterFeedback(loadedFb);
      }
    });

    const daysQuery = query(
      collection(db, `${base}/playTestDays`),
      where('ownerId', '==', uid),
      limit(20)
    );
    const unsubDays = onSnapshot(
      daysQuery,
      (snap) => {
        if (!active) return;
        setPlayTestDays(
          snap.docs
            .map((d) => {
              const data = d.data() as Record<string, unknown>;
              const names = Array.isArray(data.testerNames)
                ? data.testerNames.filter((n): n is string => typeof n === 'string')
                : [];
              return {
                ...(data as Omit<PlayTestDayRecord, 'id'>),
                id: d.id,
                testerNames: names,
                activeTesterCount:
                  typeof data.activeTesterCount === 'number' ? data.activeTesterCount : names.length,
                feedbackSummary: safeStr(data.feedbackSummary),
              };
            })
            .sort((a, b) => a.dayNumber - b.dayNumber)
        );
        setPlayDaysLiveSynced(true);
      },
      (err) => {
        setPlayDaysLiveSynced(false);
        handleFirestoreError(err, OperationType.LIST, `${base}/playTestDays`);
      }
    );

    return () => {
      active = false;
      unsubDays();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, uid, activeProjectId]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const qcSummary = useMemo(() => computeQcSummary(qcItems), [qcItems]);

  async function handleCreateNewProject() {
    if (!user) return;
    const projectId = `proj_${Date.now()}`;
    const hasMorningGlow = projects.some((p) =>
      String(p.targetDomain || '').toLowerCase().includes('morningglowai.fzhab.online')
    );
    const newProj: Omit<ProjectRecord, 'id'> = {
      ownerId: user.uid,
      appName: hasMorningGlow
        ? lang === 'bm'
          ? 'Projek Baharu'
          : 'New Project'
        : 'Morning Glow AI (Cahaya Pagi)',
      targetUrl: hasMorningGlow ? '' : 'https://morningglowai.fzhab.online',
      targetDomain: hasMorningGlow ? '' : 'morningglowai.fzhab.online',
      brandTagline: hasMorningGlow
        ? ''
        : 'Pembantu Pagi & Keluarga AI · Bersama FZ (fzhab.online)',
      androidPackageName: hasMorningGlow ? '' : 'online.fzhab.morningglowai',
      languageMode: 'both',
      selectedStyle: 'cinematic',
      aspectRatio: '9:16',
      videoQuality: '360p',
      viralCategory: 'cat',
      selectedIdeaSummary: '',
      screenshotCount: 0,
      hasLogo: !hasMorningGlow,
      gateQcApproved: false,
      gateImagesApproved: false,
      playTestTargetTesters: 12,
      playTestStartDate: new Date().toISOString().slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'projects', projectId), newProj);
      const record: ProjectRecord = { id: projectId, ...newProj };
      setProjects((prev) => [record, ...prev]);
      setActiveProjectId(projectId);
      setActiveTab('audit');
      setLogo(null);
      setScreenshots([]);
      setPanelMedia({});
      setIdeas([]);
      setAuditSummary(null);
      setAuditSources([]);
      setAuditArchitecture(null);
      setAuditProtocolStages([]);
      setTesterFeedback([]);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}`);
    }
  }

  async function handleDeleteProject(id: string) {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'projects', id));
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== id);
        if (activeProjectId === id) {
          setActiveProjectId(next[0]?.id ?? null);
        }
        return next;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${id}`);
    }
  }

  function handleUpdateProjectDraft(patch: Partial<ProjectRecord>) {
    if (!activeProjectId) return;
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProjectId ? { ...p, ...patch } : p))
    );
  }

  async function persistProjectPatch(patch: Partial<ProjectRecord>) {
    if (!activeProjectId || !user) return;
    // Kemas kini UI serta-merta (optimistik) supaya semua 10 Gaya Visual, nisbah & tetapan terus bertindak balas!
    handleUpdateProjectDraft(patch);
    if (patch.selectedStyle) {
      try {
        localStorage.setItem(`lapisqc_style_${activeProjectId}`, patch.selectedStyle);
      } catch {
        // ignore
      }
    }
    const FIRESTORE_BASE_STYLES = new Set(['cinematic', 'comic', 'photorealistic', 'stylized3d']);
    const firestoreSafePatch: Partial<ProjectRecord> = { ...patch };
    if (
      firestoreSafePatch.selectedStyle &&
      !FIRESTORE_BASE_STYLES.has(firestoreSafePatch.selectedStyle)
    ) {
      firestoreSafePatch.selectedStyle = 'cinematic';
    }
    setSavingProject(true);
    try {
      await updateDoc(doc(db, 'projects', activeProjectId), {
        ...firestoreSafePatch,
        updatedAt: serverTimestamp(),
      });
      showToast(pick(UI_COPY.input.saved, lang));
    } catch {
      // Tetapan tempatan sudah dikemas kini dengan selamat
    } finally {
      setSavingProject(false);
    }
  }

  async function handleSaveProjectDetails() {
    if (!activeProject) return;
    await persistProjectPatch({
      appName: clampStr(activeProject.appName, FIELD_LIMITS.appName),
      targetUrl: clampStr(activeProject.targetUrl, FIELD_LIMITS.targetUrl),
      targetDomain: clampStr(activeProject.targetDomain, FIELD_LIMITS.targetDomain),
      brandTagline: clampStr(activeProject.brandTagline, FIELD_LIMITS.brandTagline),
      hasLogo: Boolean(logo) || Boolean(activeProject.hasLogo),
      screenshotCount: screenshots.length,
    });
  }

  async function handleRunAudit(layerFilter: 'all' | 'perf_security' | QcLayerId = 'all') {
    if (!activeProject || !user) return;
    setAuditing(true);
    setAuditError(null);
    try {
      // Auto-tangkap 6 tangkap layar aplikasi secara automatik jika ruangan tangkap layar masih kosong!
      let activeShots = screenshots;
      const cleanUrl = safeStr(activeProject.targetUrl).trim();
      if (activeShots.length === 0 && cleanUrl) {
        try {
          const brandRes = await fetch('/api/brand/auto-fetch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              targetUrl: cleanUrl,
              targetDomain: safeStr(activeProject.targetDomain).trim(),
              appName: safeStr(activeProject.appName).trim(),
            }),
          });
          if (brandRes.ok) {
            const brandData = await brandRes.json();
            if (brandData.logo && !logo) setLogo(brandData.logo);
            if (Array.isArray(brandData.appScreenshots) && brandData.appScreenshots.length > 0) {
              activeShots = brandData.appScreenshots.slice(0, 6);
              setScreenshots(activeShots);
            }
          }
        } catch {
          // teruskan audit walaupun tangkap layar gagal
        }
      }

      const res = await fetch('/api/audit/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUrl: cleanUrl,
          appName: safeStr(activeProject.appName).trim(),
          targetDomain: safeStr(activeProject.targetDomain).trim(),
          notes: extraNotes.trim(),
          layerFilter,
          screenshots: activeShots.map((s) => ({
            mimeType: s.mimeType,
            dataBase64: s.dataBase64,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Audit failed.');

      const batch = writeBatch(db);
      // Gantikan rekod audit lama bagi skop yang sama supaya jumlah isu TIDAK bertindih & berganda setiap kali audit semula!
      const itemsToReplace = qcItems.filter((old) => {
        if (layerFilter === 'all') return true;
        if (layerFilter === 'perf_security') {
          return old.layer === 'performance' || old.layer === 'security';
        }
        return old.layer === layerFilter;
      });
      for (const old of itemsToReplace) {
        batch.delete(doc(db, 'projects', activeProject.id, 'qcItems', old.id));
      }
      const keptOldItems = qcItems.filter((old) => !itemsToReplace.some((r) => r.id === old.id));

      const newItems: QcItemRecord[] = [];
      const localNow = new Date();
      for (let i = 0; i < data.items.length; i++) {
        const raw = data.items[i];
        const itemId = `qc_${Date.now()}_${i}`;
        const docPayload: Omit<QcItemRecord, 'id'> = {
          ownerId: user.uid,
          projectId: activeProject.id,
          layer: raw.layer,
          agentName: clampStr(raw.agentName, 120),
          severity: raw.severity,
          titleBm: clampStr(raw.titleBm, FIELD_LIMITS.title),
          titleEn: clampStr(raw.titleEn, FIELD_LIMITS.title),
          findingBm: clampStr(raw.findingBm, FIELD_LIMITS.finding),
          findingEn: clampStr(raw.findingEn, FIELD_LIMITS.finding),
          fixStepsBm: clampStr(raw.fixStepsBm, FIELD_LIMITS.fixSteps),
          fixStepsEn: clampStr(raw.fixStepsEn, FIELD_LIMITS.fixSteps),
          evidence: clampStr(raw.evidence, FIELD_LIMITS.evidence),
          status: 'open',
          fixNote: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, 'projects', activeProject.id, 'qcItems', itemId), docPayload);
        newItems.push({ id: itemId, ...docPayload, createdAt: localNow, updatedAt: localNow });
      }
      await batch.commit();

      const merged = [...newItems, ...keptOldItems];
      setQcItems(merged);
      setAuditSummary({ bm: data.summaryBm || '', en: data.summaryEn || '' });
      setAuditSources(Array.isArray(data.sources) ? data.sources : []);
      if (data.architectureProfile) setAuditArchitecture(data.architectureProfile);
      if (Array.isArray(data.protocolStages)) setAuditProtocolStages(data.protocolStages);

      const nextName =
        activeProject.appName === 'Projek Baharu' || activeProject.appName === 'New Project'
          ? data.detectedAppName || activeProject.appName
          : activeProject.appName;

      const mergedSummary = computeQcSummary(merged);
      const appMergedSummary = computeQcSummary(merged.filter((i) => i.layer !== 'playstore'));
      const autoApprovedQc = appMergedSummary.criticalOpen + appMergedSummary.visualOpen === 0;

      await persistProjectPatch({
        appName: clampStr(nextName, FIELD_LIMITS.appName),
        targetUrl: clampStr(activeProject.targetUrl, FIELD_LIMITS.targetUrl),
        targetDomain: clampStr(activeProject.targetDomain, FIELD_LIMITS.targetDomain),
        gateQcApproved: autoApprovedQc,
        gateImagesApproved: autoApprovedQc ? activeProject.gateImagesApproved : false,
        qcSummary: mergedSummary,
      });
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : String(err));
    } finally {
      setAuditing(false);
    }
  }

  async function handleUpdateQcItem(
    itemId: string,
    patch: Partial<Pick<QcItemRecord, 'status' | 'fixNote' | 'severity'>>
  ) {
    if (!activeProject || !user) return;
    const sanitizedPatch = {
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.severity ? { severity: patch.severity } : {}),
      ...(patch.fixNote !== undefined ? { fixNote: clampStr(patch.fixNote, FIELD_LIMITS.fixNote) } : {}),
      updatedAt: serverTimestamp(),
    };
    try {
      await updateDoc(
        doc(db, 'projects', activeProject.id, 'qcItems', itemId),
        sanitizedPatch
      );
      const localNow = new Date();
      const nextList = qcItems.map((i) =>
        i.id === itemId ? { ...i, ...patch, updatedAt: localNow } : i
      );
      setQcItems(nextList);
      const nextSummary = computeQcSummary(nextList);
      const nextAppSummary = computeQcSummary(nextList.filter((i) => i.layer !== 'playstore'));
      const stillApproved = nextAppSummary.criticalOpen + nextAppSummary.visualOpen === 0;
      await persistProjectPatch({
        qcSummary: nextSummary,
        gateQcApproved: stillApproved,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `projects/${activeProject.id}/qcItems/${itemId}`
      );
    }
  }

  async function handleAddManualQcItem(input: ManualQcIssueInput) {
    if (!activeProject || !user) return;
    const itemId = `qc_manual_${Date.now()}`;
    const layerMeta = QC_LAYERS.find((l) => l.id === input.layer);
    const payload: Omit<QcItemRecord, 'id'> = {
      ownerId: user.uid,
      projectId: activeProject.id,
      layer: input.layer,
      agentName: clampStr(layerMeta ? layerMeta.agentBm : 'Manual QA', 120),
      severity: input.severity,
      titleBm: clampStr(input.titleBm, FIELD_LIMITS.title),
      titleEn: clampStr(input.titleEn, FIELD_LIMITS.title),
      findingBm: clampStr(input.findingBm, FIELD_LIMITS.finding),
      findingEn: clampStr(input.findingEn, FIELD_LIMITS.finding),
      fixStepsBm: clampStr(input.fixStepsBm, FIELD_LIMITS.fixSteps),
      fixStepsEn: clampStr(input.fixStepsEn, FIELD_LIMITS.fixSteps),
      evidence: clampStr(input.evidence, FIELD_LIMITS.evidence) || 'Manual QA',
      status: 'open',
      fixNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'projects', activeProject.id, 'qcItems', itemId), payload);
      const localNow = new Date();
      const nextList = [
        { id: itemId, ...payload, createdAt: localNow, updatedAt: localNow },
        ...qcItems,
      ];
      setQcItems(nextList);
      const nextSummary = computeQcSummary(nextList);
      const nextAppSummary = computeQcSummary(nextList.filter((i) => i.layer !== 'playstore'));
      const stillApproved = nextAppSummary.criticalOpen + nextAppSummary.visualOpen === 0;
      await persistProjectPatch({
        qcSummary: nextSummary,
        gateQcApproved: stillApproved,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `projects/${activeProject.id}/qcItems/${itemId}`
      );
    }
  }

  async function handleDeleteQcItem(itemId: string) {
    if (!activeProject || !user) return;
    try {
      await deleteDoc(doc(db, 'projects', activeProject.id, 'qcItems', itemId));
      const nextList = qcItems.filter((i) => i.id !== itemId);
      setQcItems(nextList);
      const nextSummary = computeQcSummary(nextList);
      const stillApproved =
        activeProject.gateQcApproved &&
        nextList.length > 0 &&
        nextSummary.criticalOpen + nextSummary.visualOpen === 0;
      await persistProjectPatch({
        qcSummary: nextSummary,
        gateQcApproved: stillApproved,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `projects/${activeProject.id}/qcItems/${itemId}`
      );
    }
  }

  async function handleApproveQcGate() {
    if (!activeProject) return;
    const summary = computeQcSummary(qcItems);
    const appSummary = computeQcSummary(qcItems.filter((i) => i.layer !== 'playstore'));
    if (appSummary.criticalOpen + appSummary.visualOpen > 0) return;
    await persistProjectPatch({
      gateQcApproved: true,
      qcSummary: summary,
    });
    setActiveTab('images');
  }

  async function handleSavePlayTestDay(dayNumber: number, payload: Partial<PlayTestDayRecord>) {
    if (!activeProject || !user) return;
    const dayId = `day_${dayNumber}`;
    const existing = playTestDays.find((d) => d.dayNumber === dayNumber);
    const cleanNames = (payload.testerNames ?? existing?.testerNames ?? []).slice(0, 30);
    try {
      if (existing) {
        await updateDoc(doc(db, 'projects', activeProject.id, 'playTestDays', dayId), {
          activeTesterCount: cleanNames.length,
          testerNames: cleanNames,
          feedbackSummary: clampStr(payload.feedbackSummary, FIELD_LIMITS.feedbackSummary),
          bugReported: Boolean(payload.bugReported),
          completed: Boolean(payload.completed),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'projects', activeProject.id, 'playTestDays', dayId), {
          ownerId: user.uid,
          projectId: activeProject.id,
          dayNumber,
          activeTesterCount: cleanNames.length,
          testerNames: cleanNames,
          feedbackSummary: clampStr(payload.feedbackSummary, FIELD_LIMITS.feedbackSummary),
          bugReported: Boolean(payload.bugReported),
          completed: Boolean(payload.completed),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setPlayTestDays((prev) => {
        const nextRec: PlayTestDayRecord = {
          id: dayId,
          ownerId: user.uid,
          projectId: activeProject.id,
          dayNumber,
          activeTesterCount: cleanNames.length,
          testerNames: cleanNames,
          feedbackSummary: clampStr(payload.feedbackSummary, FIELD_LIMITS.feedbackSummary),
          bugReported: Boolean(payload.bugReported),
          completed: Boolean(payload.completed),
        };
        const without = prev.filter((d) => d.dayNumber !== dayNumber);
        return [...without, nextRec].sort((a, b) => a.dayNumber - b.dayNumber);
      });
      showToast(pick(UI_COPY.input.saved, lang));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `projects/${activeProject.id}/playTestDays/${dayId}`
      );
    }
  }

  async function handleBulkSyncPlayTestDays(testerNames: string[]) {
    if (!activeProject || !user) return;
    const cleanNames = testerNames.slice(0, 30);
    const batch = writeBatch(db);
    const nextDays: PlayTestDayRecord[] = [];

    for (let dayNumber = 1; dayNumber <= 14; dayNumber++) {
      const dayId = `day_${dayNumber}`;
      const existing = playTestDays.find((d) => d.dayNumber === dayNumber);
      const ref = doc(db, 'projects', activeProject.id, 'playTestDays', dayId);
      if (existing) {
        batch.update(ref, {
          activeTesterCount: cleanNames.length,
          testerNames: cleanNames,
          updatedAt: serverTimestamp(),
        });
        nextDays.push({
          ...existing,
          activeTesterCount: cleanNames.length,
          testerNames: cleanNames,
        });
      } else {
        const docPayload = {
          ownerId: user.uid,
          projectId: activeProject.id,
          dayNumber,
          activeTesterCount: cleanNames.length,
          testerNames: cleanNames,
          feedbackSummary: '',
          bugReported: false,
          completed: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(ref, docPayload);
        nextDays.push({
          id: dayId,
          ownerId: user.uid,
          projectId: activeProject.id,
          dayNumber,
          activeTesterCount: cleanNames.length,
          testerNames: cleanNames,
          feedbackSummary: '',
          bugReported: false,
          completed: false,
        });
      }
    }

    try {
      await batch.commit();
      setPlayTestDays(nextDays);
      showToast(pick(UI_COPY.input.saved, lang));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `projects/${activeProject.id}/playTestDays`
      );
    }
  }

  async function handleReportBugToQc(title: string, detail: string) {
    if (!activeProject || !user) return;
    const itemId = `qc_bug_${Date.now()}`;
    const payload: Omit<QcItemRecord, 'id'> = {
      ownerId: user.uid,
      projectId: activeProject.id,
      layer: 'playstore',
      agentName: 'Ejen 6 · Google Play Store',
      severity: 'critical',
      titleBm: clampStr(title, FIELD_LIMITS.title),
      titleEn: clampStr(title, FIELD_LIMITS.title),
      findingBm: clampStr(detail, FIELD_LIMITS.finding),
      findingEn: clampStr(detail, FIELD_LIMITS.finding),
      fixStepsBm: 'Selesaikan pepijat yang dilaporkan penguji tertutup dan sahkan semula.',
      fixStepsEn: 'Resolve the bug reported during closed testing and re-verify.',
      evidence: 'Closed Testing 14-Day Tracker',
      status: 'open',
      fixNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'projects', activeProject.id, 'qcItems', itemId), payload);
      const localNow = new Date();
      const nextItems = [
        { id: itemId, ...payload, createdAt: localNow, updatedAt: localNow },
        ...qcItems,
      ];
      setQcItems(nextItems);
      await persistProjectPatch({
        gateQcApproved: false,
        gateImagesApproved: false,
        qcSummary: computeQcSummary(nextItems),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `projects/${activeProject.id}/qcItems/${itemId}`
      );
    }
  }

  async function handleFindIdeas(category: string, customTopic: string) {
    setFindingIdeas(true);
    setStudioError(null);
    try {
      const res = await fetch('/api/story/ideas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          customTopic,
          actorType,
          appName: activeProject?.appName || '',
          targetDomain: 'fzhab.online',
          appBriefNote,
          excludeTitles: ideas.map((i) => i.titleBm).filter(Boolean),
          variationSeed: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to find ideas.');
      setIdeas(data.ideas);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : String(err));
    } finally {
      setFindingIdeas(false);
    }
  }

  function handleDeleteIdea(ideaId: string) {
    setIdeas((prev) => prev.filter((item) => item.id !== ideaId));
  }

  async function persistStoryPanelRecord(
    panelData: Omit<StoryPanelRecord, 'id' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>,
    existingPanels: StoryPanelRecord[]
  ): Promise<StoryPanelRecord> {
    if (!activeProject || !user) {
      throw new Error('No active project');
    }
    const panelId = `panel_${panelData.panelNumber}`;
    const ref = doc(db, 'projects', activeProject.id, 'storyPanels', panelId);
    const existing = existingPanels.find((s) => s.panelNumber === panelData.panelNumber);

    const mutableFields = {
      captionBm: clampStr(panelData.captionBm, FIELD_LIMITS.caption),
      captionEn: clampStr(panelData.captionEn, FIELD_LIMITS.caption),
      voiceoverBm: clampStr(panelData.voiceoverBm, FIELD_LIMITS.voiceover),
      voiceoverEn: clampStr(panelData.voiceoverEn, FIELD_LIMITS.voiceover),
      onScreenTextBm: clampStr(panelData.onScreenTextBm, FIELD_LIMITS.onScreenText),
      onScreenTextEn: clampStr(panelData.onScreenTextEn, FIELD_LIMITS.onScreenText),
      howToSteps: Array.isArray(panelData.howToSteps) ? panelData.howToSteps.slice(0, 4) : [],
      imagePrompt: clampStr(panelData.imagePrompt, FIELD_LIMITS.imagePrompt),
      imagePromptBm: clampStr(panelData.imagePromptBm, FIELD_LIMITS.imagePrompt),
      videoMotionPrompt: clampStr(panelData.videoMotionPrompt, FIELD_LIMITS.videoMotionPrompt),
      videoMotionPromptBm: clampStr(panelData.videoMotionPromptBm, FIELD_LIMITS.videoMotionPrompt),
      durationSeconds: Math.max(2, Math.min(120, Math.round(panelData.durationSeconds || 9))),
      timeRange: clampStr(panelData.timeRange, 20) || '0–9s',
      hasGeneratedImage: false,
      hasGeneratedVideo: false,
    };

    try {
      if (existing) {
        await updateDoc(ref, {
          ...mutableFields,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ownerId: user.uid,
          projectId: activeProject.id,
          panelNumber: panelData.panelNumber,
          role: panelData.role,
          ...mutableFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `projects/${activeProject.id}/storyPanels/${panelId}`
      );
    }

    return {
      id: panelId,
      ownerId: user.uid,
      projectId: activeProject.id,
      panelNumber: panelData.panelNumber,
      role: panelData.role,
      ...mutableFields,
      createdAt: existing?.createdAt,
    };
  }

  async function handleBuildScriptSequential(ideaText: string) {
    if (!activeProject || !user) return;
    setPlanningScript(true);
    setStudioError(null);
    setPanelMedia({});
    let runningBible = '';
    const builtPanels: StoryPanelRecord[] = [];
    let scene1ImageRef: { mimeType: string; dataBase64: string } | undefined;
    let finalTiktokPack = activeProject.tiktokPack;

    try {
      for (const sceneNumber of [1, 2, 3, 4] as const) {
        setActiveBuildingScene(sceneNumber);
        const res = await fetch('/api/story/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appName: activeProject.appName || 'My App',
            targetUrl: activeProject.targetUrl || 'https://example.com',
            targetDomain: activeProject.targetDomain || '',
            brandTagline: activeProject.brandTagline || '',
            selectedStyle: activeProject.selectedStyle,
            actorType,
            appBriefNote,
            aspectRatio: activeProject.aspectRatio,
            socialPlatform: activeProject.socialPlatform || 'tiktok',
            targetVideoDurationSeconds: activeProject.targetVideoDurationSeconds ?? 36,
            selectedIdea: ideaText,
            qcPassedCount: qcSummary.fixedCount,
            qcTotalCount: qcSummary.totalCount,
            howToHint: extraNotes,
            sceneNumber,
            characterBible: runningBible,
            previousPanels: builtPanels.map((bp) => ({
              panelNumber: bp.panelNumber,
              captionEn: bp.captionEn,
              voiceoverEn: bp.voiceoverEn,
              imagePrompt: bp.imagePrompt,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Failed to generate Scene ${sceneNumber}.`);

        if (data.characterBible && sceneNumber !== 3) {
          if (!runningBible || sceneNumber === 1) {
            runningBible = data.characterBible;
            setCharacterBible(runningBible);
          }
        }
        if (data.tiktokPack) {
          finalTiktokPack = data.tiktokPack;
        }

        const saved = await persistStoryPanelRecord(data.panel, storyPanels);
        builtPanels.push(saved);
        setStoryPanels([...builtPanels].sort((a, b) => a.panelNumber - b.panelNumber));

        // Auto-bina imej setiap babak (Babak 2 & 4 guna Imej 1 sebagai gambar rujukan watak rasmi!)
        // Jika Video 3 Promosi sudah dikunci, guna terus Video 3 yang dikunci tanpa bazir token!
        const lockedPromo = sceneNumber === 3 ? promoLibrary.find((p) => p.id === lockedPromoId) : undefined;
        if (sceneNumber === 3 && lockedPromo) {
          setPanelMedia((prev) => ({
            ...prev,
            3: {
              dataUrl: lockedPromo.imageDataUrl,
              dataBase64: lockedPromo.imageBase64,
              mimeType: lockedPromo.imageMimeType,
              videoUrl: lockedPromo.videoUrl,
            },
          }));
          void savePanelImageToVault(activeProject.id, 3, {
            dataUrl: lockedPromo.imageDataUrl,
            dataBase64: lockedPromo.imageBase64,
            mimeType: lockedPromo.imageMimeType,
          });
          void savePanelVideoToVault(activeProject.id, 3, lockedPromo.videoBlob);
        } else {
          const generated = await generateImageForPanel(saved, scene1ImageRef);
          if (sceneNumber === 1 && generated) {
            scene1ImageRef = { mimeType: generated.mimeType, dataBase64: generated.dataBase64 };
          }
        }
      }

      await persistProjectPatch({
        selectedIdeaSummary: clampStr(ideaText, FIELD_LIMITS.selectedIdeaSummary),
        ...(finalTiktokPack ? { tiktokPack: finalTiktokPack } : {}),
        gateImagesApproved: false,
      });
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : String(err));
    } finally {
      setPlanningScript(false);
      setActiveBuildingScene(null);
    }
  }

  async function handleRegenerateScene(panelNumber: 1 | 2 | 3 | 4) {
    if (!activeProject || !user) return;
    setRegeneratingScene(panelNumber);
    setStudioError(null);
    try {
      const ideaText =
        activeProject.selectedIdeaSummary ||
        ideas[0]?.titleEn ||
        'Clever ginger cat viral TikTok story for ages 12 to 50';
      const otherPanels = storyPanels
        .filter((p) => p.panelNumber !== panelNumber)
        .map((bp) => ({
          panelNumber: bp.panelNumber,
          captionEn: bp.captionEn,
          voiceoverEn: bp.voiceoverEn,
          imagePrompt: bp.imagePrompt,
        }));

      const res = await fetch('/api/story/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appName: activeProject.appName || 'My App',
          targetUrl: activeProject.targetUrl || 'https://example.com',
          targetDomain: activeProject.targetDomain || '',
          brandTagline: activeProject.brandTagline || '',
          selectedStyle: activeProject.selectedStyle,
          actorType,
          appBriefNote,
          aspectRatio: activeProject.aspectRatio,
          socialPlatform: activeProject.socialPlatform || 'tiktok',
          targetVideoDurationSeconds: activeProject.targetVideoDurationSeconds ?? 36,
          selectedIdea: ideaText,
          qcPassedCount: qcSummary.fixedCount,
          qcTotalCount: qcSummary.totalCount,
          howToHint: extraNotes,
          sceneNumber: panelNumber,
          characterBible,
          previousPanels: otherPanels,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to regenerate Scene ${panelNumber}.`);
      if (data.characterBible) setCharacterBible(data.characterBible);

      const saved = await persistStoryPanelRecord(data.panel, storyPanels);
      setStoryPanels((prev) =>
        [...prev.filter((p) => p.panelNumber !== panelNumber), saved].sort(
          (a, b) => a.panelNumber - b.panelNumber
        )
      );
      if (panelNumber === 4 && data.tiktokPack) {
        await persistProjectPatch({ tiktokPack: data.tiktokPack });
      }
      showToast(pick(UI_COPY.input.saved, lang));
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : String(err));
    } finally {
      setRegeneratingScene(null);
    }
  }

  async function handleSavePanelEdits(
    panelNumber: 1 | 2 | 3 | 4,
    patch: Partial<EditablePanelFields>
  ) {
    if (!activeProject || !user) return;
    const panelId = `panel_${panelNumber}`;
    const sanitized: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    const localPatch: Partial<StoryPanelRecord> = {};

    if (patch.captionBm !== undefined) {
      const v = clampStr(patch.captionBm, FIELD_LIMITS.caption);
      sanitized.captionBm = v;
      localPatch.captionBm = v;
    }
    if (patch.captionEn !== undefined) {
      const v = clampStr(patch.captionEn, FIELD_LIMITS.caption);
      sanitized.captionEn = v;
      localPatch.captionEn = v;
    }
    if (patch.voiceoverBm !== undefined) {
      const v = clampStr(patch.voiceoverBm, FIELD_LIMITS.voiceover);
      sanitized.voiceoverBm = v;
      localPatch.voiceoverBm = v;
    }
    if (patch.voiceoverEn !== undefined) {
      const v = clampStr(patch.voiceoverEn, FIELD_LIMITS.voiceover);
      sanitized.voiceoverEn = v;
      localPatch.voiceoverEn = v;
    }
    if (patch.onScreenTextBm !== undefined) {
      const v = clampStr(patch.onScreenTextBm, FIELD_LIMITS.onScreenText);
      sanitized.onScreenTextBm = v;
      localPatch.onScreenTextBm = v;
    }
    if (patch.onScreenTextEn !== undefined) {
      const v = clampStr(patch.onScreenTextEn, FIELD_LIMITS.onScreenText);
      sanitized.onScreenTextEn = v;
      localPatch.onScreenTextEn = v;
    }
    if (patch.imagePrompt !== undefined) {
      const v = clampStr(patch.imagePrompt, FIELD_LIMITS.imagePrompt);
      sanitized.imagePrompt = v;
      localPatch.imagePrompt = v;
    }
    if (patch.imagePromptBm !== undefined) {
      const v = clampStr(patch.imagePromptBm, FIELD_LIMITS.imagePrompt);
      sanitized.imagePromptBm = v;
      localPatch.imagePromptBm = v;
    }
    if (patch.videoMotionPrompt !== undefined) {
      const v = clampStr(patch.videoMotionPrompt, FIELD_LIMITS.videoMotionPrompt);
      sanitized.videoMotionPrompt = v;
      localPatch.videoMotionPrompt = v;
    }
    if (patch.videoMotionPromptBm !== undefined) {
      const v = clampStr(patch.videoMotionPromptBm, FIELD_LIMITS.videoMotionPrompt);
      sanitized.videoMotionPromptBm = v;
      localPatch.videoMotionPromptBm = v;
    }

    try {
      await updateDoc(
        doc(db, 'projects', activeProject.id, 'storyPanels', panelId),
        sanitized
      );
      setStoryPanels((prev) =>
        prev.map((p) => (p.panelNumber === panelNumber ? { ...p, ...localPatch } : p))
      );
      showToast(pick(UI_COPY.input.saved, lang));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `projects/${activeProject.id}/storyPanels/${panelId}`
      );
    }
  }

  async function generateImageForPanel(
    panel: StoryPanelRecord,
    charRefOverride?: { mimeType: string; dataBase64: string }
  ): Promise<{ dataUrl: string; dataBase64: string; mimeType: string } | null> {
    if (!activeProject) return null;
    const panelNumber = panel.panelNumber as 1 | 2 | 3 | 4;
    setGeneratingPanels((prev) => ({ ...prev, [panelNumber]: true }));
    setStudioError(null);
    try {
      const scene1RefBase64 =
        panelMedia[1]?.dataBase64 ||
        (typeof panelMedia[1]?.dataUrl === 'string' && panelMedia[1].dataUrl.includes(',')
          ? panelMedia[1].dataUrl.split(',')[1]
          : '');
      const charRef =
        panelNumber === 2 || panelNumber === 4
          ? charRefOverride ??
            (scene1RefBase64
              ? { mimeType: panelMedia[1]?.mimeType || 'image/png', dataBase64: scene1RefBase64 }
              : undefined)
          : undefined;

      const res = await fetch('/api/media/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: panel.imagePrompt,
          style: activeProject.selectedStyle,
          aspectRatio: activeProject.aspectRatio,
          panelNumber,
          targetUrl: activeProject.targetUrl || activeProject.targetDomain || '',
          ...(charRef ? { referenceCharacterImage: charRef } : {}),
          ...(panelNumber === 3 && logo
            ? { referenceLogo: { mimeType: logo.mimeType, dataBase64: logo.dataBase64 } }
            : {}),
          ...(panelNumber === 3 && screenshots[0]
            ? {
                referenceScreenshot: {
                  mimeType: screenshots[0].mimeType,
                  dataBase64: screenshots[0].dataBase64,
                },
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Image generation failed.');

      let finalAsset: { dataUrl: string; dataBase64: string; mimeType: string } = {
        dataUrl: data.dataUrl,
        dataBase64: data.dataBase64,
        mimeType: data.mimeType,
      };

      // Untuk Imej 3 (Promosi App): komposit tangkap layar SEBENAR aplikasi + logo rasmi ke atas latar bergaya supaya 100% tepat!
      const realAppShot = screenshots[0]?.previewUrl || data.liveScreenshotDataUrl;
      if (panelNumber === 3 && realAppShot) {
        try {
          const stepText =
            panel.howToSteps?.[0]?.actionBm ||
            panel.onScreenTextBm ||
            panel.captionBm ||
            `Buka ${activeProject.targetDomain || activeProject.appName} & cuba percuma!`;
          finalAsset = await composeRealAppPromoPanel3({
            backdropDataUrl: data.dataUrl,
            appScreenshotDataUrl: realAppShot,
            logoDataUrl: logo?.previewUrl || null,
            appName: activeProject.appName || 'Morning Glow AI',
            targetDomain: activeProject.targetDomain || activeProject.targetUrl || '',
            stepHeadline: stepText,
            aspectRatio: activeProject.aspectRatio,
          });
        } catch (compErr) {
          setStudioError(
            `Amaran komposit Imej 3: ${compErr instanceof Error ? compErr.message : 'gagal tampal tangkap layar app'}`
          );
        }
      }

      setPanelMedia((prev) => ({
        ...prev,
        [panelNumber]: finalAsset,
      }));
      void savePanelImageToVault(activeProject.id, panelNumber, finalAsset);

      await updateDoc(
        doc(db, 'projects', activeProject.id, 'storyPanels', `panel_${panelNumber}`),
        {
          hasGeneratedImage: true,
          updatedAt: serverTimestamp(),
        }
      );
      return finalAsset;
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setGeneratingPanels((prev) => ({ ...prev, [panelNumber]: false }));
    }
  }

  function handleClearPanelImage(panelNumber: 1 | 2 | 3 | 4) {
    setPanelMedia((prev) => {
      const next = { ...prev };
      delete next[panelNumber];
      return next;
    });
    showToast(lang === 'bm' ? `Imej Babak ${panelNumber} dipadam. Tekan Jana Imej untuk bina baharu.` : `Scene ${panelNumber} image removed.`);
  }

  async function handleGenerateImage(panelNumber: 1 | 2 | 3 | 4) {
    const panel = storyPanels.find((p) => p.panelNumber === panelNumber);
    if (!panel) return;
    await generateImageForPanel(panel);
  }

  async function handleGenerateAllImages() {
    await Promise.all(([1, 2, 3, 4] as const).map((n) => handleGenerateImage(n)));
  }

  async function handleBuildAllSyncMedia() {
    if (!activeProject) return;
    setBuildingSyncAll(true);
    setVideoError(null);
    try {
      // 1. Jana klip video watak bercakap untuk babak yang belum ada video
      for (const num of [1, 2, 3, 4] as const) {
        if (panelMedia[num]?.dataBase64 && !panelMedia[num]?.videoUrl) {
          await handleRenderVideo(num);
        }
      }

      // 2. Jana Suara BM (TTS) + Muzik Latar secara serentak
      const combinedBmScript = storyPanels
        .slice()
        .sort((a, b) => a.panelNumber - b.panelNumber)
        .map((p) => p.voiceoverBm || p.captionBm || '')
        .filter(Boolean)
        .join(' ... ');

      const musicPrompt = `Upbeat modern viral TikTok background music for ${activeProject.appName || 'Malaysian app'} story, warm rhythmic pop percussion, clean instrumental without vocals, friendly energetic mood for ages 12-50`;

      const errors: string[] = [];

      await Promise.all([
        combinedBmScript
          ? fetch('/api/media/tts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: combinedBmScript.slice(0, 1500),
                voice: 'Kore',
                language: 'bm',
              }),
            })
              .then(async (r) => {
                if (!r.ok) {
                  const errTxt = await r.text().catch(() => `HTTP ${r.status}`);
                  errors.push(`Suara BM gagal: ${errTxt.slice(0, 140)}`);
                  return;
                }
                const blob = await r.blob();
                const url = URL.createObjectURL(blob);
                setVaultTtsBmUrl(url);
                await saveProjectAudioToVault(activeProject.id, { ttsBmBlob: blob });
              })
              .catch((e) => {
                errors.push(`Suara BM gagal: ${e instanceof Error ? e.message : String(e)}`);
              })
          : Promise.resolve(),
        fetch('/api/media/music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: musicPrompt,
            mode: 'clip_30s',
          }),
        })
          .then(async (r) => {
            if (!r.ok) {
              const errTxt = await r.text().catch(() => `HTTP ${r.status}`);
              errors.push(`Muzik latar gagal: ${errTxt.slice(0, 140)}`);
              return;
            }
            const blob = await r.blob();
            const url = URL.createObjectURL(blob);
            setVaultBgmUrl(url);
            await saveProjectAudioToVault(activeProject.id, { bgmBlob: blob });
          })
          .catch((e) => {
            errors.push(`Muzik latar gagal: ${e instanceof Error ? e.message : String(e)}`);
          }),
      ]);

      if (errors.length > 0) {
        setVideoError(errors.join(' | '));
      } else {
        showToast(
          lang === 'bm'
            ? '⚡ Semua Video + Suara BM + Muzik Latar siap & disimpan!'
            : '⚡ All Videos + Voice + Music generated & saved!'
        );
      }
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Gagal menjana media serentak.');
    } finally {
      setBuildingSyncAll(false);
    }
  }

  async function handleExportedFinalVideo(
    blob: Blob,
    resolution: '720p' | '1080p',
    mimeType: string
  ) {
    if (!activeProject) return;
    const url = URL.createObjectURL(blob);
    setFinalVideoUrl(url);
    setFinalVideoResolution(resolution);
    setPendingFinalVideo({ blob, resolution, mimeType });
    // Simpan ke pratonton sahaja — hanya masuk ke arkib Tab 5 apabila pengguna tekan "Simpan ke Video Siap"!
    await saveFinalVideoToVault(
      activeProject.id,
      {
        blob,
        mimeType,
        resolution,
        createdAt: Date.now(),
      },
      false
    );
    showToast(
      lang === 'bm'
        ? `🎬 Video siap (${resolution})! Semak dahulu — tekan Simpan ke Tab 5 atau Padam jika tak sesuai.`
        : `🎬 Finished video (${resolution}) ready! Review and click Save to Tab 5 or Delete.`
    );
  }

  async function handleSavePendingFinalToVault() {
    if (!activeProject) return;
    if (pendingFinalVideo) {
      const savedList = await saveFinalVideoToVault(
        activeProject.id,
        {
          blob: pendingFinalVideo.blob,
          mimeType: pendingFinalVideo.mimeType,
          resolution: pendingFinalVideo.resolution,
          createdAt: Date.now(),
        },
        true
      );
      setVideoArchive(
        savedList.map((v) => ({
          id: v.id,
          dateStr: v.dateStr,
          label: v.label,
          url: URL.createObjectURL(v.blob),
          mimeType: v.mimeType,
          resolution: v.resolution,
          createdAt: v.createdAt,
        }))
      );
      setPendingFinalVideo(null);
      showToast('💾 Video cantik berjaya disimpan ke Simpanan Video (Tab 5)!');
    }
    setActiveTab('vault');
  }

  async function handleDeleteArchivedVideo(archiveId: string) {
    if (!activeProject) return;
    const nextList = await deleteArchivedVideoFromVault(activeProject.id, archiveId);
    setVideoArchive(
      nextList.map((v) => ({
        id: v.id,
        dateStr: v.dateStr,
        label: v.label,
        url: URL.createObjectURL(v.blob),
        mimeType: v.mimeType,
        resolution: v.resolution,
        createdAt: v.createdAt,
      }))
    );
    showToast('🗑️ Video telah dipadam daripada Simpanan Video.');
  }

  async function handleStartFreshVideoCampaign() {
    if (!activeProject) return;
    // Kosongkan HANYA meja kerja aktif — semua video siap dalam Tab 5 Simpanan Video kekal selamat!
    await clearActiveDraftVaultOnly(activeProject.id);
    const lockedPromo = promoLibrary.find((p) => p.id === lockedPromoId);
    setPanelMedia(
      lockedPromo
        ? {
            3: {
              dataUrl: lockedPromo.imageDataUrl,
              dataBase64: lockedPromo.imageBase64,
              mimeType: lockedPromo.imageMimeType,
              videoUrl: lockedPromo.videoUrl,
            },
          }
        : {}
    );
    if (lockedPromo) {
      void savePanelImageToVault(activeProject.id, 3, {
        dataUrl: lockedPromo.imageDataUrl,
        dataBase64: lockedPromo.imageBase64,
        mimeType: lockedPromo.imageMimeType,
      });
      void savePanelVideoToVault(activeProject.id, 3, lockedPromo.videoBlob);
    }
    setVaultBgmUrl(null);
    setVaultTtsBmUrl(null);
    setFinalVideoUrl(null);
    setIdeas([]);
    setActiveTab('images');
    showToast(
      lang === 'bm'
        ? '✨ Meja kerja bersih! Video lama selamat di Tab 5 Simpanan Video — mula cipta video baharu sekarang.'
        : '✨ Workspace cleared! Previous videos stay safely in Tab 5 Video Vault.'
    );
  }

  async function handleClearActiveVault() {
    if (!activeProject) return;
    await clearProjectVault(activeProject.id);
    setPanelMedia({});
    setVaultBgmUrl(null);
    setVaultTtsBmUrl(null);
    setFinalVideoUrl(null);
    setVideoArchive([]);
    showToast(lang === 'bm' ? 'Cache media projek dikosongkan.' : 'Project media cache cleared.');
  }

  async function handleClearOldQcIssues() {
    if (!activeProject || !user || qcItems.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const item of qcItems) {
        batch.delete(doc(db, 'projects', activeProject.id, 'qcItems', item.id));
      }
      await batch.commit();
      setQcItems([]);
      showToast(
        lang === 'bm'
          ? '🧹 Semua isu QC lama dikosongkan — sedia untuk audit bersih!'
          : '🧹 Old QC issues cleared — ready for a clean audit!'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${activeProject.id}/qcItems`);
    }
  }

  async function handleApproveImagesGate() {
    if (!activeProject) return;
    await persistProjectPatch({ gateImagesApproved: true });
    setActiveTab('video');
  }

  async function handleRenderVideo(panelNumber: 1 | 2 | 3 | 4): Promise<boolean> {
    if (!activeProject) return false;
    const panel = storyPanels.find((p) => p.panelNumber === panelNumber);
    const media = panelMedia[panelNumber];
    const resolvedBase64 =
      media?.dataBase64 ||
      (typeof media?.dataUrl === 'string' && media.dataUrl.includes(',')
        ? media.dataUrl.split(',')[1]
        : '');
    if (!panel || !resolvedBase64) return false;
    setRenderingPanels((prev) => ({ ...prev, [panelNumber]: true }));
    setVideoError(null);
    try {
      let blob: Blob;
      // Jimat 25% kos video AI: Babak 3 (Skrin App Sebenar) dijana terus daripada tangkap layar sebenar + TTS BM (RM0 kos video AI!)
      if (panelNumber === 3) {
        const realShots = screenshots
          .map((s) => s.previewUrl || (s.dataBase64 ? `data:${s.mimeType || 'image/png'};base64,${s.dataBase64}` : ''))
          .filter(Boolean);
        const fallbackShot = media?.dataUrl ? [media.dataUrl] : [];
        const shotList = realShots.length > 0 ? realShots : fallbackShot;
        let panel3TtsUrl: string | null = null;
        const panel3Script = (
          panel.voiceoverBm ||
          panel.captionBm ||
          `Cuba ${activeProject.appName || 'aplikasi kami'} secara percuma di fzhab.online.`
        ).trim();
        const matchedVoice =
          actorType === 'cat'
            ? 'Zephyr'
            : /female|woman|girl|wanita|perempuan|cik|puan/i.test(characterBible)
              ? 'Kore'
              : 'Puck';
        try {
          const ttsRes = await fetch('/api/media/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: panel3Script.slice(0, 600),
              voice: matchedVoice,
              language: 'bm',
            }),
          });
          if (ttsRes.ok) {
            panel3TtsUrl = URL.createObjectURL(await ttsRes.blob());
          }
        } catch {
          panel3TtsUrl = null;
        }
        blob = await renderRealScreenshotPromoVideo({
          screenshotDataUrls: shotList,
          logoDataUrl:
            logo?.previewUrl ||
            (logo?.dataBase64 ? `data:${logo.mimeType || 'image/png'};base64,${logo.dataBase64}` : null),
          appName: activeProject.appName || 'Bersama FZ App',
          targetDomain: 'fzhab.online',
          aspectRatio: activeProject.aspectRatio,
          durationSeconds: Math.max(4, Math.min(12, Math.round(panel.durationSeconds || 6))),
          steps: panel.howToSteps,
          fallbackCaption: panel.onScreenTextBm || panel.captionBm || '',
          ttsAudioUrl: panel3TtsUrl,
          bgmAudioUrl: vaultBgmUrl,
        });
      } else {
        const res = await fetch('/api/media/video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: resolvedBase64,
            imageMimeType: media?.mimeType || 'image/png',
            motionPrompt: panel.videoMotionPrompt,
            spokenDialogueBm: panel.voiceoverBm || panel.captionBm || '',
            actorType,
            characterBible,
            panelNumber,
            aspectRatio: activeProject.aspectRatio,
            resolution: activeProject.videoQuality,
            durationSeconds: Math.max(2, Math.min(120, Math.round(panel.durationSeconds || 6))),
            platformLabel: getSocialPlatformLabel(activeProject.socialPlatform, 'en'),
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({ error: 'Video generation failed.' }));
          throw new Error(errData.error || 'Video generation failed.');
        }
        blob = await res.blob();
      }
      const videoUrl = URL.createObjectURL(blob);
      setPanelMedia((prev) => ({
        ...prev,
        [panelNumber]: { ...prev[panelNumber], videoUrl },
      }));
      void savePanelVideoToVault(activeProject.id, panelNumber, blob);
      if (panelNumber === 3 && activeProject) {
        const promoRes = await savePromoClipToLibrary(
          activeProject.id,
          {
            label: `${activeProject.appName || 'App'} · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            imageDataUrl: media?.dataUrl || '',
            imageBase64: resolvedBase64,
            imageMimeType: media?.mimeType || 'image/png',
            videoBlob: blob,
          },
          true
        );
        setPromoLibrary(
          promoRes.list.map((p) => ({ ...p, videoUrl: URL.createObjectURL(p.videoBlob) }))
        );
        setLockedPromoId(promoRes.lockedId);
      }
      await updateDoc(
        doc(db, 'projects', activeProject.id, 'storyPanels', `panel_${panelNumber}`),
        {
          hasGeneratedVideo: true,
          updatedAt: serverTimestamp(),
        }
      );
      return true;
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      setRenderingPanels((prev) => ({ ...prev, [panelNumber]: false }));
    }
  }

  async function handleUpdatePanelDurations(
    totalSeconds: number,
    durations: [number, number, number, number],
    platformId: string,
    aspectRatio: AspectRatioId
  ) {
    if (!activeProject || !user) return;
    const schedule = computePanelSchedule(totalSeconds, durations);
    const cleanPlatform = clampStr(platformId, FIELD_LIMITS.socialPlatform) || 'tiktok';
    const safeTotal = Math.max(8, Math.min(300, Math.round(totalSeconds)));

    try {
      const batch = writeBatch(db);
      for (const slot of schedule) {
        const exists = storyPanels.some((p) => p.panelNumber === slot.panelNumber);
        if (exists) {
          batch.update(
            doc(db, 'projects', activeProject.id, 'storyPanels', `panel_${slot.panelNumber}`),
            {
              durationSeconds: slot.durationSeconds,
              timeRange: slot.timeRange,
              updatedAt: serverTimestamp(),
            }
          );
        }
      }
      await batch.commit();

      setStoryPanels((prev) =>
        prev.map((p) => {
          const slot = schedule.find((s) => s.panelNumber === p.panelNumber);
          return slot
            ? { ...p, durationSeconds: slot.durationSeconds, timeRange: slot.timeRange }
            : p;
        })
      );

      await persistProjectPatch({
        socialPlatform: cleanPlatform,
        targetVideoDurationSeconds: safeTotal,
        aspectRatio,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `projects/${activeProject.id}/storyPanels`
      );
    }
  }

  async function handleAddTesterFeedback(
    entry: Omit<TesterFeedbackRecord, 'id' | 'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'>
  ) {
    if (!activeProject || !user) return;
    const feedbackId = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const safeThemes = (entry.themes ?? [])
      .map((t) => clampStr(t, 40))
      .filter(Boolean)
      .slice(0, FIELD_LIMITS.maxFeedbackThemes);

    const docPayload = {
      ownerId: user.uid,
      projectId: activeProject.id,
      testerName: clampStr(entry.testerName, FIELD_LIMITS.testerName) || 'Tester',
      dayNumber: Math.max(1, Math.min(14, Math.round(entry.dayNumber || 1))),
      category: entry.category,
      deviceInfo: clampStr(entry.deviceInfo, FIELD_LIMITS.deviceInfo),
      rating: Math.max(1, Math.min(5, Math.round(entry.rating || 4))),
      comment: clampStr(entry.comment, FIELD_LIMITS.feedbackComment),
      sentiment: entry.sentiment,
      sentimentScore: Math.max(0, Math.min(100, Math.round(entry.sentimentScore ?? 50))),
      themes: safeThemes,
      aiSummaryBm: clampStr(entry.aiSummaryBm, FIELD_LIMITS.feedbackAiSummary),
      aiSummaryEn: clampStr(entry.aiSummaryEn, FIELD_LIMITS.feedbackAiSummary),
      actionItemBm: clampStr(entry.actionItemBm, FIELD_LIMITS.feedbackActionItem),
      actionItemEn: clampStr(entry.actionItemEn, FIELD_LIMITS.feedbackActionItem),
      resolved: Boolean(entry.resolved),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(
        doc(db, 'projects', activeProject.id, 'testerFeedback', feedbackId),
        docPayload
      );
      const localRecord: TesterFeedbackRecord = {
        id: feedbackId,
        ...docPayload,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      setTesterFeedback((prev) => [localRecord, ...prev]);
      showToast(
        lang === 'bm' ? 'Maklum balas penguji dianalisis & disimpan' : 'Tester feedback analyzed & logged'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `projects/${activeProject.id}/testerFeedback/${feedbackId}`
      );
    }
  }

  async function handleToggleFeedbackResolved(feedbackId: string, resolved: boolean) {
    if (!activeProject || !user) return;
    try {
      await updateDoc(doc(db, 'projects', activeProject.id, 'testerFeedback', feedbackId), {
        resolved,
        updatedAt: serverTimestamp(),
      });
      setTesterFeedback((prev) =>
        prev.map((item) => (item.id === feedbackId ? { ...item, resolved } : item))
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `projects/${activeProject.id}/testerFeedback/${feedbackId}`
      );
    }
  }

  async function handleDeleteTesterFeedback(feedbackId: string) {
    if (!activeProject || !user) return;
    try {
      await deleteDoc(doc(db, 'projects', activeProject.id, 'testerFeedback', feedbackId));
      setTesterFeedback((prev) => prev.filter((item) => item.id !== feedbackId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `projects/${activeProject.id}/testerFeedback/${feedbackId}`
      );
    }
  }

  async function handleApplyVoiceoverScripts(
    updates: Array<{ panelNumber: 1 | 2 | 3 | 4; voiceoverBm: string; voiceoverEn: string }>
  ) {
    if (!activeProject || !user) return;
    try {
      const batch = writeBatch(db);
      for (const u of updates) {
        const exists = storyPanels.some((p) => p.panelNumber === u.panelNumber);
        if (exists) {
          batch.update(
            doc(db, 'projects', activeProject.id, 'storyPanels', `panel_${u.panelNumber}`),
            {
              voiceoverBm: clampStr(u.voiceoverBm, FIELD_LIMITS.voiceover),
              voiceoverEn: clampStr(u.voiceoverEn, FIELD_LIMITS.voiceover),
              updatedAt: serverTimestamp(),
            }
          );
        }
      }
      await batch.commit();

      setStoryPanels((prev) =>
        prev.map((p) => {
          const match = updates.find((u) => u.panelNumber === p.panelNumber);
          return match
            ? {
                ...p,
                voiceoverBm: clampStr(match.voiceoverBm, FIELD_LIMITS.voiceover),
                voiceoverEn: clampStr(match.voiceoverEn, FIELD_LIMITS.voiceover),
              }
            : p;
        })
      );
      showToast(
        lang === 'bm'
          ? 'Skrip suara latar BM & EN disimpan ke panel cerita'
          : 'Bilingual BM & EN voiceover scripts saved to panels'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `projects/${activeProject.id}/storyPanels`
      );
    }
  }

  async function handleSelectAndLockPromo(promoId: string) {
    if (!activeProject) return;
    const found = promoLibrary.find((p) => p.id === promoId);
    if (!found) return;
    await setLockedPromoClipId(activeProject.id, promoId);
    setLockedPromoId(promoId);
    setPanelMedia((prev) => ({
      ...prev,
      3: {
        dataUrl: found.imageDataUrl,
        dataBase64: found.imageBase64,
        mimeType: found.imageMimeType,
        videoUrl: found.videoUrl,
      },
    }));
    await savePanelImageToVault(activeProject.id, 3, {
      dataUrl: found.imageDataUrl,
      dataBase64: found.imageBase64,
      mimeType: found.imageMimeType,
    });
    await savePanelVideoToVault(activeProject.id, 3, found.videoBlob);
    showToast(`🔒 Video Promosi "${found.label}" dipilih & dikunci sebagai Video 3!`);
  }

  async function handleDeletePromoFromLibrary(promoId: string) {
    if (!activeProject) return;
    const res = await deletePromoClipFromLibrary(activeProject.id, promoId);
    setPromoLibrary(res.list.map((p) => ({ ...p, videoUrl: URL.createObjectURL(p.videoBlob) })));
    setLockedPromoId(res.lockedId);
    showToast('🗑️ Video Promosi dipadam daripada simpanan.');
  }

  async function handleRebuildPromo3FromQc() {
    if (!activeProject) return;
    const panel3 = storyPanels.find((p) => p.panelNumber === 3);
    if (!panel3) return;
    await setLockedPromoClipId(activeProject.id, null);
    setLockedPromoId(null);
    await generateImageForPanel(panel3);
    await handleRenderVideo(3);
  }

  async function handleRenderAllVideos() {
    const anyMissing = ([1, 2, 3, 4] as const).some((n) => (panelMedia[n]?.dataBase64 || panelMedia[n]?.dataUrl) && !panelMedia[n]?.videoUrl);
    for (const num of [1, 2, 3, 4] as const) {
      const hasImg = Boolean(panelMedia[num]?.dataBase64 || panelMedia[num]?.dataUrl);
      if (hasImg && (!anyMissing || !panelMedia[num]?.videoUrl)) {
        await handleRenderVideo(num);
      }
    }
  }

  function handleInstantExportPlayStoreCsv() {
    if (!activeProject) return;
    const continuity = computePlayStoreContinuity(playTestDays, activeProject.playTestStartDate);
    const filename = downloadPlayStoreComplianceCsv({
      project: activeProject,
      days: playTestDays,
      feedbackEntries: testerFeedback,
      rosterNames: continuity.uniqueTesters,
    });
    setCsvJustExported(true);
    setTimeout(() => setCsvJustExported(false), 2200);
    showToast(
      lang === 'bm'
        ? `CSV pematuhan Google Play dimuat turun: ${filename}`
        : `Google Play compliance CSV downloaded: ${filename}`
    );
  }

  const navSpring = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.8 };

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex min-h-screen flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-8 border-b border-slate-200/90 bg-white/95 px-5 backdrop-blur-md dark:border-slate-800 dark:bg-[#0D1424]/95">
        <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-100">
          {UI_COPY.brand}
        </span>

        <LayoutGroup id="topbar-nav">
          <nav
            aria-label={lang === 'bm' ? 'Menu Navigasi Utama' : 'Primary Navigation'}
            onMouseLeave={() => setHoveredNavTab(null)}
            className="hidden items-center gap-1.5 text-sm font-medium md:flex"
          >
            {(
              [
                { id: 'audit', label: pick(UI_COPY.nav.audit, lang), locked: false },
                { id: 'playstore', label: pick(UI_COPY.nav.playstore, lang), locked: false },
                {
                  id: 'images',
                  label: pick(UI_COPY.nav.images, lang),
                  locked: !activeProject?.gateQcApproved,
                },
                {
                  id: 'video',
                  label: pick(UI_COPY.nav.video, lang),
                  locked: !activeProject?.gateImagesApproved,
                },
                {
                  id: 'vault',
                  label: `${pick(UI_COPY.nav.vault, lang)} (${videoArchive.length})`,
                  locked: false,
                },
              ] as const
            ).map((item) => {
              const isCurrent = activeTab === item.id;
              const isHovered = hoveredNavTab === item.id;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  onMouseEnter={() => setHoveredNavTab(item.id)}
                  onFocus={() => setHoveredNavTab(item.id)}
                  whileTap={{ scale: 0.97 }}
                  className={`relative inline-flex h-14 items-center gap-1.5 px-3 transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    isCurrent
                      ? 'text-[#4F46E5] dark:text-indigo-300'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {isHovered && (
                    <motion.span
                      layoutId="topbar-tab-hover"
                      transition={navSpring}
                      className="pointer-events-none absolute inset-x-0.5 inset-y-2.5 rounded-xl bg-slate-100/85 dark:bg-slate-800/75"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {item.locked && <Lock className="h-3 w-3 opacity-60" />}
                    {item.label}
                  </span>
                  {isCurrent && (
                    <motion.span
                      layoutId="topbar-tab-underline"
                      transition={navSpring}
                      className="absolute inset-x-2.5 bottom-0 h-[2.5px] rounded-t-full bg-[#4F46E5] dark:bg-indigo-400"
                    />
                  )}
                </motion.button>
              );
            })}
          </nav>
        </LayoutGroup>

        <div className="shrink-0">
          {!authReady ? (
            <span className="text-xs text-slate-400">{pick(UI_COPY.auth.checking, lang)}</span>
          ) : user ? (
            <button
              type="button"
              onClick={logOut}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              {pick(UI_COPY.auth.signOut, lang)}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#4F46E5] px-4 text-xs font-medium text-white transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5" />
              {pick(UI_COPY.auth.signIn, lang)}
            </button>
          )}
        </div>
      </header>

      {/* Workspace Utility Toolbar (Breadcrumbs · Instant CSV Export · Language · 3-Mode Theme Switcher) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-[#F8FAFC] px-5 py-2 dark:border-slate-800/90 dark:bg-[#0B1120]">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-200">
            {activeProject ? activeProject.appName || activeProject.targetUrl || '—' : UI_COPY.brand}
          </span>
          <span aria-hidden="true">/</span>
          <span>{pick(UI_COPY.nav[activeTab], lang)}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Instant Play Store Compliance CSV Export */}
          {user && activeProject && !loadingProjects && (
            <motion.button
              type="button"
              onClick={handleInstantExportPlayStoreCsv}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={navSpring}
              title={
                lang === 'bm'
                  ? 'Muat turun segera CSV log aktiviti penguji 14 hari & analitik sentimen untuk semakan Google Play Store'
                  : 'Instantly download 14-day tester activity log & sentiment analytics CSV for Google Play review'
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                csvJustExported
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-emerald-200/90 bg-white text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50 dark:border-emerald-900/80 dark:bg-slate-900 dark:text-emerald-400 dark:hover:bg-emerald-950/50'
              }`}
            >
              {csvJustExported ? (
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <FileDown className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>
                {csvJustExported
                  ? lang === 'bm'
                    ? 'CSV Dimuat Turun'
                    : 'CSV Exported'
                  : lang === 'bm'
                    ? 'Eksport CSV Play Store'
                    : 'Play Store CSV'}
              </span>
            </motion.button>
          )}

          {/* Bilingual Switcher */}
          <LayoutGroup id="toolbar-lang-switcher">
            <div className="flex items-center gap-0.5 rounded-lg bg-slate-200/75 p-0.5 dark:bg-slate-800/90">
              {(['bm', 'en'] as UiLang[]).map((code) => {
                const active = lang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={`relative rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'text-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="lang-mode-active"
                        transition={navSpring}
                        className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-slate-900"
                      />
                    )}
                    <span className="relative z-10">{code.toUpperCase()}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>

          {/* 3-Mode Theme Switcher (Light / Dark / System) */}
          <LayoutGroup id="toolbar-theme-switcher">
            <div
              role="group"
              aria-label={lang === 'bm' ? 'Pilihan Mod Tema' : 'Theme Mode Switcher'}
              className="flex items-center gap-0.5 rounded-lg bg-slate-200/75 p-0.5 dark:bg-slate-800/90"
            >
              {(
                [
                  { id: 'light', icon: Sun, bm: 'Cerah', en: 'Light' },
                  { id: 'dark', icon: Moon, bm: 'Gelap', en: 'Dark' },
                  { id: 'system', icon: Monitor, bm: 'Sistem', en: 'System' },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setThemeMode(opt.id)}
                    className={`relative inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'text-[#4F46E5] dark:text-indigo-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="theme-mode-active"
                        transition={navSpring}
                        className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-slate-900"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1">
                      <Icon className="h-3 w-3" />
                      <span className="hidden sm:inline">{lang === 'bm' ? opt.bm : opt.en}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>
        </div>
      </div>

      {/* Main Content */}
      {!user ? (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-16">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="grid items-center gap-12 lg:grid-cols-12"
          >
            <div className="lg:col-span-7">
              <h1
                style={{ textWrap: 'balance' }}
                className="text-4xl font-bold leading-tight tracking-tight text-slate-900 sm:text-5xl dark:text-slate-100"
              >
                {pick(UI_COPY.hero.title, lang)}
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {pick(UI_COPY.hero.subtitle, lang)}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => signInWithGoogle()}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#4F46E5] px-6 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
                >
                  {pick(UI_COPY.auth.signIn, lang)}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDomainGuideOpen(true)}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Globe className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
                  {pick(UI_COPY.sidebar.domainGuide, lang)}
                </button>
              </div>

              <div className="mt-10 grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-3 dark:border-slate-800">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {pick(UI_COPY.hero.gate1, lang)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'bm'
                      ? 'Ralat · UI tak cantik · Play Store'
                      : 'Bugs · UI polish · Play Store'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {pick(UI_COPY.hero.gate2, lang)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'bm'
                      ? '4 gaya visual + bukti ujian'
                      : '4 visual styles + trust proof'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {pick(UI_COPY.hero.gate3, lang)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'bm'
                      ? '4 × 9s → 1 domain utama'
                      : '4 × 9s → 1 main domain'}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              {[
                { src: '/images/style-cinematic.jpg', label: 'Sinematik' },
                { src: '/images/style-comic.jpg', label: 'Komik / Manga' },
                { src: '/images/style-photo.jpg', label: 'Foto Realistik' },
                { src: '/images/style-3d.jpg', label: 'Animasi 3D' },
              ].map((card) => (
                <div
                  key={card.src}
                  className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <img
                    src={card.src}
                    alt={card.label}
                    referrerPolicy="no-referrer"
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 py-2">
                    <p className="text-xs font-medium text-white">{card.label}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </main>
      ) : (
        <div className="flex flex-1 flex-col lg:flex-row">
          <ProjectSidebar
            projects={projects}
            activeProjectId={activeProjectId}
            activeTab={activeTab}
            collapsed={sidebarCollapsed}
            gateQcApproved={activeProject?.gateQcApproved}
            gateImagesApproved={activeProject?.gateImagesApproved}
            onToggleCollapse={handleToggleSidebarCollapse}
            onSelectTab={setActiveTab}
            onSelectProject={(id) => {
              setActiveProjectId(id);
              setPanelMedia({});
              setIdeas([]);
            }}
            onNewProject={handleCreateNewProject}
            onDeleteProject={handleDeleteProject}
            onOpenDomainGuide={() => setDomainGuideOpen(true)}
            lang={lang}
          />

          <main className="flex-1 overflow-y-auto px-4 py-6 md:px-7 md:py-7">
            <div className="mx-auto w-full max-w-[1360px]">
              {/* Mobile Tab Switcher */}
              <LayoutGroup id="mobile-nav-switcher">
                <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-slate-200/75 p-1 md:hidden dark:bg-slate-800/90">
                  {(['audit', 'playstore', 'images', 'video', 'vault'] as WorkspaceTabId[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setActiveTab(t)}
                      className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        activeTab === t
                          ? 'text-[#4F46E5] dark:text-indigo-300'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {activeTab === t && (
                        <motion.span
                          layoutId="mobile-tab-active"
                          transition={navSpring}
                          className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-slate-900"
                        />
                      )}
                      <span className="relative z-10">{pick(UI_COPY.nav[t], lang)}</span>
                    </button>
                  ))}
                </div>
              </LayoutGroup>

              {activeProject && !loadingProjects && activeTab === 'audit' && (
                <BentoOverviewStrip
                  project={activeProject}
                  qcItems={qcItems}
                  playTestDays={playTestDays}
                  testerFeedback={testerFeedback}
                  storyPanels={storyPanels}
                  activeTab={activeTab}
                  lang={lang}
                  onSelectTab={setActiveTab}
                  onExportPlayStoreCsv={handleInstantExportPlayStoreCsv}
                />
              )}

              {loadingProjects ? (
                <div className="bento-card flex items-center justify-center py-24 text-slate-500">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#4F46E5]" />
                  {lang === 'bm' ? 'Memuat projek...' : 'Loading projects...'}
                </div>
              ) : !activeProject ? (
                <div className="bento-card bento-hero-tint mx-auto max-w-lg p-10 text-center">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {pick(UI_COPY.hero.title, lang)}
                  </h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                    {pick(UI_COPY.auth.signInPromptBody, lang)}
                  </p>
                  <button
                    type="button"
                    onClick={handleCreateNewProject}
                    className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-[#4F46E5] px-5 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
                  >
                    {pick(UI_COPY.hero.cta, lang)}
                  </button>
                </div>
              ) : (
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${activeProject.id}-${activeTab}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {activeTab === 'audit' ? (
                      <AuditQcView
                        project={activeProject}
                        qcItems={qcItems}
                        logo={logo}
                        screenshots={screenshots}
                        extraNotes={extraNotes}
                        auditing={auditing}
                        auditError={auditError}
                        auditSources={auditSources}
                        auditSummary={auditSummary}
                        architectureProfile={auditArchitecture}
                        protocolStages={auditProtocolStages}
                        savingProject={savingProject}
                        lang={lang}
                        onUpdateProjectDraft={handleUpdateProjectDraft}
                        onSaveProjectDetails={handleSaveProjectDetails}
                        onChangeLogo={setLogo}
                        onChangeScreenshots={setScreenshots}
                        onChangeExtraNotes={setExtraNotes}
                        onRunAudit={handleRunAudit}
                        onUpdateQcItem={handleUpdateQcItem}
                        onAddManualQcItem={handleAddManualQcItem}
                        onDeleteQcItem={handleDeleteQcItem}
                        onClearOldQcIssues={handleClearOldQcIssues}
                        onApproveGate={handleApproveQcGate}
                      />
                    ) : activeTab === 'playstore' ? (
                      <PlayStoreTrackerView
                        project={activeProject}
                        days={playTestDays}
                        qcItems={qcItems}
                        feedbackEntries={testerFeedback}
                        isLiveSynced={playDaysLiveSynced}
                        auditingPlayStore={auditing}
                        lang={lang}
                        onUpdateProjectSettings={persistProjectPatch}
                        onSaveDay={handleSavePlayTestDay}
                        onBulkSyncRoster={handleBulkSyncPlayTestDays}
                        onReportBugToQc={handleReportBugToQc}
                        onRunPlayStoreAudit={() => handleRunAudit('playstore')}
                        onMarkPlayStoreQcFixed={(itemId, note) =>
                          handleUpdateQcItem(itemId, { status: 'fixed', fixNote: note })
                        }
                        onAddFeedback={handleAddTesterFeedback}
                        onToggleFeedbackResolved={handleToggleFeedbackResolved}
                        onDeleteFeedback={handleDeleteTesterFeedback}
                      />
                    ) : activeTab === 'images' ? (
                      <ImageStudioView
                        project={activeProject}
                        qcSummary={qcSummary}
                        panels={storyPanels}
                        panelMedia={panelMedia}
                        characterBible={characterBible}
                        logo={logo}
                        screenshots={screenshots}
                        ideas={ideas}
                        findingIdeas={findingIdeas}
                        planningScript={planningScript}
                        activeBuildingScene={activeBuildingScene}
                        regeneratingScene={regeneratingScene}
                        generatingPanels={generatingPanels}
                        renderingPanels={renderingPanels}
                        studioError={studioError || videoError}
                        lang={lang}
                        actorType={actorType}
                        onChangeActorType={setActorType}
                        appBriefNote={appBriefNote}
                        analyzingBrief={analyzingBrief}
                        onChangeAppBriefNote={handleChangeAppBriefNote}
                        onAnalyzeAndLockAppBrief={handleAnalyzeAndLockAppBrief}
                        onGoToQc={() => setActiveTab('audit')}
                        onUpdateProject={persistProjectPatch}
                        onFindIdeas={handleFindIdeas}
                        onDeleteIdea={handleDeleteIdea}
                        onBuildScriptSequential={handleBuildScriptSequential}
                        onRegenerateScene={handleRegenerateScene}
                        onSavePanelEdits={handleSavePanelEdits}
                        onGenerateImage={handleGenerateImage}
                        onGenerateAllImages={handleGenerateAllImages}
                        onClearPanelImage={handleClearPanelImage}
                        onRenderVideo={handleRenderVideo}
                        onRenderAllVideos={handleRenderAllVideos}
                        onChangeScreenshots={setScreenshots}
                        onApproveImagesGate={handleApproveImagesGate}
                      />
                    ) : activeTab === 'vault' ? (
                      <FinishedVideoVaultView
                        project={activeProject}
                        videoArchive={videoArchive}
                        promoLibrary={promoLibrary}
                        lockedPromoId={lockedPromoId}
                        onSelectAndLockPromo={handleSelectAndLockPromo}
                        onDeletePromoFromLibrary={handleDeletePromoFromLibrary}
                        onRebuildPromo3FromQc={handleRebuildPromo3FromQc}
                        lang={lang}
                        onStartFreshVideo={handleStartFreshVideoCampaign}
                        onGoToVideoEditor={() => setActiveTab('video')}
                        onDeleteArchivedVideo={handleDeleteArchivedVideo}
                      />
                    ) : (
                      <VideoStudioView
                        key={activeProject.id}
                        project={activeProject}
                        panels={storyPanels}
                        panelMedia={panelMedia}
                        logo={logo}
                        renderingPanels={renderingPanels}
                        videoError={videoError}
                        lang={lang}
                        onGoToImages={() => setActiveTab('images')}
                        onUpdateProject={persistProjectPatch}
                        onUpdatePanelDurations={handleUpdatePanelDurations}
                        onApplyVoiceoverScripts={handleApplyVoiceoverScripts}
                        onRenderVideo={handleRenderVideo}
                        onClearClipVideo={(n) => {
                          setPanelMedia((prev) => {
                            const curr = prev[n];
                            if (!curr) return prev;
                            const { videoUrl: _removed, ...rest } = curr;
                            void _removed;
                            return { ...prev, [n]: rest };
                          });
                          showToast(`🗑️ Video ${n} dipadam — anda boleh edit & jana semula.`);
                        }}
                        onRenderAllVideos={handleRenderAllVideos}
                        bgmUrl={vaultBgmUrl}
                        ttsBmUrl={vaultTtsBmUrl}
                        finalVideoUrl={finalVideoUrl}
                        finalVideoResolution={finalVideoResolution}
                        videoArchive={videoArchive}
                        promoLibrary={promoLibrary}
                        lockedPromoId={lockedPromoId}
                        onSelectAndLockPromo={handleSelectAndLockPromo}
                        onDeletePromoFromLibrary={handleDeletePromoFromLibrary}
                        onRebuildPromo3FromQc={handleRebuildPromo3FromQc}
                        buildingSyncAll={buildingSyncAll}
                        onBuildAllSyncMedia={handleBuildAllSyncMedia}
                        onExportedFinalVideo={handleExportedFinalVideo}
                        onDeleteFinalVideo={() => {
                          setFinalVideoUrl(null);
                          setPendingFinalVideo(null);
                          showToast(lang === 'bm' ? 'Video akhir dipadam daripada pratonton.' : 'Final video removed.');
                        }}
                        onGoToVault={() => void handleSavePendingFinalToVault()}
                        onClearVault={handleClearActiveVault}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          </main>
        </div>
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-xs font-medium text-emerald-700 shadow-lg dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-400"
          >
            <CheckCircle2 className="h-4 w-4" />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <DomainGuideModal
        open={domainGuideOpen}
        onClose={() => setDomainGuideOpen(false)}
        lang={lang}
      />
    </div>
    </MotionConfig>
  );
}
