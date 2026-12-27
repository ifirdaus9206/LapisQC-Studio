import { NextResponse } from 'next/server';
import { ai, extractJsonFromText, isSafeHttpUrl } from '@/lib/gemini';
import { AI_MODELS } from '@/lib/aiRouter';

export const maxDuration = 30;

function normalizeTargetUrl(rawUrl?: string, rawDomain?: string): string | null {
  const candidate = (rawUrl || rawDomain || '').trim();
  if (!candidate) return null;
  const withProto = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  if (!isSafeHttpUrl(withProto)) return null;
  return withProto;
}

function resolveAbsUrl(baseUrl: string, maybeRel: string): string | null {
  try {
    const abs = new URL(maybeRel, baseUrl).toString();
    return isSafeHttpUrl(abs) ? abs : null;
  } catch {
    return null;
  }
}

async function fetchImageAsBase64(url: string): Promise<{
  mimeType: string;
  dataBase64: string;
  previewUrl: string;
  name: string;
} | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'LapisQC-BrandFetcher/1.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < 500 || buf.byteLength > 4_000_000) return null;
    const mimeType = ct.split(';')[0].trim() || 'image/png';
    const dataBase64 = buf.toString('base64');
    const urlPath = new URL(url).pathname.split('/').pop() || 'app-logo.png';
    return {
      mimeType,
      dataBase64,
      previewUrl: `data:${mimeType};base64,${dataBase64}`,
      name: urlPath,
    };
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      targetUrl?: string;
      url?: string;
      targetDomain?: string;
      appName?: string;
    };
    const fullUrl = normalizeTargetUrl(body.targetUrl || body.url, body.targetDomain);
    if (!fullUrl) {
      return NextResponse.json(
        { error: 'Sila masukkan pautan atau domain aplikasi yang sah (contoh: https://morningglowai.fzhab.online).' },
        { status: 400 }
      );
    }

    const origin = new URL(fullUrl).origin;
    const hostname = new URL(fullUrl).hostname;

    let html = '';
    try {
      const pageRes = await fetch(fullUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LapisQC/1.0)' },
        signal: AbortSignal.timeout(10_000),
      });
      if (pageRes.ok) {
        html = await pageRes.text();
      }
    } catch {
      html = '';
    }

    // 1. Kumpul calon URL logo berkualiti tinggi (manifest -> pwa-512 -> icon-512 -> logo-fz -> apple-touch-icon -> og:image -> favicon)
    const candidateUrls: string[] = [];

    // Semak manifest.webmanifest / manifest.json
    const manifestMatch = html.match(/<link[^>]+rel=["']manifest["'][^>]+href=["']([^"']+)["']/i);
    const manifestUrls = [
      ...(manifestMatch?.[1] ? [resolveAbsUrl(fullUrl, manifestMatch[1])] : []),
      `${origin}/manifest.webmanifest`,
      `${origin}/manifest.json`,
    ].filter(Boolean) as string[];

    for (const mUrl of manifestUrls) {
      try {
        const mRes = await fetch(mUrl, { signal: AbortSignal.timeout(5000) });
        if (!mRes.ok) continue;
        const mJson = (await mRes.json()) as { icons?: Array<{ src?: string; sizes?: string }> };
        if (Array.isArray(mJson.icons)) {
          const sorted = [...mJson.icons].sort((a, b) => {
            const sa = parseInt(String(a.sizes || '0'), 10) || 0;
            const sb = parseInt(String(b.sizes || '0'), 10) || 0;
            return sb - sa;
          });
          for (const ic of sorted) {
            if (ic.src) {
              const abs = resolveAbsUrl(origin, ic.src);
              if (abs) candidateUrls.push(abs);
            }
          }
          break;
        }
      } catch {
        // try next manifest
      }
    }

    // Calon langsung berkualiti tinggi
    candidateUrls.push(
      `${origin}/logo-fz.png`,
      `${origin}/pwa-512x512.png`,
      `${origin}/icon-512.png`,
      `${origin}/apple-touch-icon.png`,
      `${origin}/pwa-192x192.png`,
      `${origin}/icon-192.png`
    );

    // Ekstrak link icon & og:image dari HTML
    const iconMatches = html.matchAll(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["']/gi);
    for (const m of iconMatches) {
      const abs = resolveAbsUrl(fullUrl, m[1]);
      if (abs) candidateUrls.push(abs);
    }
    const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (ogMatch?.[1]) {
      const abs = resolveAbsUrl(fullUrl, ogMatch[1]);
      if (abs) candidateUrls.push(abs);
    }
    candidateUrls.push(`${origin}/favicon.ico`);

    let logo: {
      id: string;
      name: string;
      mimeType: string;
      dataBase64: string;
      previewUrl: string;
      sourceUrl: string;
    } | null = null;

    const seen = new Set<string>();
    for (const url of candidateUrls) {
      if (seen.has(url)) continue;
      seen.add(url);
      const fetched = await fetchImageAsBase64(url);
      if (fetched) {
        logo = {
          id: `auto_logo_${Date.now()}`,
          ...fetched,
          sourceUrl: url,
        };
        break;
      }
    }

    // 1b. Auto-tangkap sehingga 6 tangkap layar terbaik merentasi halaman & sudut skrin aplikasi (telefon + tab utama + desktop + privasi)
    const discoveredTargets: Array<{ label: string; thumbUrl: string }> = [
      {
        label: `${hostname}-1-utama-telefon.png`,
        thumbUrl: `https://image.thum.io/get/width/430/crop/844/noanimate/${fullUrl}`,
      },
      {
        label: `${hostname}-2-desktop.png`,
        thumbUrl: `https://image.thum.io/get/width/1200/crop/720/noanimate/${fullUrl}`,
      },
    ];

    // Kesan laluan dalaman / tab dari manifest atau HTML supaya 6 gambar meliputi bahagian terbaik app
    const extraRoutes: Array<{ label: string; url: string }> = [];
    if (hostname.includes('morningglow')) {
      extraRoutes.push(
        { label: `${hostname}-3-jadual.png`, url: `${origin}/?tab=jadual` },
        { label: `${hostname}-4-persediaan.png`, url: `${origin}/?tab=persediaan` },
        { label: `${hostname}-5-keluarga.png`, url: `${origin}/?tab=rutin_keluarga` },
        { label: `${hostname}-6-privasi.png`, url: `${origin}/privacy` }
      );
    } else {
      const hrefMatches = Array.from(html.matchAll(/href=["'](\/[a-zA-Z0-9_/?=&-]{2,60})["']/g))
        .map((m) => m[1])
        .filter(
          (p) =>
            !p.startsWith('/_next') &&
            !p.startsWith('/api') &&
            !p.includes('.png') &&
            !p.includes('.ico') &&
            !p.includes('.css') &&
            p !== '/'
        );
      const uniquePaths = Array.from(new Set(hrefMatches)).slice(0, 4);
      uniquePaths.forEach((p, idx) => {
        extraRoutes.push({
          label: `${hostname}-${idx + 3}-${p.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 20)}.png`,
          url: `${origin}${p}`,
        });
      });
    }

    for (const r of extraRoutes) {
      discoveredTargets.push({
        label: r.label,
        thumbUrl: `https://image.thum.io/get/width/430/crop/844/noanimate/${r.url}`,
      });
    }

    const shotResults = await Promise.allSettled(
      discoveredTargets.slice(0, 6).map(async (t, idx) => {
        const fetched = await fetchImageAsBase64(t.thumbUrl);
        if (!fetched) return null;
        return {
          id: `auto_shot_${Date.now()}_${idx}`,
          ...fetched,
          name: t.label,
          sourceUrl: t.thumbUrl,
        };
      })
    );

    const appScreenshots = shotResults
      .map((r) => (r.status === 'fulfilled' ? r.value : null))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .slice(0, 6);
    const appScreenshot = appScreenshots[0] ?? null;

    // 2. Ekstrak teks laman web & guna AI pilih tetapan terbaik (tagline, gaya visual, cara cuba app untuk Panel 3!)
    const pageTitle = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() || '';
    const metaDesc =
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1]?.trim() || '';
    const plainText = html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 2200);

    const appLabel = body.appName?.trim() || pageTitle.split(/[—–|-]/)[0]?.trim() || hostname;
    const summaryDesc =
      metaDesc.trim() ||
      plainText.slice(0, 240).trim() ||
      `Aplikasi web pintar ${appLabel} di ${hostname} yang membantu pengguna harian dengan pengalaman pantas dan mesra telefon.`;

    const fallbackBriefNote = [
      `📌 App Ini Dibina Untuk Apa: ${appLabel} ialah aplikasi web pintar yang membantu pengguna menyelesaikan tugasan harian secara pantas terus dari pelayar atau telefon.`,
      `⚙️ Cara Kerja Link & App Ini: Apabila pengguna membuka ${fullUrl}, sistem memaparkan antara muka interaktif (${summaryDesc.slice(0, 150)}).`,
      `💡 Masalah Yang Diselesaikan: Memudahkan pengguna mendapatkan hasil segera tanpa proses rumit atau pemasangan berat.`,
      `🌐 Link & Domain Dikunci: ${fullUrl}`,
    ].join('\n');

    let aiAutofill: {
      appName: string;
      brandTagline: string;
      selectedStyle: 'cinematic' | 'stylized3d' | 'photorealistic' | 'comic';
      howToTryPanel3Bm: string;
      appBriefNoteBm: string;
    } = {
      appName: appLabel,
      brandTagline: metaDesc.slice(0, 140) || `Aplikasi pintar ${hostname} — cuba percuma sekarang!`,
      selectedStyle: 'cinematic',
      howToTryPanel3Bm: `Buka https://fzhab.online, pilih aplikasi ${appLabel} secara percuma dan lihat hasil pintar dalam beberapa saat.`,
      appBriefNoteBm: fallbackBriefNote,
    };

    try {
      const prompt = `Anda ialah pakar penjenamaan & pengarah iklan TikTok Malaysia.
Kaji maklumat laman web aplikasi ini dan PILIH tetapan paling menarik perhatian untuk pengguna (supaya pengguna tidak perlu pening memilih):

URL: ${fullUrl}
Domain: ${hostname}
Tajuk Laman: ${pageTitle || '(tiada)'}
Penerangan Meta: ${metaDesc || '(tiada)'}
Petikan Kandungan: ${plainText || '(tiada)'}

Pulangkan HANYA JSON sah tanpa markdown:
{
  "appName": "Nama ringkas & kemas aplikasi (maks 40 aksara)",
  "brandTagline": "Tagline Bahasa Malaysia pendek yang paling menarik perhatian (maks 90 aksara)",
  "selectedStyle": "Pilih SATU terbaik daripada: cinematic | stylized3d | photorealistic | comic",
  "howToTryPanel3Bm": "Arahan jelas 2 ayat Bahasa Malaysia untuk Video Panel 3 (Imej 3) tentang cara paling menarik & mudah untuk penonton mencuba aplikasi ini di ${hostname} secara percuma.",
  "appBriefNoteBm": "Nota lengkap 4 baris Bahasa Malaysia mengikut format tepat ini:\\n📌 App Ini Dibina Untuk Apa: ...\\n⚙️ Cara Kerja Link & App Ini: ...\\n💡 Masalah Yang Diselesaikan: ...\\n🌐 Link & Domain Dikunci: ${fullUrl}"
}`;

      const res = await ai.models.generateContent({
        model: AI_MODELS.FAST_TEXT,
        contents: prompt,
        config: { responseMimeType: 'application/json', maxOutputTokens: 700 },
      });
      const parsed = extractJsonFromText<Partial<typeof aiAutofill>>(res.text);
      const styleAlias: Record<string, 'cinematic' | 'stylized3d' | 'photorealistic' | 'comic'> = {
        cinematic: 'cinematic',
        stylized3d: 'stylized3d',
        '3d': 'stylized3d',
        photorealistic: 'photorealistic',
        photo: 'photorealistic',
        comic: 'comic',
      };
      if (parsed.appName) aiAutofill.appName = String(parsed.appName).slice(0, 60);
      if (parsed.brandTagline) aiAutofill.brandTagline = String(parsed.brandTagline).slice(0, 140);
      if (parsed.selectedStyle) {
        const mapped = styleAlias[String(parsed.selectedStyle).toLowerCase().trim()];
        if (mapped) aiAutofill.selectedStyle = mapped;
      }
      if (parsed.howToTryPanel3Bm) {
        aiAutofill.howToTryPanel3Bm = String(parsed.howToTryPanel3Bm).slice(0, 500);
      }
      if (parsed.appBriefNoteBm && String(parsed.appBriefNoteBm).trim().length > 40) {
        aiAutofill.appBriefNoteBm = String(parsed.appBriefNoteBm).slice(0, 1200);
      }
    } catch {
      // guna fallback bersih
    }

    return NextResponse.json({
      targetUrl: fullUrl,
      targetDomain: hostname,
      logo,
      appScreenshot,
      appScreenshots,
      ...aiAutofill,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal auto-cari logo & maklumat aplikasi.' },
      { status: 500 }
    );
  }
}
