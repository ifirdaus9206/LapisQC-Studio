import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ai, extractJsonFromText } from '@/lib/gemini';

export const maxDuration = 60;

const repoPattern = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;
const filePathPattern = /^[a-zA-Z0-9_./-]{1,200}$/;

function normalizeRequestedPath(rawPath: string): string {
  const firstToken = rawPath
    .split(/[,\s(]+/)
    .map((t) => t.trim())
    .find((t) => t.length > 0 && !t.startsWith('http'));
  return (firstToken || rawPath)
    .replace(/^\.?\//, '')
    .replace(/[^a-zA-Z0-9_./-]/g, '')
    .slice(0, 200);
}

const previewSchema = z.object({
  mode: z.literal('preview'),
  repo: z.string().regex(repoPattern, 'Format repo mesti seperti ifirdaus9206/morning-glow-ai'),
  branch: z.string().min(1).max(60).default('main'),
  filePath: z
    .string()
    .min(1)
    .max(240)
    .transform(normalizeRequestedPath)
    .refine((p) => p.length > 0 && !p.includes('..') && !p.startsWith('/'), 'Laluan fail tidak dibenarkan'),
  issueTitle: z.string().min(2).max(300),
  fixInstructions: z.string().min(2).max(4000),
});

const commitSchema = z.object({
  mode: z.literal('commit'),
  repo: z.string().regex(repoPattern),
  branch: z.string().min(1).max(60).default('main'),
  filePath: z
    .string()
    .regex(filePathPattern)
    .refine((p) => !p.includes('..') && !p.startsWith('/')),
  findExact: z.string().min(1).max(12_000),
  replaceWith: z.string().max(12_000),
  commitMessage: z.string().min(3).max(200),
});

async function fetchGithubFile(repo: string, filePath: string, branch: string, token: string) {
  const url = `https://api.github.com/repos/${repo}/contents/${encodeURI(filePath)}?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'LapisQC-AutoFixAgent/1.0',
    },
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as {
    content?: string;
    sha?: string;
    message?: string;
  };
  if (!res.ok || !data.content || !data.sha) {
    throw new Error(
      `Fail "${filePath}" tidak dijumpai dalam repositori ${repo} (${branch}).`
    );
  }
  const decoded = Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf-8');
  return { content: decoded, sha: data.sha };
}

async function listRepoCodeFiles(repo: string, branch: string, token: string): Promise<string[]> {
  const url = `https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'LapisQC-AutoFixAgent/1.0',
    },
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const data = (await res.json().catch(() => ({}))) as {
    tree?: Array<{ path?: string; type?: string }>;
  };
  const validExt = /\.(ts|tsx|js|jsx|mjs|cjs|json|css|html|rules)$/i;
  return (data.tree || [])
    .filter(
      (item) =>
        item.type === 'blob' &&
        typeof item.path === 'string' &&
        validExt.test(item.path) &&
        !item.path.includes('node_modules/') &&
        !item.path.includes('.next/') &&
        !item.path.endsWith('package-lock.json')
    )
    .map((item) => item.path as string)
    .slice(0, 180);
}

async function resolveGithubFileWithAutoFallback(
  repo: string,
  requestedPath: string,
  branch: string,
  issueTitle: string,
  fixInstructions: string,
  token: string
): Promise<{ resolvedPath: string; content: string; sha: string }> {
  // 1. Try exact requested path first
  try {
    const exact = await fetchGithubFile(repo, requestedPath, branch, token);
    return { resolvedPath: requestedPath, ...exact };
  } catch {
    // Continue to smart auto-resolution from real GitHub tree
  }

  const allFiles = await listRepoCodeFiles(repo, branch, token);
  if (allFiles.length === 0) {
    throw new Error(
      `Repositori "${repo}" (${branch}) tidak dapat dicapai atau tiada fail kod ditemui.`
    );
  }

  // 2. Try direct heuristic match (src/ prefix, without src/, or same filename)
  const baseName = requestedPath.split('/').pop()?.toLowerCase() || '';
  const candidates = [
    `src/${requestedPath}`,
    requestedPath.replace(/^src\//, ''),
    ...allFiles.filter((f) => f.toLowerCase().endsWith(`/${baseName}`) || f.toLowerCase() === baseName),
  ];
  for (const cand of candidates) {
    if (allFiles.includes(cand)) {
      const hit = await fetchGithubFile(repo, cand, branch, token);
      return { resolvedPath: cand, ...hit };
    }
  }

  // 3. Let Gemini pick the single best REAL existing file from the repo tree
  const pickRes = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: `Pilih SATU laluan fail SEBENAR yang paling tepat daripada senarai fail repositori di bawah untuk membaiki isu QC ini.
FAIL CADANGAN ASAL (tidak wujud): ${requestedPath}
ISU QC: ${issueTitle}
ARAHAN: ${fixInstructions.slice(0, 800)}

SENARAI FAIL SEBENAR DALAM REPOSITORI:
${allFiles.join('\n')}

Pulangkan HANYA JSON: {"bestFilePath": "laluan/tepat/dari/senarai"}`,
    config: { responseMimeType: 'application/json', maxOutputTokens: 200 },
  });
  const picked = extractJsonFromText<{ bestFilePath?: string }>(pickRes.text);
  const chosen =
    picked.bestFilePath && allFiles.includes(picked.bestFilePath)
      ? picked.bestFilePath
      : allFiles.find((f) => f.includes('next.config')) ||
        allFiles.find((f) => f.endsWith('page.tsx')) ||
        allFiles[0];

  const found = await fetchGithubFile(repo, chosen, branch, token);
  return { resolvedPath: chosen, ...found };
}

