import { NextRequest, NextResponse } from 'next/server';
import dns from 'node:dns/promises';
import net from 'node:net';
import { z } from 'zod';
import { ai, extractJsonFromText, formatGeminiError, isSafeHttpUrl } from '@/lib/gemini';
import {
  AuditArchitectureProfile,
  AuditProtocolStage,
  clampStr,
  FIELD_LIMITS,
  QC_LAYERS,
  QcLayerId,
  QcSeverityId,
} from '@/lib/types';

export const maxDuration = 120;

const requestSchema = z.object({
  targetUrl: z.string().min(1).max(500),
  appName: z.string().max(120).optional().default(''),
  targetDomain: z.string().max(200).optional().default(''),
  notes: z.string().max(1500).optional().default(''),
  layerFilter: z
    .enum([
      'all',
      'perf_security',
      'ux_beauty',
      'functional',
      'performance',
      'security',
      'content',
      'playstore',
    ])
    .optional()
    .default('all'),
  screenshots: z
    .array(
      z.object({
        mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
        dataBase64: z.string().min(1).max(6_000_000),
      })
    )
    .max(6)
    .optional()
    .default([]),
});

interface RawQcItem {
  layer?: string;
  agentName?: string;
  severity?: string;
  titleBm?: string;
  titleEn?: string;
  findingBm?: string;
  findingEn?: string;
  fixStepsBm?: string;
  fixStepsEn?: string;
  evidence?: string;
}

interface RawProtocolStage {
  layer?: string;
  stageNameBm?: string;
  stageNameEn?: string;
  status?: string;
  checksRun?: number;
  passedChecks?: number;
  failedChecks?: number;
  summaryBm?: string;
  summaryEn?: string;
}

interface RawAuditPayload {
  detectedAppName?: string;
  summaryBm?: string;
  summaryEn?: string;
  architectureSummaryBm?: string;
  architectureSummaryEn?: string;
  detectedStack?: string[];
  protocolStages?: RawProtocolStage[];
  items?: RawQcItem[];
}

const VALID_LAYERS = new Set<QcLayerId>([
  'ux_beauty',
  'functional',
  'performance',
  'security',
  'content',
  'playstore',
]);

const VALID_SEVERITIES = new Set<QcSeverityId>([
  'critical',
  'visual_issue',
  'medium',
  'suggestion',
]);

function isPrivateOrReservedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // AWS/GCP link-local metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (family === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // Link-local
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

