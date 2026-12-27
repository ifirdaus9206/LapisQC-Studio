import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, extractJsonFromText, formatGeminiError } from '@/lib/gemini';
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

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `You are a viral TikTok story researcher for Malaysia/Southeast Asia & global audiences aged 12 to 50.
Category: "${body.category}"
User custom topic hint (optional): "${body.customTopic || 'None'}"
App to promote in Scene 3 & Scene 4 CTA: "${cleanApp}" (Domain: "fzhab.online")${briefBlock}
${actorDirective}${excludeBlock}

STRICT REQUIREMENT: Return EXACTLY 3 DIFFERENT ideas in "ideas" array (each with a totally different plot, setting, and hook from the others).

STRICT APP-THEME ALIGNMENT RULE (CRITICAL):
- Every story MUST revolve around the REAL everyday problem that "${cleanApp}" solves (as described in the LOCKED APP BRIEF NOTE above)! NEVER invent unrelated random stories (e.g. random office horror, stolen cash, or unrelated animals) that have nothing to do with "${cleanApp}"!
- Scene 1 (Hook) & Scene 2 (Cliffhanger): Relatable real-life struggle/chaos that "${cleanApp}" directly solves (DO NOT name the app yet in Scene 1 & 2, so it feels like an organic viral storytime).
- Scene 3 (App Promo & Trust Proof): Smooth mid-roll reveal showing "${cleanApp}" solving THAT EXACT PROBLEM with real app screen proof at "${cleanDomain}".
- Scene 4 (Ending Payoff + Strong Domain CTA): Resolve the exact situation from Scene 2 by the SAME speaker now happy/relieved AND pull viewers directly to visit "${cleanDomain}"!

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