export async function POST(req: NextRequest) {
  try {
    const token = (process.env.GITHUB_TOKEN || '').trim();
    if (!token) {
      return NextResponse.json(
        { error: 'GITHUB_TOKEN belum dipasang pada tetapan pelayan Vercel.' },
        { status: 500 }
      );
    }

    const raw = await req.json();

    if (raw?.mode === 'preview') {
      const body = previewSchema.parse(raw);
      const { resolvedPath, content, sha } = await resolveGithubFileWithAutoFallback(
        body.repo,
        body.filePath,
        body.branch,
        body.issueTitle,
        body.fixInstructions,
        token
      );

      const prompt = `Anda ialah jurutera perisian kanan Next.js/React/TypeScript.
Tugas anda: Hasilkan SATU pembetulan kod pembedahan (surgical edit) untuk menyelesaikan isu QC berikut TANPA membuang atau merosakkan sebarang persediaan asal Firebase, Supabase, CSS, atau ciri sedia ada.

FAIL SASARAN SEBENAR: ${resolvedPath}
ISU QC: ${body.issueTitle}
ARAHAN PEMBETULAN: ${body.fixInstructions}

KANDUNGAN FAIL SEBENAR (maks 18,000 aksara pertama):
\`\`\`
${content.slice(0, 18000)}
\`\`\`

SYARAT KETAT:
1. "findExact" MESTI sepadan 100% aksara demi aksara (termasuk ruang kosong) dengan bahagian kecil dalam fail sebenar di atas.
2. "replaceWith" ialah kod gantian lengkap bagi "findExact".
3. Pulangkan HANYA JSON sah tanpa markdown:
{
  "summaryBm": "Ringkasan 1-2 ayat Bahasa Malaysia apa yang diubah supaya pengguna mudah semak.",
  "commitMessage": "fix(qc): tajuk komit ringkas dalam Bahasa Inggeris",
  "findExact": "keratan kod asal tepat dari fail",
  "replaceWith": "keratan kod baharu yang telah dibaiki"
}`;

      const aiRes = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: prompt,
        config: { responseMimeType: 'application/json', maxOutputTokens: 2500 },
      });

      const parsed = extractJsonFromText<{
        summaryBm?: string;
        commitMessage?: string;
        findExact?: string;
        replaceWith?: string;
      }>(aiRes.text);

      if (!parsed.findExact || parsed.replaceWith === undefined) {
        return NextResponse.json(
          { error: 'AI tidak dapat mengenal pasti keratan kod yang tepat. Cuba nyatakan nama fail lain yang lebih khusus.' },
          { status: 422 }
        );
      }

      if (!content.includes(parsed.findExact)) {
        return NextResponse.json(
          {
            error:
              'Keratan kod asal tidak sepadan tepat dengan fail di GitHub. Cuba tekan Semak semula atau pilih fail yang lebih tepat.',
          },
          { status: 422 }
        );
      }

      return NextResponse.json({
        ok: true,
        filePath: resolvedPath,
        fileSha: sha,
        summaryBm: parsed.summaryBm || 'Pembetulan kod sedia untuk disemak dan dihantar ke GitHub.',
        commitMessage: parsed.commitMessage || `fix(qc): ${body.issueTitle.slice(0, 60)}`,
        findExact: parsed.findExact,
        replaceWith: parsed.replaceWith,
      });
    }

    if (raw?.mode === 'commit') {
      const body = commitSchema.parse(raw);
      const { content, sha } = await fetchGithubFile(body.repo, body.filePath, body.branch, token);

      if (!content.includes(body.findExact)) {
        return NextResponse.json(
          { error: 'Fail di GitHub telah berubah atau keratan kod tidak lagi sepadan. Sila jalankan Peringkat 1 (Semak) semula.' },
          { status: 409 }
        );
      }

      const updatedContent = content.replace(body.findExact, body.replaceWith);
      const putUrl = `https://api.github.com/repos/${body.repo}/contents/${encodeURI(body.filePath)}`;
      const putRes = await fetch(putUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'LapisQC-AutoFixAgent/1.0',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: body.commitMessage,
          content: Buffer.from(updatedContent, 'utf-8').toString('base64'),
          sha,
          branch: body.branch,
        }),
      });

      const putData = (await putRes.json().catch(() => ({}))) as {
        commit?: { sha?: string; html_url?: string };
        message?: string;
      };

      if (!putRes.ok || !putData.commit?.sha) {
        return NextResponse.json(
          { error: putData.message || 'Gagal menghantar komit ke GitHub.' },
          { status: putRes.status || 500 }
        );
      }

      return NextResponse.json({
        ok: true,
        commitSha: putData.commit.sha.slice(0, 7),
        commitUrl: putData.commit.html_url || `https://github.com/${body.repo}/commits/${body.branch}`,
      });
    }

    return NextResponse.json({ error: 'Mod permintaan tidak sah.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Ralat semasa memproses Auto-Baiki GitHub.' },
      { status: 500 }
    );
  }
}
