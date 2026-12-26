import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, extractJsonFromText, formatGeminiError } from '@/lib/gemini';
import { clampStr } from '@/lib/types';

const requestSchema = z.object({
  category: z.string().min(1).max(80),
  customTopic: z.string().max(300).optional().default(''),
  actorType: z.enum(['human', 'cat', 'cartoon3d']).optional().default('human'),
});

interface RawIdea {
  titleBm?: string;
  titleEn?: string;
  hookBm?: string;
  hookEn?: string;
  cliffhangerBm?: string;
  cliffhangerEn?: string;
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
        ? 'MAIN SPEAKER LOCK: A single expressive TALKING CAT (vary fur color such as tuxedo, calico, Siamese, tabby, or white, and vary setting such as paddy field, forest, city balcony, or cafe) speaking directly to camera with surprise emotions. NEVER open with "kau percaya ke tidak kucing boleh bercakap".'
        : body.actorType === 'cartoon3d'
          ? 'MAIN SPEAKER LOCK: A single expressive 3D ANIMATED CHARACTER talking directly to camera in TikTok storytime style. Keep the exact same 3D character from Scene 1 to Scene 4.'
          : 'MAIN SPEAKER LOCK: A single relatable REAL MALAYSIAN HUMAN speaker talking directly to camera in authentic TikTok UGC storytime style (everyday life, family, work, or relatable twist). STRICTLY ZERO CATS and ZERO ANIMALS anywhere in the story!';

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `You are a viral TikTok story researcher for Malaysia/Southeast Asia & global audiences aged 12 to 50.
Category: "${body.category}"
User custom topic hint (optional): "${body.customTopic || 'None'}"
${actorDirective}

Find/propose 3 COMPLETELY ORIGINAL, high-retention 36-second TikTok UGC storytime concepts (DO NOT mention any app, software, website, or product in these stories! They will be used for Clips 1, 2, and 4 as ONE SINGLE UNBROKEN STORY told by the EXACT SAME speaker to camera, while an app promo is inserted as a mid-roll break in Clip 3).

CONTINUITY RULE (CRITICAL):
- Scene 1 (Hook), Scene 2 (Cliffhanger), and Scene 4 (Ending Payoff) MUST be ONE continuous story with the EXACT SAME character, SAME location, and SAME storyline — NEVER switch to a different story or different character in Scene 2 or Scene 4!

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
      "endingBm": "Babak 4 (27-36s): Penamat sebenar kepada konflik Babak 2 oleh watak yang sama (maks 15 patah perkataan)",
      "endingEn": "Scene 4 (27-36s): Direct resolution of Scene 2 cliffhanger by the exact same speaker (max 15 words)",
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
