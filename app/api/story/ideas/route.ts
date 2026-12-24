import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, extractJsonFromText, formatGeminiError } from '@/lib/gemini';
import { clampStr } from '@/lib/types';

const requestSchema = z.object({
  category: z.string().min(1).max(80),
  customTopic: z.string().max(300).optional().default(''),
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

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `You are a viral TikTok story researcher for Malaysia/Southeast Asia & global audiences aged 12 to 50.
Category: "${body.category}"
User custom topic hint (optional): "${body.customTopic || 'None'}"

Find/propose 3 COMPLETELY ORIGINAL, high-retention 36-second TikTok mini-story concepts (DO NOT mention any app, software, website, or product in these stories! They will be used for Clips 1, 2, and 4 as entertainment stories, while an app promo is inserted as a mid-roll break in Clip 3).

Example mood: A clever ginger cat sneaking something funny, a heartwarming family twist, everyday comedy, or a light surprising mystery — universally loved from age 12 teens to age 50 parents.

Return ONLY valid JSON with this exact shape:
{
  "ideas": [
    {
      "titleBm": "Tajuk cerita pendek BM",
      "titleEn": "Short story title EN",
      "hookBm": "Babak 1 (0-9s): Hook visual & kejadian awal yang menghentikan scroll",
      "hookEn": "Scene 1 (0-9s): Visual hook that stops scrolling",
      "cliffhangerBm": "Babak 2 (9-18s): Puncak suspens/lucu sebelum iklan selingan",
      "cliffhangerEn": "Scene 2 (9-18s): Cliffhanger peak right before mid-roll break",
      "endingBm": "Babak 4 (27-36s): Sambungan terus hingga tamat yang memuaskan",
      "endingEn": "Scene 4 (27-36s): Satisfying continuation & ending payoff",
      "whyViralBm": "1 ayat sebab cerita ini tarik umur 12-50 tahun",
      "whyViralEn": "1 sentence why ages 12-50 watch till the end"
    }
  ]
}`,
      tools: [{ type: 'google_search' }],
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