async function isPublicRoutableUrl(rawUrl: string): Promise<URL | null> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal'
    ) {
      return null;
    }
    if (net.isIP(host)) {
      return isPrivateOrReservedIp(host) ? null : parsed;
    }
    const resolved = await dns.lookup(host, { all: true });
    if (!resolved.length) return null;
    for (const entry of resolved) {
      if (isPrivateOrReservedIp(entry.address)) return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

interface LiveProbeDiagnostics {
  httpStatus: number | null;
  responseTimeMs: number | null;
  httpsEnabled: boolean;
  detectedStack: string[];
  hasViewportMeta: boolean;
  hasManifest: boolean;
  hasOpenGraph: boolean;
  hasPrivacyLink: boolean;
  hasDeleteAccountLink: boolean;
  hasTermsLink: boolean;
  hasOfflineLink: boolean;
  hasTouchTarget48: boolean;
  securityHeadersPresent: string[];
  missingSecurityHeaders: string[];
  pageTitle: string;
  formsCount: number;
  linksCount: number;
  imagesWithoutAlt: number;
  htmlBytes: number;
  inlineScriptCount: number;
  renderBlockingScripts: number;
  mixedContentCount: number;
  contentEncoding: string;
  cacheControl: string;
  permissionsPolicy: string;
  buttonsCount: number;
  probeNote: string;
}

const KEY_SECURITY_HEADERS = [
  'strict-transport-security',
  'content-security-policy',
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy',
  'permissions-policy',
];

async function probeTargetArchitecture(rawUrl: string): Promise<LiveProbeDiagnostics> {
  const base: LiveProbeDiagnostics = {
    httpStatus: null,
    responseTimeMs: null,
    httpsEnabled: rawUrl.trim().toLowerCase().startsWith('https://'),
    detectedStack: [],
    hasViewportMeta: false,
    hasManifest: false,
    hasOpenGraph: false,
    hasPrivacyLink: false,
    hasDeleteAccountLink: false,
    hasTermsLink: false,
    hasOfflineLink: false,
    hasTouchTarget48: false,
    securityHeadersPresent: [],
    missingSecurityHeaders: [...KEY_SECURITY_HEADERS],
    pageTitle: '',
    formsCount: 0,
    linksCount: 0,
    imagesWithoutAlt: 0,
    htmlBytes: 0,
    inlineScriptCount: 0,
    renderBlockingScripts: 0,
    mixedContentCount: 0,
    contentEncoding: 'none',
    cacheControl: 'none',
    permissionsPolicy: 'none',
    buttonsCount: 0,
    probeNote: 'Live probe skipped or unreachable',
  };

  let currentUrl = await isPublicRoutableUrl(rawUrl);
  if (!currentUrl) {
    base.probeNote = 'URL blocked by public-host safety check or unresolved DNS.';
    return base;
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    let res: Response | null = null;
    for (let hop = 0; hop < 3; hop++) {
      res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'LapisQC-AuditProbe/1.0 (+https://lapisqc.studio)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) break;
        const nextUrl = new URL(loc, currentUrl).toString();
        const verifiedNext = await isPublicRoutableUrl(nextUrl);
        if (!verifiedNext) {
          base.probeNote = 'Redirect target blocked by public-host safety check.';
          return base;
        }
        currentUrl = verifiedNext;
        continue;
      }
      break;
    }

    if (!res) return base;
    base.httpStatus = res.status;
    base.responseTimeMs = Date.now() - startedAt;
    base.httpsEnabled = currentUrl.protocol === 'https:';

    const present: string[] = [];
    const missing: string[] = [];
    for (const h of KEY_SECURITY_HEADERS) {
      if (res.headers.get(h)) present.push(h);
      else missing.push(h);
    }
    base.securityHeadersPresent = present;
    base.missingSecurityHeaders = missing;

    const stackSet = new Set<string>();
    const poweredBy = (res.headers.get('x-powered-by') || '').toLowerCase();
    const serverHdr = (res.headers.get('server') || '').toLowerCase();
    if (poweredBy.includes('next.js')) stackSet.add('Next.js');
    if (poweredBy.includes('express')) stackSet.add('Express');
    if (serverHdr.includes('vercel') || res.headers.get('x-vercel-id')) stackSet.add('Vercel');
    if (serverHdr.includes('cloudflare') || res.headers.get('cf-ray')) stackSet.add('Cloudflare');
    if (res.headers.get('x-firebase-hosting-version') || serverHdr.includes('firebase')) {
      stackSet.add('Firebase Hosting');
    }

    base.contentEncoding = res.headers.get('content-encoding') || 'none';
    base.cacheControl = res.headers.get('cache-control') || 'none';
    base.permissionsPolicy = res.headers.get('permissions-policy') || 'none';

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
      const reader = res.body?.getReader();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder('utf-8');
        let bytesRead = 0;
        while (bytesRead < 120_000) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          bytesRead += value.byteLength;
          html += decoder.decode(value, { stream: true });
        }
        base.htmlBytes = bytesRead;
        await reader.cancel().catch(() => {});
      }

      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (titleMatch?.[1]) {
        base.pageTitle = titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 120);
      }
      base.hasViewportMeta = /<meta[^>]+name=["']viewport["']/i.test(html);
      base.hasManifest = /<link[^>]+rel=["']manifest["']/i.test(html);
      base.hasOpenGraph = /<meta[^>]+property=["']og:/i.test(html);
      base.hasPrivacyLink = /href=["'][^"']*\/privacy\b/i.test(html);
      base.hasDeleteAccountLink = /href=["'][^"']*\/delete-account\b/i.test(html);
      base.hasTermsLink = /href=["'][^"']*\/terms\b/i.test(html);
      base.hasOfflineLink = /href=["'][^"']*\/offline\b/i.test(html);
      base.hasTouchTarget48 = /min-h-\[(?:44|48)px\]/i.test(html);

      if (html.includes('/_next/')) stackSet.add('Next.js');
      if (html.includes('__NEXT_DATA__') || html.includes('__next_f')) stackSet.add('React / Next.js');
      if (html.includes('data-reactroot') || html.includes('react-dom')) stackSet.add('React');
      if (html.includes('/@vite/client') || html.includes('vite')) stackSet.add('Vite');
      if (html.includes('wp-content') || html.includes('wp-includes')) stackSet.add('WordPress');
      if (html.includes('firebase') || html.includes('gstatic.com/firebasejs')) stackSet.add('Firebase');
      if (html.includes('tailwindcss') || /class=["'][^"']*\b(flex|grid|rounded-xl|bg-slate-)/i.test(html)) {
        stackSet.add('Tailwind CSS');
      }
      if (html.includes('flutter_bootstrap') || html.includes('flutter.js')) stackSet.add('Flutter Web');

      base.formsCount = (html.match(/<form\b/gi) || []).length;
      base.linksCount = (html.match(/<a\b/gi) || []).length;
      base.buttonsCount = (html.match(/<button\b/gi) || []).length;
      const imgTags = html.match(/<img\b[^>]*>/gi) || [];
      base.imagesWithoutAlt = imgTags.filter((tag) => !/\balt\s*=\s*["'][^"']+["']/i.test(tag)).length;

      const scriptTags = html.match(/<script\b[^>]*>/gi) || [];
      base.inlineScriptCount = scriptTags.filter((t) => !/\bsrc\s*=/i.test(t)).length;
      base.renderBlockingScripts = scriptTags.filter(
        (t) => /\bsrc\s*=/i.test(t) && !/\b(async|defer|nomodule|type\s*=\s*["']module["'])/i.test(t)
      ).length;
      if (base.httpsEnabled) {
        base.mixedContentCount = (html.match(/(?:src|href)\s*=\s*["']http:\/\//gi) || []).length;
      }
    }

    base.detectedStack = Array.from(stackSet).slice(0, 8);
    base.probeNote = `HTTP ${res.status} in ${base.responseTimeMs}ms`;
    return base;
  } catch (err) {
    base.responseTimeMs = Date.now() - startedAt;
    base.probeNote = err instanceof Error ? `Probe note: ${err.message.slice(0, 90)}` : 'Live probe timed out';
    return base;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = requestSchema.parse(await req.json());
    if (!isSafeHttpUrl(body.targetUrl)) {
      return NextResponse.json(
        { error: 'Please provide a valid http:// or https:// URL.' },
        { status: 400 }
      );
    }

    // Stage 0: Safe live HTTP/HTML architecture probe
    const probe = await probeTargetArchitecture(body.targetUrl);

    const inputBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [];

    for (const shot of body.screenshots) {
      inputBlocks.push({
        type: 'image',
        mime_type: shot.mimeType,
        data: shot.dataBase64,
      });
    }

    const scopeLine =
      body.layerFilter === 'all'
        ? 'Execute the 7 core app testing agent protocol stages (1. ux_beauty, 2. functional, 3. performance, 4. security, 5. content, 6. Agent 6: Buttons/Voice/Audio/Maps, 7. Agent 7: Auth/In-App Billing/Offline PWA) — DO NOT audit or emit any "playstore" layer issues here (Agent 8 Google Play lives exclusively in Tab 2 Google Play Store). Report ONLY genuine remaining defects (0 to 6 items max; return 0 items if the app passes cleanly).'
        : body.layerFilter === 'perf_security'
          ? 'Execute a DEEP AUTOMATED PERFORMANCE & SECURITY AUDIT focusing exclusively on "performance" and "security" layers. Report ONLY genuine remaining defects grounded in real HTTP telemetry (0 to 4 items max if all 6 security headers, HTTPS, Brotli, and 0 render-blocking scripts already pass).'
          : `Execute a deep re-test on the "${body.layerFilter}" layer and report ONLY genuine remaining issues (0 to 3 items max; return 0 items if the layer passes cleanly) plus protocol stage status.`;

    inputBlocks.push({
      type: 'text',
      text: `You are an Automated Multi-Layer Testing Agent Protocol running a deep architectural inspection and functional QA sweep on this target application:

TARGET APPLICATION:
- Target URL: ${body.targetUrl}
- App Name (user input): ${body.appName || '(detect from URL/HTML/screenshots)'}
- Main Destination Domain: ${body.targetDomain || '(not set yet)'}
- Extra Functional Notes: ${body.notes || 'None provided'}
- Attached Screenshots Count: ${body.screenshots.length}

LIVE SERVER ARCHITECTURE PROBE TELEMETRY (use these real observed facts!):
- HTTP Status: ${probe.httpStatus ?? 'Unreachable / Timeout'}
- Response Latency (TTFB): ${probe.responseTimeMs !== null ? `${probe.responseTimeMs}ms` : 'N/A'}
- Initial HTML Sample Size: ${probe.htmlBytes} bytes | Compression: ${probe.contentEncoding} | Cache-Control: ${probe.cacheControl}
- Render-Blocking Scripts: ${probe.renderBlockingScripts} | Inline Scripts: ${probe.inlineScriptCount} | Mixed Content (http:// refs): ${probe.mixedContentCount}
- HTTPS Enabled: ${probe.httpsEnabled ? 'Yes' : 'No'}
- Detected Stack Signals: ${probe.detectedStack.length ? probe.detectedStack.join(', ') : 'Unknown from initial HTML'}
- HTML <title>: ${probe.pageTitle || '(not detected)'}
- Mobile Viewport Meta: ${probe.hasViewportMeta ? 'Present' : 'Missing or SPA-only'}
- PWA Manifest: ${probe.hasManifest ? 'Present' : 'Missing'}
- OpenGraph Meta Tags: ${probe.hasOpenGraph ? 'Present' : 'Missing'}
- Verified Play Store & Legal Links in HTML: Privacy Policy (/privacy)=${probe.hasPrivacyLink ? 'PRESENT' : 'MISSING'} | Delete Account (/delete-account)=${probe.hasDeleteAccountLink ? 'PRESENT' : 'MISSING'} | Terms (/terms)=${probe.hasTermsLink ? 'PRESENT' : 'MISSING'} | Offline Fallback (/offline)=${probe.hasOfflineLink ? 'PRESENT' : 'MISSING'}
- Mobile 44px/48px Tap Target Classes in HTML: ${probe.hasTouchTarget48 ? 'PRESENT' : 'Not detected'}
- Forms Detected: ${probe.formsCount} | Links Detected: ${probe.linksCount} | Buttons Detected: ${probe.buttonsCount} | Images Missing Alt: ${probe.imagesWithoutAlt}
- Permissions-Policy Header (Mic/Geo): ${probe.permissionsPolicy}
- Security Headers Present: ${probe.securityHeadersPresent.join(', ') || 'None'}
- Missing Key Security Headers: ${probe.missingSecurityHeaders.join(', ') || 'None'}
- Probe Note: ${probe.probeNote}

STRICT ACCURACY RULE: Do NOT fabricate "critical" or "visual_issue" defects for items already verified as PRESENT/PASS in the live probe above (for example: if /privacy and /delete-account are PRESENT, if Render-Blocking Scripts is 0, if all 6 security headers are present, or if 44px/48px tap targets are PRESENT). Only use "critical" or "visual_issue" for real, verified failures; use "suggestion" or "medium" for optional enhancements or manual Play Console steps (like 12-tester closed testing).

${scopeLine}

AUTOMATED 8-AGENT SEQUENTIAL TESTING PROTOCOL:
1. ux_beauty — Ejen 1 (UX, UI & Kecantikan Visual): Audit visual hierarchy, mobile tap targets, contrast, layout spacing, awkward or dated UI elements, and appeal for ages 12–50. Mark visual defects as "visual_issue".
2. functional — Ejen 2 (Aliran Fungsi & Ralat): Deep functional test of navigation flows, forms, broken links/HTTP errors, state handling, edge cases, and error states. Mark exact bugs/blockers as "critical".
3. performance — Ejen 3 (Prestasi & Responsif): Analyze latency (${probe.responseTimeMs ?? 'unknown'}ms), HTML weight (${probe.htmlBytes} bytes), render-blocking scripts (${probe.renderBlockingScripts}), compression (${probe.contentEncoding}), cache headers (${probe.cacheControl}), viewport meta, and mobile rendering smoothness.
4. security — Ejen 4 (Keselamatan & Privasi): Verify HTTPS, missing HTTP security headers (${probe.missingSecurityHeaders.join(', ') || 'none'}), inline script XSS surface (${probe.inlineScriptCount}), mixed content (${probe.mixedContentCount}), form input validation, auth boundaries, and privacy policy visibility.
5. content — Ejen 5 (Kandungan & Kesesuaian Umur 12–50): Audit SEO/OG metadata, clarity of onboarding value proposition, bilingual readiness (BM/EN), and readability across ages 12–50.
6. functional (agentName: "Ejen 6 · Butang, Suara & Peta") — Ejen 6 (Butang, Suara/Audio & Peta/GPS): Audit interactive buttons (${probe.buttonsCount} detected), voice/audio/TTS & microphone permissions (${probe.permissionsPolicy}), and maps/geolocation readiness. Only flag REAL broken buttons, blocked microphone/geolocation headers, or audio failures.
7. functional (agentName: "Ejen 7 · Log Masuk, Bayaran & Offline") — Ejen 7 (Log Masuk, Pembayaran Dalam App & Mod Luar Talian): Audit Firebase/Supabase Auth login/logout flow, in-app purchase/ad gates, and PWA offline fallback (/offline=${probe.hasOfflineLink ? 'PRESENT' : 'MISSING'}).
8. playstore — Ejen 8 (Google Play Store & Ujian Tertutup — ONLY when layerFilter === "playstore"): Verify Play Store compliance (Privacy Policy URL, in-app account/data deletion path, Data Safety declarations, and 12-tester × 14-day closed testing readiness).

STRICT ZERO-FALSE-POSITIVE RULE:
- ONLY report REAL, verifiable defects directly observed in the live probe or screenshots.
- NEVER invent hypothetical, nitpicky, cosmetic, or already-fixed issues just to populate "items".
- If HTTP is 200, HTTPS is active, missingSecurityHeaders is empty, mixedContentCount is 0, renderBlockingScripts is 0, viewport & manifest are present, and no broken UI is visible, return "items": [] (0 issues) and mark all protocolStages as "pass" with failedChecks: 0!

IMPORTANT: Return ONLY valid JSON matching this exact structure:
{
  "detectedAppName": "short name <= 60 chars",
  "summaryBm": "1-2 ayat ringkasan jujur hasil protokol ujian & kualiti aplikasi",
  "summaryEn": "1-2 sentence honest summary of testing protocol findings & app quality",
  "architectureSummaryBm": "2 ayat analisis seni bina aplikasi berdasarkan probe sebenar & pemeriksaan lapisan",
  "architectureSummaryEn": "2 sentence application architecture analysis grounded in live probe & layered checks",
  "detectedStack": ["Next.js", "Tailwind CSS", "..."],
  "protocolStages": [
    {
      "layer": "ux_beauty",
      "stageNameBm": "Tahap 1 · Audit Seni Bina UI & Visual",
      "stageNameEn": "Stage 1 · UI & Visual Polish Audit",
      "status": "pass | warn | fail",
      "checksRun": 8,
      "passedChecks": 6,
      "failedChecks": 2,
      "summaryBm": "Ringkasan ringkas ujian tahap ini",
      "summaryEn": "Brief summary of checks run in this stage"
    }
  ],
  "items": [
    {
      "layer": "ux_beauty | functional | performance | security | content | playstore",
      "agentName": "e.g. Ejen 2 · Aliran Fungsi & Ralat",
      "severity": "critical | visual_issue | medium | suggestion",
      "titleBm": "Tajuk pepijat / isu tepat (BM)",
      "titleEn": "Exact bug / issue title (EN)",
      "findingBm": "Huraian tepat pepijat, impak, dan punca dalam BM",
      "findingEn": "Exact bug description, impact, and root cause in EN",
      "fixStepsBm": "Langkah pembetulan teknikal yang jelas dalam BM",
      "fixStepsEn": "Concrete technical correction steps in EN",
      "evidence": "Specific URL path, HTTP header, HTML element, latency figure, or screenshot location"
    }
  ]
}`,
    });

    const interaction = await ai.interactions.create({
      model: body.layerFilter === 'perf_security' ? 'gemini-4-neon' : 'gemini-helium',
      input: inputBlocks,
      tools: [{ type: 'url_context' }, { type: 'google_search' }],
      generation_config: {
        thinking_level: body.layerFilter === 'perf_security' ? 'medium' : 'low',
      },
      store: false,
    });

    const parsed = extractJsonFromText<RawAuditPayload>(interaction.output_text);
    const sources: Array<{ url: string; title?: string }> = [];
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                sources.push({ url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }

    const sanitizedItems = (Array.isArray(parsed.items) ? parsed.items : [])
      .slice(0, 20)
      .map((item) => {
        const layer: QcLayerId = VALID_LAYERS.has(item.layer as QcLayerId)
          ? (item.layer as QcLayerId)
          : 'functional';
        const severity: QcSeverityId = VALID_SEVERITIES.has(item.severity as QcSeverityId)
          ? (item.severity as QcSeverityId)
          : 'medium';
        return {
          layer,
          agentName: clampStr(item.agentName, 120) || layer,
          severity,
          titleBm: clampStr(item.titleBm, FIELD_LIMITS.title) || 'Isu Semakan QC',
          titleEn: clampStr(item.titleEn, FIELD_LIMITS.title) || 'QC Review Item',
          findingBm: clampStr(item.findingBm, FIELD_LIMITS.finding),
          findingEn: clampStr(item.findingEn, FIELD_LIMITS.finding),
          fixStepsBm: clampStr(item.fixStepsBm, FIELD_LIMITS.fixSteps),
          fixStepsEn: clampStr(item.fixStepsEn, FIELD_LIMITS.fixSteps),
          evidence: clampStr(item.evidence, FIELD_LIMITS.evidence) || body.targetUrl,
        };
      })
      .filter((item) => {
        if (!item.findingBm && !item.findingEn) return false;
        // Agent 6 (playstore) lives exclusively in Tab 2 (Google Play Store), never cluttering Tab 1 'all'
        if (body.layerFilter === 'all' && item.layer === 'playstore') return false;
        return true;
      });

    // 0 items is a valid 100% PASS when the app has no real verified defects!
    const isCleanPass = sanitizedItems.length === 0;

    // Build complete 6-stage protocol matrix combining AI stages + sanitized item counts
    const rawStages = Array.isArray(parsed.protocolStages) ? parsed.protocolStages : [];
    const protocolStages: AuditProtocolStage[] = QC_LAYERS.map((layerMeta, idx) => {
      const found = rawStages.find((s) => s.layer === layerMeta.id);
      const layerItems = sanitizedItems.filter((i) => i.layer === layerMeta.id);
      const hasCritical = layerItems.some((i) => i.severity === 'critical');
      const hasVisualOrMed = layerItems.some(
        (i) => i.severity === 'visual_issue' || i.severity === 'medium'
      );
      const inferredStatus: 'pass' | 'warn' | 'fail' = isCleanPass
        ? 'pass'
        : hasCritical
          ? 'fail'
          : hasVisualOrMed
            ? 'warn'
            : 'pass';
      const status: 'pass' | 'warn' | 'fail' = isCleanPass
        ? 'pass'
        : found?.status === 'pass' || found?.status === 'warn' || found?.status === 'fail'
          ? found.status
          : inferredStatus;
      const failedChecks = isCleanPass
        ? 0
        : typeof found?.failedChecks === 'number' && found.failedChecks >= 0
          ? Math.min(20, Math.round(found.failedChecks))
          : layerItems.length;
      const checksRun =
        typeof found?.checksRun === 'number' && found.checksRun >= failedChecks
          ? Math.min(25, Math.max(4, Math.round(found.checksRun)))
          : Math.max(6, failedChecks + 4);
      const passedChecks = Math.max(0, checksRun - failedChecks);

      return {
        layer: layerMeta.id,
        stageNameBm:
          clampStr(found?.stageNameBm, 100) || `Tahap ${idx + 1} · ${layerMeta.labelBm}`,
        stageNameEn:
          clampStr(found?.stageNameEn, 100) || `Stage ${idx + 1} · ${layerMeta.labelEn}`,
        status,
        checksRun,
        passedChecks,
        failedChecks,
        summaryBm:
          clampStr(found?.summaryBm, 220) ||
          `${passedChecks}/${checksRun} semakan lulus · ${layerItems.length} isu ditemui.`,
        summaryEn:
          clampStr(found?.summaryEn, 220) ||
          `${passedChecks}/${checksRun} checks passed · ${layerItems.length} issues detected.`,
      };
    });

    const combinedStack = Array.from(
      new Set([
        ...probe.detectedStack,
        ...(Array.isArray(parsed.detectedStack)
          ? parsed.detectedStack.map((s) => clampStr(s, 40)).filter(Boolean)
          : []),
      ])
    ).slice(0, 10);

    const architectureProfile: AuditArchitectureProfile = {
      detectedStack: combinedStack,
      httpStatus: probe.httpStatus,
      responseTimeMs: probe.responseTimeMs,
      httpsEnabled: probe.httpsEnabled,
      hasViewportMeta: probe.hasViewportMeta,
      hasManifest: probe.hasManifest,
      hasOpenGraph: probe.hasOpenGraph,
      securityHeadersPresent: probe.securityHeadersPresent,
      missingSecurityHeaders: probe.missingSecurityHeaders,
      pageTitle: probe.pageTitle,
      probeNote: probe.probeNote,
      architectureSummaryBm:
        clampStr(parsed.architectureSummaryBm, 500) || clampStr(parsed.summaryBm, 500),
      architectureSummaryEn:
        clampStr(parsed.architectureSummaryEn, 500) || clampStr(parsed.summaryEn, 500),
    };

    return NextResponse.json({
      detectedAppName: clampStr(parsed.detectedAppName, FIELD_LIMITS.appName) || body.appName,
      summaryBm: clampStr(parsed.summaryBm, 600),
      summaryEn: clampStr(parsed.summaryEn, 600),
      architectureProfile,
      protocolStages,
      items: sanitizedItems,
      sources: sources.slice(0, 8),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}
