import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, extractJsonFromText, formatGeminiError } from '@/lib/gemini';
import { AI_MODELS, guardDailySpend } from '@/lib/aiRouter';
import {
  clampStr,
  computePanelSchedule,
  FIELD_LIMITS,
  getSocialPlatformLabel,
  VISUAL_STYLES,
} from '@/lib/types';

const priorPanelSchema = z.object({
  panelNumber: z.number().int().min(1).max(4),
  captionEn: z.string().max(600).optional().default(''),
  voiceoverEn: z.string().max(800).optional().default(''),
  imagePrompt: z.string().max(1500).optional().default(''),
});

const styleNormalizer = z.preprocess((val) => {
  const raw = String(val ?? '').toLowerCase().trim();
  if (raw === '3d' || raw === 'stylized3d' || raw === 'stylized_3d') return 'stylized3d';
  if (raw === 'photo' || raw === 'photorealistic') return 'photorealistic';
  if (raw === 'comic') return 'comic';
  if (raw === 'anime') return 'anime';
  if (raw === 'cyberpunk') return 'cyberpunk';
  if (raw === 'claymation') return 'claymation';
  if (raw === 'watercolor') return 'watercolor';
  if (raw === 'cartoon2d' || raw === 'cartoon') return 'cartoon2d';
  if (raw === 'pixelart' || raw === 'pixel') return 'pixelart';
  return 'cinematic';
}, z.enum(['cinematic', 'comic', 'photorealistic', 'stylized3d', 'anime', 'cyberpunk', 'claymation', 'watercolor', 'cartoon2d', 'pixelart']));

const requestSchema = z.object({
  appName: z.string().min(1).max(120),
  targetUrl: z.string().min(1).max(500),
  targetDomain: z.string().max(200).optional().default(''),
  brandTagline: z.string().max(200).optional().default(''),
  selectedStyle: styleNormalizer,
  aspectRatio: z.enum(['9:16', '16:9']),
  socialPlatform: z.string().max(60).optional().default('tiktok'),
  targetVideoDurationSeconds: z.number().int().min(8).max(300).optional().default(36),
  selectedIdea: z.string().min(1).max(1200),
  actorType: z.enum(['human', 'cat', 'cartoon3d']).optional().default('human'),
  appBriefNote: z.string().max(1200).optional().default(''),
  qcPassedCount: z.number().int().min(0).max(500).optional().default(0),
  qcTotalCount: z.number().int().min(0).max(500).optional().default(0),
  howToHint: z.string().max(800).optional().default(''),
  sceneNumber: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
  characterBible: z.string().max(600).optional().default(''),
  previousPanels: z.array(priorPanelSchema).max(4).optional().default([]),
});

interface RawPanel {
  panelNumber?: number;
  captionBm?: string;
  captionEn?: string;
  voiceoverBm?: string;
  voiceoverEn?: string;
  onScreenTextBm?: string;
  onScreenTextEn?: string;
  howToSteps?: Array<{
    titleBm?: string;
    titleEn?: string;
    actionBm?: string;
    actionEn?: string;
    onScreenText?: string;
  }>;
  imagePrompt?: string;
  imagePromptBm?: string;
  videoMotionPrompt?: string;
  videoMotionPromptBm?: string;
}

interface RawTiktokPack {
  captionBm?: string;
  captionEn?: string;
  hashtags?: string;
  pinnedCommentBm?: string;
  pinnedCommentEn?: string;
  bioLineBm?: string;
  bioLineEn?: string;
}

interface RawSingleSceneResponse {
  characterBible?: string;
  panel?: RawPanel;
  tiktokPack?: RawTiktokPack;
}

interface RawStoryPlan {
  characterBible?: string;
  panels?: RawPanel[];
  tiktokPack?: RawTiktokPack;
}

const ROLE_NAME_BY_PANEL = {
  1: 'viral_hook',
  2: 'viral_cliffhanger',
  3: 'app_promo_trust_proof',
  4: 'viral_ending_cta',
} as const;

