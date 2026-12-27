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
    const cleanDomain = 'fzhab.online';
    const isHorror = body.category === 'horror_ghost';
    const genreRule = isHorror
      ? `GENRE LOCK — REAL MALAYSIAN GHOST HORROR MOVIE (SERAM BETUL!):
- Scenes 1, 2, and 4 MUST be a GENUINE SCARY GHOST STORY (e.g., late-night kampung bridge, abandoned lift, eerie homestay, mystical keris, mysterious shadow at 2 AM — vary locations & plots widely!).
- STRICTLY ZERO mention of any app, phone, or website in Scene 1, Scene 2, and Scene 4!`
      : `GENRE LOCK — PURE MOVIE STORYTELLING (${body.category}):
- Scenes 1, 2, and 4 MUST be 100% pure "${body.category}" movie storytelling with totally fresh, varied plots and locations — DO NOT repeat morning-rush/shoe/mirror templates unless requested!
- STRICTLY ZERO mention of any app, phone, or website in Scene 1, Scene 2, and Scene 4!`;

    const excludeBlock =
      body.excludeTitles.length > 0
        ? `\nDO NOT REPEAT ANY OF THESE PREVIOUS IDEAS/ANGLES OR SIMILAR SETTINGS (invent 3 COMPLETELY NEW, fresh plots & locations — seed ${body.variationSeed || Date.now()}):\n- ${body.excludeTitles.join('\n- ')}\n`
        : `\nFRESHNESS SEED ${body.variationSeed || Date.now()}: Generate 3 wildly different, creative movie plots with different locations and conflicts.\n`;

    const interaction = await ai.interactions.create({
      model: AI_MODELS.FAST_TEXT,
      input: `You are a viral Malaysian short-film & TikTok story director for audiences aged 12 to 50.
Genre / Category: "${body.category}"
User custom topic hint (optional): "${body.customTopic || 'None'}"
App to promote ONLY in Scene 3: "${cleanApp}" (Domain: "${cleanDomain}")
${actorDirective}
${genreRule}${excludeBlock}

STRICT REQUIREMENT: Return EXACTLY 3 DIFFERENT ideas in "ideas" array (each with a totally different plot, location, and hook from the others — never reuse the same plot with just a different character!).

4-SCENE SEPARATE STORY + SCENE 3 APP PROMO STRUCTURE (CRITICAL):
- Scene 1 (Hook): Pure movie opening for "${body.category}". ZERO mention of the app or link.
- Scene 2 (Cliffhanger): Direct continuation of Scene 1 in the EXACT SAME location & characters, escalating to peak suspense/comedy/twist. ZERO mention of the app or link.
- Scene 3 (ONLY App Promo Break): Smooth mid-roll break dedicated 100% to explaining "${cleanApp}" and inviting viewers to "${cleanDomain}".
- Scene 4 (Pure Story Finale): Immediately RESUME Scene 2's exact cliffhanger and finish the story naturally (scary twist or funny payoff). STRICTLY ZERO mention of "${cleanApp}", ZERO mention of "${cleanDomain}", and ZERO app/link promotion in Scene 4!

CONTINUITY & FILM-SCENE DIALOGUE RULE (CRITICAL):
- Scene 1, Scene 2, and Scene 4 MUST be ONE continuous film-like story with the EXACT SAME characters, SAME location, and SAME storyline — NEVER switch to a different story or character!
- STRICT NO OUTSIDER / CHILD NARRATOR: Dialogue in hookBm/cliffhangerBm/endingBm MUST be spoken directly BY the characters acting in the scene, never an outsider narrating about them.

Return ONLY valid JSON with this exact shape:
{
  "ideas": [
    {
      "titleBm": "Tajuk cerita pendek BM",
      "titleEn": "Short story title EN",
      "hookBm": "Babak 1 (0-6s): Hook visual & dialog watak (TIADA app/link)",
      "hookEn": "Scene 1 (0-6s): Visual hook & spoken line (NO app/link)",
      "cliffhangerBm": "Babak 2 (6-12s): Sambungan terus Babak 1 hingga puncak suspens/lucu (TIADA app/link)",
      "cliffhangerEn": "Scene 2 (6-12s): Direct continuation of Scene 1 into cliffhanger (NO app/link)",
      "promoBm": "Babak 3 (12-18s): Promosi penuh ${cleanApp} — tunjuk skrin sebenar & ajak layari ${cleanDomain}",
      "promoEn": "Scene 3 (12-18s): Full ${cleanApp} promo — real screen proof & invite to ${cleanDomain}",
      "endingBm": "Babak 4 (18-24s): Penamat tulen konflik Babak 2 oleh watak sama (TIADA app/link)",
      "endingEn": "Scene 4 (18-24s): Pure story resolution of Scene 2 by same characters (NO app/link)",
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
