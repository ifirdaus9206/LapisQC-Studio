import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, extractJsonFromText, formatGeminiError } from '@/lib/gemini';
import { AI_MODELS, guardDailySpend } from '@/lib/aiRouter';
import { clampStr } from '@/lib/types';

const requestSchema = z.object({
  category: z.string().min(1).max(80),
  customTopic: z.string().max(300).optional().default(''),
  actorType: z.enum(['human', 'cat', 'cartoon3d']).optional().default('human'),
  appName: z.string().max(120).optional().default(''),
  targetDomain: z.string().max(200).optional().default(''),
  appBriefNote: z.string().max(1200).optional().default(''),
  excludeTitles: z.array(z.string().max(200)).max(20).optional().default([]),
  variationSeed: z.string().max(60).optional().default(''),
});

interface RawIdea {
  titleBm?: string;
  titleEn?: string;
  hookBm?: string;
  hookEn?: string;
  cliffhangerBm?: string;
  cliffhangerEn?: string;
  promoBm?: string;
  promoEn?: string;
  endingBm?: string;
  endingEn?: string;
  whyViralBm?: string;
  whyViralEn?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());
    const spend = guardDailySpend('text');
    if (!spend.allowed) {
      return NextResponse.json(
        { error: `Had harian janaan idea (${spend.limit}) dicapai. Cuba semula esok atau naikkan MAX_DAILY_TEXT_CALLS.` },
        { status: 429 }
      );
    }

    const actorDirective =
      body.actorType === 'cat'
        ? 'CAST & SPECIES LOCK (TALKING CATS IN ACTION): ALL characters in the story MUST be expressive TALKING CATS actively acting out the exact story situation (e.g., if the story is about Ibu & Ayah rushing with mismatched shoes, show Ibu Kucing & Ayah Kucing themselves scrambling at the shoe rack wearing the wrong shoes — NEVER a lone kitten sitting alone talking ABOUT them!). Vary fur colors and outfits naturally, and NEVER open with "kau percaya ke tidak kucing boleh bercakap".'
        : body.actorType === 'cartoon3d'
          ? 'CAST LOCK (3D ANIMATED CHARACTERS IN ACTION): Expressive 3D animated characters actively acting out the exact story action together (e.g. if the story is about Ibu & Ayah or family, show those exact 3D characters in the scene doing the action — NEVER a lone detached narrator talking about them). Keep the exact same cast from Scene 1 to Scene 4.'
          : 'CAST LOCK (REAL MALAYSIAN HUMANS IN ACTION): Relatable real Malaysian human characters actively acting out the exact story action in authentic TikTok UGC style (e.g. if the story is about Ibu & Ayah rushing with mismatched shoes, show Ibu & Ayah themselves in the scene — NEVER a detached narrator). STRICTLY ZERO CATS and ZERO ANIMALS!';

    const cleanApp = body.appName.trim() || 'aplikasi pintar kami';
    const cleanDomain =
      body.targetDomain.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '') || 'fzhab.online';
    const briefBlock = body.appBriefNote.trim()
      ? `\nLOCKED APP BRIEF NOTE (MANDATORY THEME — DO NOT DRIFT AWAY FROM THIS!):\n${body.appBriefNote.trim()}\n`
      : '';

    const excludeBlock =
      body.excludeTitles.length > 0
        ? `\nDO NOT REPEAT ANY OF THESE PREVIOUS IDEAS/ANGLES (invent 3 COMPLETELY NEW, fresh, surprising angles — seed ${body.variationSeed || Date.now()}):\n- ${body.excludeTitles.join('\n- ')}\n`
        : `\nFRESHNESS SEED ${body.variationSeed || Date.now()}: Generate 3 distinct, creative, non-generic story ideas.\n`;

    const isHorror = body.category === 'horror_ghost';
    const genreRule = isHorror
      ? `GENRE LOCK — REAL MALAYSIAN GHOST HORROR MOVIE (SERAM BETUL!):
- Scenes 1, 2, and 4 MUST be a GENUINE SCARY GHOST STORY (dark haunted house, eerie kampung road at 2 AM, flickering corridor light, creepy mirror reflection, shadow behind the door, pontianak/pocong/penunggu vibe).
- DO NOT dilute Scene 1 or Scene 2 into a skincare/morning-routine/app commercial! Keep Scene 1 & 2 100% pure scary ghost movie!`
      : `GENRE LOCK — PURE MOVIE STORYTELLING (${body.category}):
- Scenes 1, 2, and 4 MUST be 100% faithful to the "${body.category}" movie genre with real dramatic/comedic/suspenseful plot — DO NOT turn Scene 1 or Scene 2 into a boring app ad!`;

    const interaction = await ai.interactions.create({
      model: AI_MODELS.FAST_TEXT,
      input: `You are a viral Malaysian short-film & TikTok story director for audiences aged 12 to 50.
Genre / Category: "${body.category}"
User custom topic hint (optional): "${body.customTopic || 'None'}"
App to promote in Scene 3 mid-roll break & Scene 4 closing CTA: "${cleanApp}" (Domain: "fzhab.online")${briefBlock}
${actorDirective}
${genreRule}${excludeBlock}

STRICT REQUIREMENT: Return EXACTLY 3 DIFFERENT ideas in "ideas" array (each with a totally different plot, setting, and hook from the others).

4-SCENE MOVIE + MID-ROLL PROMO STRUCTURE (CRITICAL):
- Scene 1 (Hook): Opening of the ${body.category} movie — gripping, vivid location & characters in action. ZERO mention of the app.
- Scene 2 (Cliffhanger): Direct continuation of Scene 1 in the EXACT SAME location & characters, escalating to the peak suspense/scare/twist — STOP right at the cliffhanger! ZERO mention of the app.
- Scene 3 (Mid-Roll App Promo Break): Smooth commercial pause showcasing "${cleanApp}" at "fzhab.online".
- Scene 4 (Resume Scene 2 Cliffhanger + Closing CTA): Immediately RESUME Scene 2's exact cliffhanger in the EXACT SAME location & characters, deliver the climax/twist payoff, and weave in a quick natural closing shoutout to "${cleanApp}" at "fzhab.online"!

CONTINUITY & FILM-SCENE DIALOGUE RULE (CRITICAL):
- Scene 1, Scene 2, and Scene 4 MUST be ONE continuous film-like story with the EXACT SAME characters, SAME location, and SAME storyline — NEVER switch to a different story or character!
- STRICT NO OUTSIDER / CHILD NARRATOR: Dialogue in hookBm/cliffhangerBm/endingBm MUST be spoken directly BY the characters acting in the scene (e.g. Ibu speaking directly to Ayah: "Abang, kenapa sebelah kasut lain ni?!"), NEVER a child or outsider saying "pagi tadi ibu dengan ayah...".
- Scene 3 AND Scene 4 MUST clearly promote "${cleanApp}" and mention "${cleanDomain}" so viewers know the app and visit the domain!

Return ONLY valid JSON with this exact shape:
{
  "ideas": [
    {
      "titleBm": "Tajuk cerita pendek BM",
      "titleEn": "Short story title EN",
      "hookBm": "Babak 1 (0-9s): Hook visual & ayat pertama watak bercakap (maks 15 patah perkataan)",
      "hookEn": "Scene 1 (0-9s): Visual hook & first spoken line (max 15 words)",
      "cliffhangerBm": "Babak 2 (9-18s): Sambungan terus cerita Babak 1 hingga puncak suspens/lucu (maks 15 patah perkataan)",
      "cliffhangerEn": "Scene 2 (9-18s): Direct continuation of Scene 1 into cliffhanger (max 15 words)",
      "promoBm": "Babak 3 (18-27s): Promosi ${cleanApp} tunjuk skrin sebenar & ajak cuba percuma di ${cleanDomain} (maks 15 patah perkataan)",
      "promoEn": "Scene 3 (18-27s): Promote ${cleanApp} with real screen proof & invite to ${cleanDomain} (max 15 words)",
      "endingBm": "Babak 4 (27-36s): Penamat konflik Babak 2 + ajakan kuat layari ${cleanDomain} sekarang (maks 15 patah perkataan)",
      "endingEn": "Scene 4 (27-36s): Direct resolution of Scene 2 + strong CTA to visit ${cleanDomain} (max 15 words)",
      "whyViralBm": "1 ayat sebab cerita ini tarik umur 12-50 tahun",
      "whyViralEn": "1 sentence why ages 12-50 watch till the end"
    }
  ]
}`,
      store: false,
    });

    const parsed = extractJsonFromText<{ ideas?: RawIdea[] }>(interaction.output_text);
    const ideas = (Array.isArray(parsed.ideas) ? parsed.ideas : []).slice(0, 3).map((idea, idx) => ({
      id: `idea_${Date.now()}_${idx}`,
      category: body.category,
      titleBm: clampStr(idea.titleBm, 160),
      titleEn: clampStr(idea.titleEn, 160),
      hookBm: clampStr(idea.hookBm, 400),
      hookEn: clampStr(idea.hookEn, 400),
      cliffhangerBm: clampStr(idea.cliffhangerBm, 400),
      cliffhangerEn: clampStr(idea.cliffhangerEn, 400),
      promoBm:
        clampStr(idea.promoBm, 400) ||
        `Tengok skrin sebenar ${cleanApp} — cuba percuma sekarang di ${cleanDomain}!`,
      promoEn:
        clampStr(idea.promoEn, 400) ||
        `See the real ${cleanApp} screen — try it free now at ${cleanDomain}!`,
      endingBm: clampStr(idea.endingBm, 400),
      endingEn: clampStr(idea.endingEn, 400),
      whyViralBm: clampStr(idea.whyViralBm, 280),
      whyViralEn: clampStr(idea.whyViralEn, 280),
    }));

    if (ideas.length === 0) {
      throw new Error('Could not generate viral story ideas. Please retry.');
    }

    return NextResponse.json({ ideas });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}