function normalizePanel(
  num: 1 | 2 | 3 | 4,
  found: RawPanel,
  scheduleItem: { durationSeconds: number; timeRange: string }
) {
  const steps =
    num === 3 && Array.isArray(found.howToSteps)
      ? found.howToSteps.slice(0, 4).map((s) => ({
          titleBm: clampStr(s.titleBm, 100),
          titleEn: clampStr(s.titleEn, 100),
          actionBm: clampStr(s.actionBm, 220),
          actionEn: clampStr(s.actionEn, 220),
          onScreenText: clampStr(s.onScreenText, 120),
        }))
      : [];

  return {
    panelNumber: num,
    timeRange: scheduleItem.timeRange,
    role: ROLE_NAME_BY_PANEL[num],
    captionBm: clampStr(found.captionBm, FIELD_LIMITS.caption),
    captionEn: clampStr(found.captionEn, FIELD_LIMITS.caption),
    voiceoverBm: clampStr(found.voiceoverBm, FIELD_LIMITS.voiceover),
    voiceoverEn: clampStr(found.voiceoverEn, FIELD_LIMITS.voiceover),
    onScreenTextBm: clampStr(found.onScreenTextBm, FIELD_LIMITS.onScreenText),
    onScreenTextEn: clampStr(found.onScreenTextEn, FIELD_LIMITS.onScreenText),
    howToSteps: steps,
    imagePrompt: clampStr(found.imagePrompt, FIELD_LIMITS.imagePrompt),
    imagePromptBm: clampStr(found.imagePromptBm, FIELD_LIMITS.imagePrompt),
    videoMotionPrompt: clampStr(found.videoMotionPrompt, FIELD_LIMITS.videoMotionPrompt),
    videoMotionPromptBm: clampStr(found.videoMotionPromptBm, FIELD_LIMITS.videoMotionPrompt),
    durationSeconds: scheduleItem.durationSeconds,
  };
}

