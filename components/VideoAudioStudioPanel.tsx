'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Loader2,
  Mic,
  Music,
  Play,
  Save,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import {
  AudioDirectorPlan,
  LanguageMode,
  ProjectRecord,
  StoryPanelRecord,
  UiLang,
} from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';
import { triggerDownload } from '@/lib/mediaClient';
import { VoiceoverWaveformPlayer, WaveformSceneSlot } from './VoiceoverWaveformPlayer';

interface ScheduleSlot {
  panelNumber: 1 | 2 | 3 | 4;
  durationSeconds: number;
  startSec: number;
  endSec: number;
  timeRange: string;
}

interface VideoAudioStudioPanelProps {
  project: ProjectRecord;
  panels: StoryPanelRecord[];
  schedule: ScheduleSlot[];
  totalSeconds: number;
  platformLabel: string;
  lang: UiLang;
  onApplyVoiceoverScripts: (
    updates: Array<{ panelNumber: 1 | 2 | 3 | 4; voiceoverBm: string; voiceoverEn: string }>
  ) => Promise<void>;
}

const MUSIC_MOODS = [
  { id: 'upbeat_viral', bm: 'Pop Viral Ceria (TikTok)', en: 'Upbeat Viral Pop (TikTok)' },
  { id: 'playful_comedy', bm: 'Komedi Ceria & Lucu', en: 'Playful Comedy / Quirky' },
  { id: 'warm_story', bm: 'Akustik Emosi & Hangat', en: 'Warm Acoustic Storytelling' },
  { id: 'suspense_twist', bm: 'Misteri Ringan & Plot Twist', en: 'Light Mystery & Plot Twist' },
  { id: 'modern_tech', bm: 'Moden & Promosi App', en: 'Modern App Promo / Future Bass' },
] as const;

const VOICE_PERSONAS = [
  { id: 'friendly_energetic', bm: 'Mesra & Bertenaga (TikTok)', en: 'Friendly & Energetic (TikTok)' },
  { id: 'storyteller_warm', bm: 'Pencerita Hangat & Santai', en: 'Warm Natural Storyteller' },
  { id: 'fast_tiktok_hook', bm: 'Pantas & Punchy (Hook Viral)', en: 'Fast & Punchy (Viral Hook)' },
  { id: 'trusted_reviewer', bm: 'Pengulas App Diyakini', en: 'Trusted App Reviewer' },
] as const;

const TTS_VOICES = ['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir'] as const;
type TtsVoiceId = (typeof TTS_VOICES)[number];

