import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, extractJsonFromText, formatGeminiError } from '@/lib/gemini';
import { QcCodeFixReport, QcCodeFixSuggestion, QcLayerId, QcSeverityId } from '@/lib/types';

export const maxDuration = 60;

const IssueInputSchema = z.object({
  id: z.string().min(1).max(160),
  layer: z.enum(['ux_beauty', 'functional', 'performance', 'security', 'content', 'playstore']),
  severity: z.enum(['critical', 'visual_issue', 'medium', 'suggestion']),
  status: z.enum(['open', 'in_progress', 'fixed']).optional().default('open'),
  titleBm: z.string().max(300).optional().default(''),
  titleEn: z.string().max(300).optional().default(''),
  findingBm: z.string().max(1500).optional().default(''),
  findingEn: z.string().max(1500).optional().default(''),
  fixStepsBm: z.string().max(1500).optional().default(''),
  fixStepsEn: z.string().max(1500).optional().default(''),
  evidence: z.string().max(700).optional().default(''),
});

const RequestSchema = z.object({
  appName: z.string().max(160).optional().default('Web App'),
  targetUrl: z.string().max(500).optional().default(''),
  targetDomain: z.string().max(240).optional().default(''),
  frameworkHint: z
    .enum(['auto', 'nextjs_react', 'flutter_dart', 'android_kotlin', 'html_css_js'])
    .optional()
    .default('auto'),
  architectureSummary: z.string().max(1200).optional().default(''),
  detectedStack: z.array(z.string().max(80)).max(12).optional().default([]),
  issues: z.array(IssueInputSchema).min(1).max(12),
});

const FRAMEWORK_INSTRUCTIONS: Record<string, string> = {
  auto: 'Infer the most appropriate stack from detectedStack/targetUrl/evidence (defaulting to Next.js / React + Tailwind CSS or Android/Play Store config when relevant).',
  nextjs_react: 'Write idiomatic TypeScript + Next.js App Router / React + Tailwind CSS code patches (or next.config.ts / security middleware when applicable).',
  flutter_dart: 'Write idiomatic Flutter (Dart) widget / state / AndroidManifest.xml / build.gradle code patches.',
  android_kotlin: 'Write idiomatic Android Kotlin / Jetpack Compose / AndroidManifest.xml / Gradle code patches.',
  html_css_js: 'Write clean modern HTML5, CSS3, and vanilla TypeScript/JavaScript code patches.',
};

const CODE_FIX_SCHEMA = {
  type: 'object',
  properties: {
    executiveDiagnosisBm: { type: 'string' },
    executiveDiagnosisEn: { type: 'string' },
    detectedStackHint: { type: 'string' },
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          issueId: { type: 'string' },
          issueTitle: { type: 'string' },
          layer: {
            type: 'string',
            enum: ['ux_beauty', 'functional', 'performance', 'security', 'content', 'playstore'],
          },
          severity: {
            type: 'string',
            enum: ['critical', 'visual_issue', 'medium', 'suggestion'],
          },
          targetFileHint: { type: 'string' },
          rootCauseBm: { type: 'string' },
          rootCauseEn: { type: 'string' },
          patchStrategyBm: { type: 'string' },
          patchStrategyEn: { type: 'string' },
          codeLanguage: { type: 'string' },
          beforeSnippet: { type: 'string' },
          afterSnippet: { type: 'string' },
          verificationStepsBm: { type: 'array', items: { type: 'string' } },
          verificationStepsEn: { type: 'array', items: { type: 'string' } },
          estimatedEffort: {
            type: 'string',
            enum: ['quick_5m', 'moderate_20m', 'deep_1h'],
          },
        },
        required: [
          'issueId',
          'issueTitle',
          'layer',
          'severity',
          'targetFileHint',
          'rootCauseBm',
          'rootCauseEn',
          'patchStrategyBm',
          'patchStrategyEn',
          'codeLanguage',
          'beforeSnippet',
          'afterSnippet',
          'verificationStepsBm',
          'verificationStepsEn',
          'estimatedEffort',
        ],
      },
    },
  },
  required: ['executiveDiagnosisBm', 'executiveDiagnosisEn', 'detectedStackHint', 'suggestions'],
};