function normalizeTiktokPack(tp?: RawTiktokPack) {
  if (!tp) return undefined;
  return {
    captionBm: clampStr(tp.captionBm, 1000),
    captionEn: clampStr(tp.captionEn, 1000),
    hashtags: clampStr(tp.hashtags, 400),
    pinnedCommentBm: clampStr(tp.pinnedCommentBm, 500),
    pinnedCommentEn: clampStr(tp.pinnedCommentEn, 500),
    bioLineBm: clampStr(tp.bioLineBm, 200),
    bioLineEn: clampStr(tp.bioLineEn, 200),
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());
    const spend = guardDailySpend('text');
    if (!spend.allowed) {
      return NextResponse.json(
        { error: `Had harian skrip (${spend.limit}) dicapai.` },
        { status: 429 }
      );
    }
    const styleMeta = VISUAL_STYLES.find((s) => s.id === body.selectedStyle) ?? VISUAL_STYLES[0];
    // Semua promosi video, komen pinned & pautan bio guna domain rasmi kumpulan Bersama FZ
    const domainDisplay = 'fzhab.online';
    const platformName = getSocialPlatformLabel(body.socialPlatform, 'en');
    const totalSec = body.targetVideoDurationSeconds;
    const schedule = computePanelSchedule(totalSec);

    if (body.sceneNumber) {
      const n = body.sceneNumber;
      const slot = schedule[n - 1];
      const roleRules: Record<1 | 2 | 3 | 4, string> = {
        1: `Scene 1 (${slot.timeRange}, ${slot.durationSeconds}s, viral_hook): Pure viral story hook from the selected idea. ZERO mention of the app. CRITICAL VISUAL & ACTION RULE: Show the ACTUAL characters from the story actively doing the exact action in the prompt (e.g., if the story is about Ibu & Ayah rushing in chaos putting on mismatched shoes, imagePrompt MUST show BOTH Ibu & Ayah in the middle of that chaotic shoe-wearing moment — NEVER replace them with a lone child/kitten sitting alone talking ABOUT them!). One of the on-screen characters speaks the dialogue aloud with animated mouth/lip-sync in a warm, calm, friendly Malaysian conversational tone (NEVER harsh, NEVER shouty, NEVER a disembodied background narrator!). Establish a vivid "characterBible" listing the exact cast (e.g. Ibu & Ayah), fur/appearance/outfits, Malaysian location, and lighting matching ${styleMeta.labelEn}.`,
        2: `Scene 2 (${slot.timeRange}, ${slot.durationSeconds}s, viral_cliffhanger): Directly continue Scene 1 with the EXACT same cast from characterBible still in the middle of the exact same chaotic/funny action right before the climax. The on-screen character SPEAKS directly from their mouth with expressive facial reactions and lip-sync (NO background narrator, NO switching to a lone detached kitten). ZERO mention of the app.`,
        3: `Scene 3 (${slot.timeRange}, ${slot.durationSeconds}s, app_promo_trust_proof): ONLY THIS SCENE promotes ${body.appName} (${domainDisplay}). Explain clearly what ${body.appName} does, show the REAL live app interface inside a smartphone frame with the official logo, highlight trust proof ("${body.qcPassedCount}/${body.qcTotalCount || body.qcPassedCount || 1} QC passed"), and include exactly 3 clear "howToSteps" inviting viewers to ${domainDisplay}.`,
        4: `Scene 4 (${slot.timeRange}, ${slot.durationSeconds}s, pure_story_ending): STRICT CONTINUITY & PURE STORY LOCK — DO NOT MENTION ANY APP, PHONE, OR ${domainDisplay} IN SCENE 4! Immediately RESUME Scene 2's exact cliffhanger in the EXACT SAME setting, lighting, and characters from Scene 1 & Scene 2 (${body.characterBible || 'characterBible'}). Deliver the pure dramatic/scary/funny story ending to Scene 2's cliffhanger (100% pure movie ending, ZERO app/link promo!). Also generate the complete bilingual "tiktokPack" social post pack (caption/hashtags/pinnedComment/bio pointing to ${domainDisplay}) tailored for ${platformName}.`,
      };

      // For Scene 4, only show Scene 1 & Scene 2 in priorContext so Scene 3's promo screen NEVER breaks Scene 4's story/location continuity!
      const relevantPrior =
        n === 4
          ? body.previousPanels.filter((p) => p.panelNumber === 1 || p.panelNumber === 2)
          : body.previousPanels;

      const priorContext =
        relevantPrior.length > 0
          ? relevantPrior
              .map(
                (p) =>
                  `- Scene ${p.panelNumber}: Voiceover="${p.voiceoverEn}" | Visual="${p.imagePrompt}"`
              )
              .join('\n')
          : 'None yet (this is the opening scene).';

      const maxWordsForClip = Math.min(16, Math.max(10, Math.round(slot.durationSeconds * 1.75)));
      const actorLockRule =
        body.actorType === 'cat'
          ? 'CAST & ACTION LOCK (TALKING CATS): ALL characters in the story MUST be expressive anthropomorphized TALKING CATS acting out the exact scene from the story idea (e.g., if the story is about Ibu & Ayah wearing the wrong shoes in morning chaos, show Ibu Kucing & Ayah Kucing themselves scrambling with mismatched shoes — NEVER a lone baby kitten talking about them!). Keep the exact same cat cast, fur patterns, outfits, and setting across Scenes 1, 2, and 4 with mouth lip-sync.'
          : body.actorType === 'cartoon3d'
            ? 'CAST & ACTION LOCK (3D CHARACTERS): Expressive 3D animated characters acting out the exact scene from the story idea (e.g., Ibu & Ayah themselves if the story is about them — NEVER a detached solo narrator!). Keep the exact same 3D cast, outfits, and setting across Scenes 1, 2, and 4 with mouth lip-sync.'
            : 'CAST & ACTION LOCK (MALAYSIAN HUMANS): Real relatable Malaysian HUMAN characters acting out the exact scene from the story idea (e.g., Ibu & Ayah themselves if the story is about them — NEVER a detached solo narrator!). Keep the exact same human cast, faces, outfits, and location across Scenes 1, 2, and 4 with mouth lip-sync. STRICTLY ZERO CATS AND ZERO ANIMALS!';

      const interaction = await ai.interactions.create({
        model: AI_MODELS.FAST_TEXT,
        input: `You are writing Scene ${n} of a 4-scene (${totalSec}s total) viral ${platformName} UGC storytime video campaign for ages 12–50 (rendered by gemini-omni-1.2-flash).

TARGET PLATFORM: ${platformName} (${body.aspectRatio})
SCENE DURATION: ${slot.durationSeconds} seconds (${slot.timeRange} of ${totalSec}s total)
STRICT SPOKEN WORD BUDGET: MAXIMUM ${maxWordsForClip} WORDS for voiceoverBm and voiceoverEn! Every sentence MUST end completely within ${slot.durationSeconds} seconds so the AI video NEVER cuts off mid-sentence!
${actorLockRule}
STRICT 1-STORY CONTINUITY LOCK: Scenes 1, 2, and 4 MUST be ONE SINGLE UNBROKEN STORY by the EXACT SAME speaker in the EXACT SAME location — Scene 2 continues directly from Scene 1, and Scene 4 resolves the exact cliffhanger of Scene 2 (NEVER switch to a different story or character!).
${n === 3 && body.appBriefNote ? `LOCKED APP BRIEF NOTE (FOR SCENE 3 APP PROMO):\n${body.appBriefNote}\n` : ''}

VIRAL STORY IDEA (used in Scenes 1, 2, 4):
${body.selectedIdea}

CHARACTER BIBLE SO FAR:
${body.characterBible || 'Create a crisp, consistent visual characterBible in this response.'}

PREVIOUS SCENES ALREADY GENERATED:
${priorContext}

${n === 3 ? `APP DETAILS (FOR SCENE 3 ONLY — DO NOT USE IN SCENES 1, 2, OR 4):
- App Name: ${body.appName}
- Main Destination Domain: ${domainDisplay}
- Brand Tagline: ${body.brandTagline || 'Simple, tested, and ready to use'}
- Verified QC Proof: ${body.qcPassedCount}/${body.qcTotalCount || body.qcPassedCount || 1} QC passed
- User How-To Hint: ${body.howToHint || 'Show 3 clear steps inside the app'}` : `PURE STORY SCENE (${n}): DO NOT mention ${body.appName} or ${domainDisplay} in dialogue or imagePrompt!`}

VISUAL STYLE: ${styleMeta.labelEn} (${styleMeta.promptHint})
ASPECT RATIO: ${body.aspectRatio}

SPECIFIC DIRECTION FOR SCENE ${n}:
${roleRules[n]}

BILINGUAL FILM-SCENE DIALOGUE & PROMPT REQUIREMENT (CRITICAL):
- STRICT VISUAL STYLE LOCK: Every imagePrompt MUST explicitly begin with and enforce "${styleMeta.labelEn}" (${styleMeta.promptHint}) so different visual styles look dramatically distinct.
- FILM-SCENE FIRST-PERSON DIALOGUE (STRICTLY NO OUTSIDER / CHILD NARRATOR): For Scenes 1, 2, and 4, "voiceoverBm"/"voiceoverEn" MUST be live first-person dialogue spoken directly BY the characters actually shown in the scene (e.g. Ibu speaking directly to Ayah or Ayah panicking: "Alamak sayang, kenapa kasut aku lain sebelah ni?!"). STRICTLY FORBIDDEN for a child, kitten, or outsider to narrate ABOUT them (NEVER write "Korang percaya tak, pagi tadi ibu dengan ayah..."!).
- "videoMotionPrompt" MUST instruct the on-screen character(s) shown in the frame to speak that line from their own moving mouth while acting out the exact scene (like a live film scene).
- Provide BOTH English ("imagePrompt", "videoMotionPrompt") AND natural Bahasa Melayu ("imagePromptBm", "videoMotionPromptBm") prompts paced for ${slot.durationSeconds}s on ${platformName}.
- Avoid baking garbled text inside imagePrompt/imagePromptBm; reserve text for onScreenTextBm/onScreenTextEn.

Return ONLY valid JSON:
{
  "characterBible": "consistent visual description of main story character(s) and setting",
  "panel": {
    "panelNumber": ${n},
    "captionBm": "short BM subtitle <= 180 chars",
    "captionEn": "short EN subtitle <= 180 chars",
    "voiceoverBm": "natural ${slot.durationSeconds}s BM spoken narration",
    "voiceoverEn": "natural ${slot.durationSeconds}s EN spoken narration",
    "onScreenTextBm": "punchy overlay text BM",
    "onScreenTextEn": "punchy overlay text EN",
    "howToSteps": ${n === 3 ? '[{"titleBm":"","titleEn":"","actionBm":"","actionEn":"","onScreenText":""}]' : '[]'},
    "imagePrompt": "rich English image generation prompt matching visual style and characterBible",
    "imagePromptBm": "prompt penjanaan imej Bahasa Melayu yang setara dan terperinci",
    "videoMotionPrompt": "${slot.durationSeconds}-second cinematic English camera & subject motion prompt for ${platformName}",
    "videoMotionPromptBm": "prompt gerakan kamera & subjek ${slot.durationSeconds} saat dalam Bahasa Melayu untuk ${platformName}"
  }${
    n === 4
      ? `,
  "tiktokPack": {
    "captionBm": "kapsyen ${platformName} BM menarik komen & klik pautan ke ${domainDisplay}",
    "captionEn": "Engaging ${platformName} EN caption driving clicks to ${domainDisplay}",
    "hashtags": "#ceritaviral #${platformName.toLowerCase().replace(/[^a-z0-9]/g, '')} ...",
    "pinnedCommentBm": "komen pinned BM dengan CTA lembut ke ${domainDisplay}",
    "pinnedCommentEn": "pinned comment EN with soft CTA to ${domainDisplay}",
    "bioLineBm": "ayat bio / pautan pendek ke ${domainDisplay}",
    "bioLineEn": "short bio / link CTA to ${domainDisplay}"
  }`
      : ''
  }
}`,
        store: false,
      });

      const parsed = extractJsonFromText<RawSingleSceneResponse>(interaction.output_text);
      const panel = normalizePanel(n, parsed.panel ?? {}, slot);

      return NextResponse.json({
        characterBible: clampStr(parsed.characterBible || body.characterBible, 600),
        panel,
        ...(n === 4 && parsed.tiktokPack ? { tiktokPack: normalizeTiktokPack(parsed.tiktokPack) } : {}),
      });
    }

    // Full 4-panel cohesive fallback mode
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `Create a cohesive 4-panel, ${totalSec}-second ${platformName} (${body.aspectRatio}) viral mid-roll storyboard AND social post pack targeting ages 12 to 50.

VIRAL STORY SELECTED (used for Panels 1, 2, and 4 — NOT about the app!):
${body.selectedIdea}

MID-ROLL APP PROMO (used ONLY in Panel 3, plus small logo/domain CTA in Panel 4):
- App Name: ${body.appName}
- Audited URL: ${body.targetUrl}
- Main Destination Domain: ${domainDisplay}
- Brand Tagline: ${body.brandTagline || 'Simple, tested, and ready to use'}
- Verified QC Proof: ${body.qcPassedCount}/${body.qcTotalCount || body.qcPassedCount || 1} QC checks passed
- How-To Hints from user: ${body.howToHint || 'Show clean 3-step usage inside the app'}

VISUAL STYLE: ${styleMeta.labelEn} (${styleMeta.promptHint})
SCENE TIMINGS:
- Panel 1 (${schedule[0].timeRange}, ${schedule[0].durationSeconds}s, viral_hook): Pure viral story hook. ZERO mention of the app.
- Panel 2 (${schedule[1].timeRange}, ${schedule[1].durationSeconds}s, viral_cliffhanger): Continue the exact same characters & setting into a cliffhanger. ZERO mention of the app.
- Panel 3 (${schedule[2].timeRange}, ${schedule[2].durationSeconds}s, app_promo_trust_proof): Clean mid-roll break introducing ${body.appName}, logo, real UI, trust proof, and 3 "howToSteps".
- Panel 4 (${schedule[3].timeRange}, ${schedule[3].durationSeconds}s, viral_ending_cta): Finish the cliffhanger from Panel 2 with a satisfying ending + gentle CTA to ${domainDisplay}.

Return ONLY valid JSON with characterBible, panels (4 items with bilingual imagePrompt/imagePromptBm & videoMotionPrompt/videoMotionPromptBm), and tiktokPack tailored for ${platformName}.`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const parsed = extractJsonFromText<RawStoryPlan>(interaction.output_text);
    const rawPanels = Array.isArray(parsed.panels) ? parsed.panels : [];

    const panels = ([1, 2, 3, 4] as const).map((num, idx) => {
      const found = rawPanels.find((p) => Number(p.panelNumber) === num) ?? rawPanels[idx] ?? {};
      return normalizePanel(num, found, schedule[idx]);
    });

    const tiktokPack = normalizeTiktokPack(parsed.tiktokPack ?? {});

    return NextResponse.json({
      characterBible: clampStr(parsed.characterBible, 600),
      panels,
      tiktokPack,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}