export function VideoAudioStudioPanel({
  project,
  panels,
  schedule,
  totalSeconds,
  platformLabel,
  lang,
  onApplyVoiceoverScripts,
}: VideoAudioStudioPanelProps) {
  const [moodPreset, setMoodPreset] = useState<string>('upbeat_viral');
  const [voicePersona, setVoicePersona] = useState<string>('friendly_energetic');
  const [customMusicNotes, setCustomMusicNotes] = useState('');
  const [scriptView, setScriptView] = useState<LanguageMode>('both');

  const [plan, setPlan] = useState<AudioDirectorPlan | null>(null);
  const [musicPromptDraft, setMusicPromptDraft] = useState('');
  const [sceneVoiceDrafts, setSceneVoiceDrafts] = useState<
    Record<number, { bm: string; en: string }>
  >({});

  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [savingScripts, setSavingScripts] = useState(false);
  const [savedScriptsToast, setSavedScriptsToast] = useState(false);

  const [musicMode, setMusicMode] = useState<'clip_30s' | 'full_song'>(
    totalSeconds > 40 ? 'full_song' : 'clip_30s'
  );
  const [generatingMusic, setGeneratingMusic] = useState(false);
  const [bgmAudioUrl, setBgmAudioUrl] = useState<string | null>(null);
  const [bgmModelUsed, setBgmModelUsed] = useState<string | null>(null);

  const [voiceBm, setVoiceBm] = useState<TtsVoiceId>('Kore');
  const [voiceEn, setVoiceEn] = useState<TtsVoiceId>('Puck');
  const [generatingTtsBm, setGeneratingTtsBm] = useState(false);
  const [generatingTtsEn, setGeneratingTtsEn] = useState(false);
  const [ttsBmUrl, setTtsBmUrl] = useState<string | null>(null);
  const [ttsEnUrl, setTtsEnUrl] = useState<string | null>(null);

  const [mixLang, setMixLang] = useState<'bm' | 'en'>(lang);
  const [playingMix, setPlayingMix] = useState(false);
  const [bgmVolume, setBgmVolume] = useState(0.25);

  const [audioError, setAudioError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const voiceRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  function trackBlobUrl(blob: Blob, prevUrl: string | null): string {
    if (prevUrl) {
      URL.revokeObjectURL(prevUrl);
      objectUrlsRef.current = objectUrlsRef.current.filter((u) => u !== prevUrl);
    }
    const next = URL.createObjectURL(blob);
    objectUrlsRef.current.push(next);
    return next;
  }

  function getSceneVoice(panelNum: 1 | 2 | 3 | 4): { bm: string; en: string } {
    const draft = sceneVoiceDrafts[panelNum];
    if (draft) return draft;
    const planScene = plan?.scenes.find((s) => s.panelNumber === panelNum);
    if (planScene) return { bm: planScene.voiceoverBm, en: planScene.voiceoverEn };
    const panel = panels.find((p) => p.panelNumber === panelNum);
    return {
      bm: panel?.voiceoverBm ?? '',
      en: panel?.voiceoverEn ?? '',
    };
  }

  const combinedNarrationBm = ([1, 2, 3, 4] as const)
    .map((n) => getSceneVoice(n).bm.trim())
    .filter(Boolean)
    .join(' ');

  const combinedNarrationEn = ([1, 2, 3, 4] as const)
    .map((n) => getSceneVoice(n).en.trim())
    .filter(Boolean)
    .join(' ');

  async function handleGenerateAudioPlan() {
    if (panels.length !== 4) {
      setAudioError(
        lang === 'bm'
          ? 'Lengkapkan 4 panel cerita terlebih dahulu untuk menjana skrip suara & muzik.'
          : 'Create all 4 story panels first to generate the synchronized voiceover & music plan.'
      );
      return;
    }

    setGeneratingPlan(true);
    setAudioError(null);
    try {
      const res = await fetch('/api/media/voiceover-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appName: project.appName || project.targetUrl || 'App',
          targetDomain: project.targetDomain || project.targetUrl || '',
          platformLabel,
          totalDurationSeconds: totalSeconds,
          moodPreset,
          voicePersona,
          customMusicNotes: customMusicNotes.trim(),
          panels: panels.map((p, idx) => ({
            panelNumber: p.panelNumber,
            timeRange: schedule[idx]?.timeRange ?? p.timeRange,
            durationSeconds: schedule[idx]?.durationSeconds ?? p.durationSeconds ?? 9,
            role: p.role,
            captionBm: p.captionBm,
            captionEn: p.captionEn,
            onScreenTextBm: p.onScreenTextBm,
            onScreenTextEn: p.onScreenTextEn,
            voiceoverBm: p.voiceoverBm,
            voiceoverEn: p.voiceoverEn,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate audio director plan.');

      const generatedPlan = data.plan as AudioDirectorPlan;
      setPlan(generatedPlan);
      setMusicPromptDraft(generatedPlan.musicPromptEn);
      setVoiceBm(generatedPlan.recommendedVoiceBm);
      setVoiceEn(generatedPlan.recommendedVoiceEn);
      const nextDrafts: Record<number, { bm: string; en: string }> = {};
      for (const sc of generatedPlan.scenes) {
        nextDrafts[sc.panelNumber] = { bm: sc.voiceoverBm, en: sc.voiceoverEn };
      }
      setSceneVoiceDrafts(nextDrafts);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Audio plan generation failed.');
    } finally {
      setGeneratingPlan(false);
    }
  }

  async function handleSaveVoiceoverToPanels() {
    setSavingScripts(true);
    setAudioError(null);
    try {
      const updates = ([1, 2, 3, 4] as const).map((num) => {
        const v = getSceneVoice(num);
        return {
          panelNumber: num,
          voiceoverBm: v.bm,
          voiceoverEn: v.en,
        };
      });
      await onApplyVoiceoverScripts(updates);
      setSavedScriptsToast(true);
      setTimeout(() => setSavedScriptsToast(false), 2500);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Failed to save voiceover scripts.');
    } finally {
      setSavingScripts(false);
    }
  }

  async function handleGenerateBackgroundMusic() {
    const promptToUse =
      musicPromptDraft.trim() ||
      `Upbeat ${moodPreset.replace('_', ' ')} instrumental background track for a ${totalSeconds}-second ${platformLabel} viral story and app demo`;

    setGeneratingMusic(true);
    setAudioError(null);
    try {
      const res = await fetch('/api/media/music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptToUse,
          durationSeconds: totalSeconds,
          mode: musicMode,
          bpm: plan?.bpm,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Music generation failed (HTTP ${res.status}).`);
      }
      const modelHeader = res.headers.get('X-Lyria-Model');
      const blob = await res.blob();
      const nextUrl = trackBlobUrl(blob, bgmAudioUrl);
      setBgmAudioUrl(nextUrl);
      setBgmModelUsed(modelHeader || (musicMode === 'full_song' ? 'lyria-4' : 'lyria-3-clip-preview'));
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Failed to generate background music.');
    } finally {
      setGeneratingMusic(false);
    }
  }

  async function handleSynthesizeVoiceover(targetLang: 'bm' | 'en') {
    const text = targetLang === 'bm' ? combinedNarrationBm : combinedNarrationEn;
    if (!text || text.length < 3) {
      setAudioError(
        lang === 'bm'
          ? 'Skrip suara latar masih kosong. Jana skrip dahulu atau taip teks suara latar.'
          : 'Voiceover script is empty. Generate the script first or enter narration text.'
      );
      return;
    }

    const personaObj = VOICE_PERSONAS.find((v) => v.id === voicePersona);
    const styleDesc = personaObj ? personaObj.en : 'Friendly and energetic TikTok narrator';

    if (targetLang === 'bm') setGeneratingTtsBm(true);
    else setGeneratingTtsEn(true);
    setAudioError(null);

    try {
      const res = await fetch('/api/media/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          language: targetLang,
          voice: targetLang === 'bm' ? voiceBm : voiceEn,
          style: `${styleDesc}, natural ${targetLang === 'bm' ? 'Malaysian Bahasa Malaysia' : 'English'} pronunciation`,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Voice synthesis failed (HTTP ${res.status}).`);
      }
      const blob = await res.blob();
      if (targetLang === 'bm') {
        setTtsBmUrl((prev) => trackBlobUrl(blob, prev));
      } else {
        setTtsEnUrl((prev) => trackBlobUrl(blob, prev));
      }
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Voiceover synthesis failed.');
    } finally {
      if (targetLang === 'bm') setGeneratingTtsBm(false);
      else setGeneratingTtsEn(false);
    }
  }

  function handleTogglePreviewMix() {
    const activeVoiceUrl = mixLang === 'bm' ? ttsBmUrl : ttsEnUrl;
    if (playingMix) {
      bgmRef.current?.pause();
      voiceRef.current?.pause();
      setPlayingMix(false);
      return;
    }

    if (bgmRef.current && bgmAudioUrl) {
      bgmRef.current.currentTime = 0;
      bgmRef.current.volume = bgmVolume;
      void bgmRef.current.play().catch(() => {});
    }
    if (voiceRef.current && activeVoiceUrl) {
      voiceRef.current.currentTime = 0;
      voiceRef.current.volume = 1;
      void voiceRef.current.play().catch(() => {});
    }
    setPlayingMix(true);
  }

  function handleCopy(key: string, text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  const fullFormattedScript = ([1, 2, 3, 4] as const)
    .map((num, idx) => {
      const slot = schedule[idx];
      const v = getSceneVoice(num);
      return `[Clip ${num} · ${slot?.timeRange ?? ''}]\nBM: ${v.bm}\nEN: ${v.en}`;
    })
    .join('\n\n');

  const waveformScenes: WaveformSceneSlot[] = ([1, 2, 3, 4] as const).map((num, idx) => {
    const slot = schedule[idx];
    const v = getSceneVoice(num);
    return {
      panelNumber: num,
      durationSeconds: slot?.durationSeconds ?? 9,
      startSec: slot?.startSec ?? idx * 9,
      endSec: slot?.endSec ?? (idx + 1) * 9,
      timeRange: slot?.timeRange ?? `${idx * 9}s-${(idx + 1) * 9}s`,
      voiceoverBm: v.bm,
      voiceoverEn: v.en,
    };
  });

  const canPreviewMix = Boolean(bgmAudioUrl || ttsBmUrl || ttsEnUrl);

  return (
    <section className="bento-card p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <Music className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
            {pick(UI_COPY.video.audioStudioTitle, lang)}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {pick(UI_COPY.video.audioStudioSubtitle, lang)}
          </p>
        </div>

        <button
          type="button"
          disabled={generatingPlan || panels.length !== 4}
          onClick={handleGenerateAudioPlan}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#4F46E5] px-4 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
        >
          {generatingPlan ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          {pick(UI_COPY.video.generateAudioPlanBtn, lang)}
        </button>
      </div>

      {/* Mood, Persona & Custom Direction Controls */}
      <div className="mt-5 grid gap-4 border-t border-slate-200 pt-5 md:grid-cols-3 dark:border-slate-800">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
            {lang === 'bm' ? 'Mood Muzik Latar' : 'Background Music Mood'}
          </label>
          <select
            value={moodPreset}
            onChange={(e) => setMoodPreset(e.target.value)}
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {MUSIC_MOODS.map((m) => (
              <option key={m.id} value={m.id}>
                {lang === 'bm' ? m.bm : m.en}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
            {lang === 'bm' ? 'Gaya Penyampaian Suara Latar' : 'Voiceover Delivery Persona'}
          </label>
          <select
            value={voicePersona}
            onChange={(e) => setVoicePersona(e.target.value)}
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {VOICE_PERSONAS.map((vp) => (
              <option key={vp.id} value={vp.id}>
                {lang === 'bm' ? vp.bm : vp.en}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
            {lang === 'bm' ? 'Nota Instrumen / Tempo (Pilihan)' : 'Custom Instrument / Tempo Notes'}
          </label>
          <input
            type="text"
            maxLength={300}
            value={customMusicNotes}
            onChange={(e) => setCustomMusicNotes(e.target.value)}
            placeholder={
              lang === 'bm'
                ? 'cth. gitar akustik + beat drop lembut saat ke-18'
                : 'e.g. acoustic guitar + soft beat lift at 18s'
            }
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </div>

      {audioError && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{audioError}</span>
        </div>
      )}

      {/* Interactive Voiceover Audio Waveform Preview Player */}
      <div className="mt-5">
        <VoiceoverWaveformPlayer
          ttsBmUrl={ttsBmUrl}
          ttsEnUrl={ttsEnUrl}
          bgmAudioUrl={bgmAudioUrl}
          scenes={waveformScenes}
          totalSeconds={totalSeconds}
          lang={lang}
          onSynthesizeRequested={(targetLang) => {
            void handleSynthesizeVoiceover(targetLang);
          }}
          synthesizingBm={generatingTtsBm}
          synthesizingEn={generatingTtsEn}
        />
      </div>

      {/* Two-Column Production Deck: Left = AI Background Music (Lyria), Right = Bilingual Voiceover + TTS */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left: AI Background Music Generator (Lyria) */}
        <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-950">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Music className="h-3.5 w-3.5 text-[#2563EB]" />
                {lang === 'bm' ? 'Muzik Latar AI (Lyria Instrumental)' : 'AI Background Music (Lyria Instrumental)'}
              </span>
              {plan && (
                <span className="font-mono text-[11px] text-[#2563EB] tabular-nums dark:text-blue-400">
                  {plan.bpm} BPM · Drop @{plan.beatDropSecond}s
                </span>
              )}
            </div>

            {plan && (
              <div className="mt-2.5 rounded-md border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'bm' ? plan.musicTitleBm : plan.musicTitleEn}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {plan.genreMood}
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {lang === 'bm' ? plan.energyArcBm : plan.energyArcEn}
                </p>
              </div>
            )}

            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between">
                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'bm' ? 'Prompt Muzik Lyria (Boleh Sunting)' : 'Lyria Music Prompt (Editable)'}
                </label>
                <div className="flex items-center gap-0.5 rounded bg-slate-200/70 p-0.5 dark:bg-slate-800">
                  {(
                    [
                      { id: 'clip_30s', label: '30s Loop' },
                      { id: 'full_song', label: 'Full 45s+' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMusicMode(opt.id)}
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-medium ${
                        musicMode === opt.id
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                          : 'text-slate-500'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={4}
                maxLength={1200}
                value={musicPromptDraft}
                onChange={(e) => setMusicPromptDraft(e.target.value)}
                placeholder={
                  lang === 'bm'
                    ? 'Klik "Jana Skrip Suara & Arah Muzik AI" atau tulis prompt muzik instrumental anda di sini...'
                    : 'Click "Generate AI Voiceover & Music Plan" or write your instrumental Lyria prompt here...'
                }
                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="button"
              disabled={generatingMusic}
              onClick={handleGenerateBackgroundMusic}
              className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
            >
              {generatingMusic ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {lang === 'bm' ? 'Menjana muzik Lyria (15–45s)...' : 'Composing Lyria music (15–45s)...'}
                </>
              ) : (
                <>
                  <Music className="h-3.5 w-3.5" />
                  {pick(UI_COPY.video.generateBgmBtn, lang)}
                </>
              )}
            </button>

            {bgmAudioUrl && (
              <div className="mt-3 rounded-lg border border-emerald-200 bg-white p-3 dark:border-emerald-900/60 dark:bg-slate-900">
                <div className="mb-2 flex items-center justify-between text-[11px]">
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    BGM Ready · {bgmModelUsed}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        bgmAudioUrl,
                        `lapisqc-bgm-${totalSeconds}s.mp3`
                      )
                    }
                    className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:underline"
                  >
                    <Download className="h-3 w-3" />
                    MP3
                  </button>
                </div>
                <audio
                  ref={bgmRef}
                  src={bgmAudioUrl}
                  controls
                  loop
                  className="h-8 w-full"
                  onEnded={() => setPlayingMix(false)}
                />
              </div>
            )}
          </div>

          {/* Synchronized Mix Audition Bar */}
          {canPreviewMix && (
            <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Volume2 className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                    {lang === 'bm' ? 'Uji Campuran Suara + Muzik' : 'Audition Voice + Music Mix'}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {(['bm', 'en'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setMixLang(code)}
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        mixLang === code
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-400'
                      }`}
                    >
                      {code.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-2.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleTogglePreviewMix}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#2563EB] px-3 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  {playingMix ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {playingMix
                    ? lang === 'bm'
                      ? 'Henti Mix'
                      : 'Stop Mix'
                    : lang === 'bm'
                      ? 'Main Mix'
                      : 'Play Mix'}
                </button>
                <div className="flex flex-1 items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="whitespace-nowrap">BGM {Math.round(bgmVolume * 100)}%</span>
                  <input
                    type="range"
                    min={0.05}
                    max={0.8}
                    step={0.05}
                    value={bgmVolume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setBgmVolume(v);
                      if (bgmRef.current) bgmRef.current.volume = v;
                    }}
                    className="h-1.5 flex-1 accent-[#2563EB]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Bilingual Voiceover Script Timeline + BM/EN TTS Synthesis */}
        <div className="rounded-lg border border-slate-200 p-4 lg:col-span-7 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <Mic className="h-3.5 w-3.5 text-[#2563EB]" />
              {lang === 'bm'
                ? `Skrip Suara Latar Berjadual (${totalSeconds}s · BM & EN)`
                : `Timed Voiceover Script (${totalSeconds}s · BM & EN)`}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
                {(['bm', 'en', 'both'] as LanguageMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setScriptView(m)}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      scriptView === m
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-500'
                    }`}
                  >
                    {m === 'both' ? 'BM+EN' : m.toUpperCase()}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => handleCopy('script', fullFormattedScript)}
                className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                {copiedKey === 'script' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    {pick(UI_COPY.video.copied, lang)}
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    {pick(UI_COPY.video.copy, lang)}
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={savingScripts}
                onClick={handleSaveVoiceoverToPanels}
                className="inline-flex h-7 items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-medium text-[#2563EB] hover:bg-blue-100 disabled:opacity-50 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-400"
              >
                {savingScripts ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : savedScriptsToast ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Save className="h-3 w-3" />
                )}
                {savedScriptsToast
                  ? lang === 'bm'
                    ? 'Disimpan'
                    : 'Saved'
                  : lang === 'bm'
                    ? 'Simpan ke Panel'
                    : 'Save to Panels'}
              </button>
            </div>
          </div>

          {/* 4-Scene Synchronized Script Cards */}
          <div className="mt-3 space-y-2.5">
            {([1, 2, 3, 4] as const).map((panelNum, idx) => {
              const slot = schedule[idx];
              const scenePlan = plan?.scenes.find((s) => s.panelNumber === panelNum);
              const val = getSceneVoice(panelNum);
              const bmWords = val.bm.trim() ? val.bm.trim().split(/\s+/).length : 0;
              const enWords = val.en.trim() ? val.en.trim().split(/\s+/).length : 0;

              return (
                <div
                  key={panelNum}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {lang === 'bm' ? `Klip ${panelNum}` : `Clip ${panelNum}`} ·{' '}
                      {slot?.timeRange ?? ''} ({slot?.durationSeconds ?? 9}s)
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                      {scenePlan && (
                        <span>
                          {lang === 'bm' ? scenePlan.deliveryToneBm : scenePlan.deliveryToneEn}
                        </span>
                      )}
                      <span className="font-mono">
                        BM {bmWords}w · EN {enWords}w
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {(scriptView === 'bm' || scriptView === 'both') && (
                      <div className={scriptView === 'bm' ? 'sm:col-span-2' : ''}>
                        <span className="mb-1 block font-mono text-[10px] font-semibold text-slate-500">
                          BAHASA MALAYSIA
                        </span>
                        <textarea
                          rows={2}
                          maxLength={800}
                          value={val.bm}
                          onChange={(e) =>
                            setSceneVoiceDrafts((prev) => ({
                              ...prev,
                              [panelNum]: { ...val, bm: e.target.value },
                            }))
                          }
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                    )}

                    {(scriptView === 'en' || scriptView === 'both') && (
                      <div className={scriptView === 'en' ? 'sm:col-span-2' : ''}>
                        <span className="mb-1 block font-mono text-[10px] font-semibold text-slate-500">
                          ENGLISH
                        </span>
                        <textarea
                          rows={2}
                          maxLength={800}
                          value={val.en}
                          onChange={(e) =>
                            setSceneVoiceDrafts((prev) => ({
                              ...prev,
                              [panelNum]: { ...val, en: e.target.value },
                            }))
                          }
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                    )}
                  </div>

                  {scenePlan && (scenePlan.sfxCueBm || scenePlan.sfxCueEn) && (
                    <p className="mt-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      SFX: {lang === 'bm' ? scenePlan.sfxCueBm : scenePlan.sfxCueEn}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Bilingual TTS Voiceover Synthesis Row (BM & EN) */}
          <div className="mt-4 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-slate-800">
            {/* Bahasa Malaysia TTS */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Suara Latar BM (ms-MY)
                </span>
                <select
                  value={voiceBm}
                  onChange={(e) => setVoiceBm(e.target.value as TtsVoiceId)}
                  aria-label="BM Voice"
                  className="h-7 rounded border border-slate-200 bg-white px-2 font-mono text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {TTS_VOICES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={generatingTtsBm || !combinedNarrationBm}
                onClick={() => handleSynthesizeVoiceover('bm')}
                className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-xl bg-[#4F46E5] px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
              >
                {generatingTtsBm ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
                {lang === 'bm' ? 'Jana Audio Suara BM (WAV)' : 'Synthesize BM Audio (WAV)'}
              </button>
              {ttsBmUrl && (
                <div className="mt-2.5 space-y-1.5">
                  <audio
                    ref={mixLang === 'bm' ? voiceRef : undefined}
                    src={ttsBmUrl}
                    controls
                    className="h-8 w-full"
                    onEnded={() => setPlayingMix(false)}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(ttsBmUrl, `lapisqc-voiceover-bm-${totalSeconds}s.wav`)
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
                  >
                    <Download className="h-3 w-3" />
                    {lang === 'bm' ? 'Muat Turun WAV (BM)' : 'Download WAV (BM)'}
                  </button>
                </div>
              )}
            </div>

            {/* English TTS */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  English Voiceover (en-US)
                </span>
                <select
                  value={voiceEn}
                  onChange={(e) => setVoiceEn(e.target.value as TtsVoiceId)}
                  aria-label="English Voice"
                  className="h-7 rounded border border-slate-200 bg-white px-2 font-mono text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {TTS_VOICES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={generatingTtsEn || !combinedNarrationEn}
                onClick={() => handleSynthesizeVoiceover('en')}
                className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-xl bg-[#4F46E5] px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
              >
                {generatingTtsEn ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
                {lang === 'bm' ? 'Jana Audio Suara EN (WAV)' : 'Synthesize EN Audio (WAV)'}
              </button>
              {ttsEnUrl && (
                <div className="mt-2.5 space-y-1.5">
                  <audio
                    ref={mixLang === 'en' ? voiceRef : undefined}
                    src={ttsEnUrl}
                    controls
                    className="h-8 w-full"
                    onEnded={() => setPlayingMix(false)}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(ttsEnUrl, `lapisqc-voiceover-en-${totalSeconds}s.wav`)
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
                  >
                    <Download className="h-3 w-3" />
                    {lang === 'bm' ? 'Muat Turun WAV (EN)' : 'Download WAV (EN)'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