export async function POST(req: Request) {
  try {
    const rawBody = await req.json();
    const parsed = RequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Senarai isu QC tidak sah untuk dianalisis.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const {
      appName,
      targetUrl,
      targetDomain,
      frameworkHint,
      architectureSummary,
      detectedStack,
      issues,
    } = parsed.data;

    const issueCatalog = issues
      .map(
        (it, idx) =>
          `${idx + 1}. [id=${it.id}] [layer=${it.layer}] [severity=${it.severity}] [status=${it.status}]
   Title (BM): ${it.titleBm || it.titleEn}
   Title (EN): ${it.titleEn || it.titleBm}
   Finding (BM): ${it.findingBm || it.findingEn}
   Finding (EN): ${it.findingEn || it.findingBm}
   Existing Fix Hint: ${it.fixStepsEn || it.fixStepsBm}
   Evidence/Location: ${it.evidence || 'N/A'}`
      )
      .join('\n\n');

    const prompt = `You are a Principal Software Architect & Automated Remediation Engineer.
Analyze the following QC issue list for "${appName || 'Target App'}" (${targetUrl || targetDomain || 'unspecified URL'}) and produce deep root-cause diagnosis plus concrete, production-ready Before → After code fix patches.

Stack Context:
- Requested Stack Target: ${frameworkHint} (${FRAMEWORK_INSTRUCTIONS[frameworkHint]})
- Detected Architecture Stack: ${detectedStack.length > 0 ? detectedStack.join(', ') : 'Not probed yet'}
- Architecture Summary: ${architectureSummary || 'None provided'}

QC Issues to Analyze (${issues.length} total):
${issueCatalog}

Requirements:
1. Return ONE detailed remediation suggestion in "suggestions" for EVERY issue provided above, preserving its exact "issueId", "layer", and "severity". Order them by highest remediation priority (critical & security/functional blockers first, then visual_issue, medium, suggestion).
2. "targetFileHint" must give a realistic concrete file path or config target (e.g., "next.config.ts", "app/layout.tsx", "components/Header.tsx", "android/app/src/main/AndroidManifest.xml").
3. "beforeSnippet" should be a concise 4-10 line snippet illustrating the typical defective pattern causing the finding.
4. "afterSnippet" must be a clean, realistic, copy-ready 8-22 line production-grade code fix (no hand-waving TODO comments, secure by default, accessible, responsive).
5. Provide concise, accurate Bahasa Malaysia ("*Bm") AND English ("*En") explanations for executiveDiagnosis, rootCause, patchStrategy, and 2-3 concrete verificationSteps per issue.
6. Return ONLY valid JSON strictly matching the schema.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-4-neon',
      input: prompt,
      store: false,
      generation_config: {
        thinking_level: 'medium',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CODE_FIX_SCHEMA,
      },
    });

    if (!interaction.output_text) {
      throw new Error('AI tidak memulangkan cadangan kod. Sila cuba lagi.');
    }

    const raw = extractJsonFromText<Partial<QcCodeFixReport>>(interaction.output_text);
    const issueMap = new Map(issues.map((i) => [i.id, i]));
    const validLayers = new Set<QcLayerId>([
      'ux_beauty',
      'functional',
      'performance',
      'security',
      'content',
      'playstore',
    ]);
    const validSev = new Set<QcSeverityId>(['critical', 'visual_issue', 'medium', 'suggestion']);

    const suggestions: QcCodeFixSuggestion[] = (Array.isArray(raw.suggestions) ? raw.suggestions : [])
      .slice(0, 12)
      .map((s, idx) => {
        const matched = issueMap.get(String(s.issueId || '')) ?? issues[idx];
        const layer: QcLayerId = validLayers.has(s.layer as QcLayerId)
          ? (s.layer as QcLayerId)
          : (matched?.layer ?? 'functional');
        const severity: QcSeverityId = validSev.has(s.severity as QcSeverityId)
          ? (s.severity as QcSeverityId)
          : (matched?.severity ?? 'medium');
        const effort =
          s.estimatedEffort === 'quick_5m' ||
          s.estimatedEffort === 'moderate_20m' ||
          s.estimatedEffort === 'deep_1h'
            ? s.estimatedEffort
            : 'moderate_20m';

        return {
          issueId: matched?.id ?? String(s.issueId || `issue_${idx}`),
          issueTitle: String(s.issueTitle || matched?.titleBm || matched?.titleEn || 'QC Issue'),
          layer,
          severity,
          targetFileHint: String(s.targetFileHint || 'src/app/page.tsx'),
          rootCauseBm: String(s.rootCauseBm || ''),
          rootCauseEn: String(s.rootCauseEn || ''),
          patchStrategyBm: String(s.patchStrategyBm || ''),
          patchStrategyEn: String(s.patchStrategyEn || ''),
          codeLanguage: String(s.codeLanguage || 'tsx').toLowerCase(),
          beforeSnippet: String(s.beforeSnippet || ''),
          afterSnippet: String(s.afterSnippet || ''),
          verificationStepsBm: Array.isArray(s.verificationStepsBm)
            ? s.verificationStepsBm.map(String).slice(0, 4)
            : [],
          verificationStepsEn: Array.isArray(s.verificationStepsEn)
            ? s.verificationStepsEn.map(String).slice(0, 4)
            : [],
          estimatedEffort: effort,
        };
      });

    const report: QcCodeFixReport = {
      executiveDiagnosisBm: String(raw.executiveDiagnosisBm || ''),
      executiveDiagnosisEn: String(raw.executiveDiagnosisEn || ''),
      detectedStackHint: String(raw.detectedStackHint || frameworkHint),
      analyzedCount: suggestions.length,
      suggestions,
    };

    return NextResponse.json({ report });
  } catch (err) {
    return NextResponse.json({ error: formatGeminiError(err) }, { status: 500 });
  }
}
