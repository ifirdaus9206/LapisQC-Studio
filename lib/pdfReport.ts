'use client';

import {
  computeQcSummary,
  computeSeverityMetrics,
  formatIssueTimestamp,
  LanguageMode,
  ProjectRecord,
  QC_LAYERS,
  QcItemRecord,
  QcSeverityId,
  QcStatusId,
  SEVERITY_WEIGHTS,
} from './types';

export interface ExportQcPdfOptions {
  project: ProjectRecord;
  qcItems: QcItemRecord[];
  auditSummary?: { bm: string; en: string } | null;
  pdfLang: LanguageMode;
}

const SEVERITY_LABELS: Record<QcSeverityId, { bm: string; en: string }> = {
  critical: { bm: 'Ralat Kritikal', en: 'Critical Error' },
  visual_issue: { bm: 'Visual Tak Cantik', en: 'Visual Issue' },
  medium: { bm: 'Sederhana', en: 'Medium' },
  suggestion: { bm: 'Cadangan', en: 'Suggestion' },
};

const STATUS_LABELS: Record<QcStatusId, { bm: string; en: string }> = {
  open: { bm: 'Belum Baiki', en: 'Open' },
  in_progress: { bm: 'Sedang Baiki', en: 'In Progress' },
  fixed: { bm: 'Selesai', en: 'Fixed' },
};

type PdfFontKey = 'F1' | 'F2' | 'F3'; // F1=Helvetica, F2=Helvetica-Bold, F3=Courier
type Rgb = [number, number, number];

function dual(bm: string, en: string, mode: LanguageMode, sep = ' / '): string {
  const b = (bm || '').trim();
  const e = (en || '').trim();
  if (mode === 'bm') return b || e;
  if (mode === 'en') return e || b;
  if (!b) return e;
  if (!e || b.toLowerCase() === e.toLowerCase()) return b;
  return `${b}${sep}${e}`;
}

function severityColor(sev: QcSeverityId): Rgb {
  if (sev === 'critical') return [185, 28, 28];
  if (sev === 'visual_issue') return [180, 83, 9];
  if (sev === 'medium') return [37, 99, 235];
  return [71, 85, 105];
}

function safeFileSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'lapisqc-project'
  );
}

/**
 * Normalize Unicode punctuation to clean PDF WinAnsi / ASCII characters
 * so Helvetica/Courier render crisply in every PDF reader.
 */
function sanitizePdfText(raw: string): string {
  return (raw || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00B7/g, '|')
    .replace(/\u2192/g, '->')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2026/g, '...')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
}

function pdfEscape(str: string): string {
  return sanitizePdfText(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function rgbFill(c: Rgb): string {
  return `${(c[0] / 255).toFixed(3)} ${(c[1] / 255).toFixed(3)} ${(c[2] / 255).toFixed(3)} rg`;
}

function rgbStroke(c: Rgb): string {
  return `${(c[0] / 255).toFixed(3)} ${(c[1] / 255).toFixed(3)} ${(c[2] / 255).toFixed(3)} RG`;
}

/**
 * Estimate average character width in points for standard Type1 fonts
 * and wrap multi-paragraph text safely inside a target box width.
 */
function wrapText(text: string, maxWidthPt: number, fontSize: number, font: PdfFontKey): string[] {
  const clean = sanitizePdfText(text);
  const charFactor = font === 'F3' ? 0.61 : font === 'F2' ? 0.56 : 0.52;
  const maxChars = Math.max(8, Math.floor(maxWidthPt / (fontSize * charFactor)));
  const result: string[] = [];

  for (const rawLine of clean.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      result.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        if (word.length <= maxChars) {
          current = word;
        } else {
          // Hard-break long URLs/tokens cleanly
          for (let i = 0; i < word.length; i += maxChars) {
            const chunk = word.slice(i, i + maxChars);
            if (i + maxChars < word.length) result.push(chunk);
            else current = chunk;
          }
        }
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ` ${word}`;
      } else {
        result.push(current);
        if (word.length <= maxChars) {
          current = word;
        } else {
          current = '';
          for (let i = 0; i < word.length; i += maxChars) {
            const chunk = word.slice(i, i + maxChars);
            if (i + maxChars < word.length) result.push(chunk);
            else current = chunk;
          }
        }
      }
    }
    if (current) result.push(current);
  }
  return result.length ? result : [''];
}

/**
 * Lightweight, zero-dependency PDF 1.4 Landscape A4 document builder.
 * Uses top-down Y coordinates (0 at top of page, pageHeight at bottom).
 */
class SimplePdfWriter {
  readonly width = 841.89; // A4 Landscape width in pt
  readonly height = 595.28; // A4 Landscape height in pt
  private pages: string[][] = [[]];

  private get ops(): string[] {
    return this.pages[this.pages.length - 1];
  }

  private pdfY(topY: number): number {
    return this.height - topY;
  }

  addPage(): void {
    this.pages.push([]);
  }

  get pageCount(): number {
    return this.pages.length;
  }

  fillRect(x: number, y: number, w: number, h: number, color: Rgb): void {
    const py = this.pdfY(y + h);
    this.ops.push(
      `q ${rgbFill(color)} ${x.toFixed(2)} ${py.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`
    );
  }

  strokeRect(x: number, y: number, w: number, h: number, color: Rgb, lineWidth = 0.6): void {
    const py = this.pdfY(y + h);
    this.ops.push(
      `q ${lineWidth.toFixed(2)} w ${rgbStroke(color)} ${x.toFixed(2)} ${py.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S Q`
    );
  }

  drawLine(x1: number, y1: number, x2: number, y2: number, color: Rgb, lineWidth = 0.6): void {
    this.ops.push(
      `q ${lineWidth.toFixed(2)} w ${rgbStroke(color)} ${x1.toFixed(2)} ${this.pdfY(y1).toFixed(2)} m ${x2.toFixed(2)} ${this.pdfY(y2).toFixed(2)} l S Q`
    );
  }

  drawText(
    text: string,
    x: number,
    baselineTopY: number,
    font: PdfFontKey,
    fontSize: number,
    color: Rgb,
    pageIndex?: number
  ): void {
    const target = pageIndex !== undefined ? this.pages[pageIndex] : this.ops;
    const escaped = pdfEscape(text);
    target.push(
      `BT /${font} ${fontSize.toFixed(1)} Tf ${rgbFill(color)} 1 0 0 1 ${x.toFixed(2)} ${this.pdfY(baselineTopY).toFixed(2)} Tm (${escaped}) Tj ET`
    );
  }

  drawLines(
    lines: string[],
    x: number,
    startTopY: number,
    font: PdfFontKey,
    fontSize: number,
    lineHeight: number,
    color: Rgb
  ): number {
    let y = startTopY;
    for (const line of lines) {
      if (line) {
        this.drawText(line, x, y, font, fontSize, color);
      }
      y += lineHeight;
    }
    return y;
  }

  toBytes(): Uint8Array {
    // Object numbering:
    // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, 5: F3 Courier
    // Then for each page i: pageObjId = 6 + i*2, contentObjId = 7 + i*2
    const objects: string[] = [];
    const pageIds: number[] = [];

    for (let i = 0; i < this.pages.length; i++) {
      pageIds.push(6 + i * 2);
    }

    objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    objects.push(
      `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>\nendobj\n`
    );
    objects.push(
      '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n'
    );
    objects.push(
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n'
    );
    objects.push(
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>\nendobj\n'
    );

    for (let i = 0; i < this.pages.length; i++) {
      const pageObjId = 6 + i * 2;
      const contentObjId = 7 + i * 2;
      const stream = this.pages[i].join('\n');
      const streamBytesLen = new TextEncoder().encode(stream).length;

      objects.push(
        `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.width.toFixed(2)} ${this.height.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
      );
      objects.push(
        `${contentObjId} 0 obj\n<< /Length ${streamBytesLen} >>\nstream\n${stream}\nendstream\nendobj\n`
      );
    }

    const encoder = new TextEncoder();
    const chunks: Uint8Array[] = [];
    const header = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const headerBytes = new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,
    ]);
    chunks.push(headerBytes);

    let offset = headerBytes.length;
    const offsets: number[] = [0]; // object 0
    void header;

    for (const objStr of objects) {
      offsets.push(offset);
      const b = encoder.encode(objStr);
      chunks.push(b);
      offset += b.length;
    }

    const xrefStart = offset;
    let xref = `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i++) {
      xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    xref += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
    chunks.push(encoder.encode(xref));

    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return out;
  }
}

export function exportQcAuditPdf({
  project,
  qcItems,
  auditSummary,
  pdfLang,
}: ExportQcPdfOptions): void {
  const pdf = new SimplePdfWriter();
  const margin = 34;
  const contentW = pdf.width - margin * 2;
  const bottomLimit = pdf.height - 38;

  const summary = computeQcSummary(qcItems);
  const metrics = computeSeverityMetrics(qcItems);
  const generatedAt = formatIssueTimestamp(new Date(), 'iso');
  const appLabel = project.appName || project.targetUrl || 'Untitled Project';

  const statusOrder: Record<QcStatusId, number> = { open: 0, in_progress: 1, fixed: 2 };
  const sortedItems = [...qcItems].sort((a, b) => {
    const diff = (SEVERITY_WEIGHTS[b.severity] ?? 0) - (SEVERITY_WEIGHTS[a.severity] ?? 0);
    if (diff !== 0) return diff;
    return statusOrder[a.status] - statusOrder[b.status];
  });

  const INK: Rgb = [15, 23, 42];
  const SLATE: Rgb = [71, 85, 105];
  const MUTED: Rgb = [100, 116, 139];
  const WHITE: Rgb = [255, 255, 255];
  const BLUE: Rgb = [37, 99, 235];
  const BORDER: Rgb = [203, 213, 225];
  const ROW_ALT: Rgb = [248, 250, 252];
  const EMERALD: Rgb = [5, 150, 105];
  const AMBER: Rgb = [180, 83, 9];
  const RED: Rgb = [185, 28, 28];

  // 1. Header Banner
  pdf.fillRect(0, 0, pdf.width, 78, INK);
  pdf.drawText(
    dual(
      'LapisQC Studio - Laporan Audit QC Berlapis',
      'LapisQC Studio - Layered QC Audit Report',
      pdfLang
    ),
    margin,
    29,
    'F2',
    14.5,
    WHITE
  );

  const langBadge =
    pdfLang === 'both'
      ? 'Dwibahasa (BM + EN)'
      : pdfLang === 'bm'
        ? 'Bahasa Melayu (BM)'
        : 'English (EN)';

  pdf.drawText(
    `${dual('Aplikasi', 'App', pdfLang)}: ${appLabel}   |   ${dual('URL Diuji', 'Audited URL', pdfLang)}: ${project.targetUrl || '-'}`,
    margin,
    47,
    'F1',
    9,
    [203, 213, 225]
  );
  pdf.drawText(
    `${dual('Domain Utama', 'Main Domain', pdfLang)}: ${project.targetDomain || '-'}   |   ${dual('Bahasa', 'Language', pdfLang)}: ${langBadge}   |   ${dual('Dijana', 'Generated', pdfLang)}: ${generatedAt}`,
    margin,
    62,
    'F1',
    9,
    [203, 213, 225]
  );

  let y = 92;

  // 2. KPI Summary Strip (6 Cards)
  const gateStatusText =
    project.gateQcApproved && summary.criticalOpen + summary.visualOpen === 0
      ? dual('LULUS (Dibuka)', 'PASSED (Open)', pdfLang)
      : dual(
          `DIKUNCI (${summary.criticalOpen + summary.visualOpen})`,
          `LOCKED (${summary.criticalOpen + summary.visualOpen})`,
          pdfLang
        );

  const kpiCards: Array<{ label: string; value: string; color: Rgb }> = [
    {
      label: dual('Skor Kesihatan QC', 'QC Health Score', pdfLang),
      value: `${metrics.healthScore} / 100`,
      color: metrics.healthScore >= 85 ? EMERALD : metrics.healthScore >= 55 ? AMBER : RED,
    },
    {
      label: dual('Mata Risiko Terbuka', 'Open Risk Points', pdfLang),
      value: `${metrics.openRiskPoints} / ${metrics.totalRiskPoints}`,
      color: metrics.openRiskPoints > 0 ? RED : EMERALD,
    },
    {
      label: dual('Kritikal (10/10)', 'Critical (10/10)', pdfLang),
      value: `${summary.criticalOpen} ${dual('terbuka', 'open', pdfLang)}`,
      color: summary.criticalOpen > 0 ? RED : EMERALD,
    },
    {
      label: dual('Visual (7/10)', 'Visual (7/10)', pdfLang),
      value: `${summary.visualOpen} ${dual('terbuka', 'open', pdfLang)}`,
      color: summary.visualOpen > 0 ? AMBER : EMERALD,
    },
    {
      label: dual('Selesai / Jumlah', 'Fixed / Total', pdfLang),
      value: `${summary.fixedCount} / ${summary.totalCount}`,
      color: EMERALD,
    },
    {
      label: dual('Status Pintu 1', 'Gate 1 Status', pdfLang),
      value: gateStatusText,
      color: project.gateQcApproved && summary.criticalOpen + summary.visualOpen === 0 ? EMERALD : AMBER,
    },
  ];

  const cardGap = 8;
  const cardW = (contentW - cardGap * (kpiCards.length - 1)) / kpiCards.length;
  const cardH = 44;

  kpiCards.forEach((card, idx) => {
    const cx = margin + idx * (cardW + cardGap);
    pdf.fillRect(cx, y, cardW, cardH, ROW_ALT);
    pdf.strokeRect(cx, y, cardW, cardH, BORDER, 0.7);
    pdf.drawText(card.label.slice(0, 26), cx + 8, y + 15, 'F1', 7.5, MUTED);
    pdf.drawText(card.value.slice(0, 22), cx + 8, y + 33, 'F2', 11, card.color);
  });

  y += cardH + 16;

  // 3. Executive Summary (if available)
  if (auditSummary && (auditSummary.bm?.trim() || auditSummary.en?.trim())) {
    const summaryStr = dual(auditSummary.bm, auditSummary.en, pdfLang, '\n');
    const summaryLines = wrapText(summaryStr, contentW - 16, 8.5, 'F1');
    const boxH = 22 + summaryLines.length * 11;
    pdf.fillRect(margin, y, contentW, boxH, ROW_ALT);
    pdf.strokeRect(margin, y, contentW, boxH, BORDER, 0.6);
    pdf.drawText(
      dual('Ringkasan Audit Eksekutif', 'Executive Audit Summary', pdfLang),
      margin + 8,
      y + 13,
      'F2',
      9,
      INK
    );
    pdf.drawLines(summaryLines, margin + 8, y + 26, 'F1', 8.5, 11, SLATE);
    y += boxH + 14;
  }

  // 4. 6-Agent Layer Health Breakdown Table
  pdf.drawText(
    dual('Pecahan Skor Kesihatan 6 Lapisan Ejen', '6-Agent Layer Health Breakdown', pdfLang),
    margin,
    y + 10,
    'F2',
    10,
    INK
  );
  y += 16;

  const layerCols = [
    { w: 374, title: dual('Lapisan Ejen', 'Agent Layer', pdfLang) },
    { w: 72, title: dual('Jumlah', 'Total', pdfLang) },
    { w: 72, title: dual('Selesai', 'Fixed', pdfLang) },
    { w: 72, title: dual('Terbuka', 'Open', pdfLang) },
    { w: 94, title: dual('Risiko Terbuka', 'Open Risk', pdfLang) },
    { w: 90, title: dual('Skor Kesihatan', 'Health Score', pdfLang) },
  ];

  // Header row
  pdf.fillRect(margin, y, contentW, 19, [30, 41, 59]);
  let lx = margin;
  for (const col of layerCols) {
    pdf.drawText(col.title, lx + 6, y + 13, 'F2', 8, WHITE);
    lx += col.w;
  }
  y += 19;

  QC_LAYERS.forEach((layer, idx) => {
    const m = metrics.perLayer[layer.id];
    const rowH = 18;
    if (idx % 2 === 1) pdf.fillRect(margin, y, contentW, rowH, ROW_ALT);
    pdf.strokeRect(margin, y, contentW, rowH, BORDER, 0.45);
    const cells = [
      dual(layer.agentBm, layer.agentEn, pdfLang),
      String(m.total),
      String(m.fixed),
      String(m.openCount),
      `${m.openRiskPoints} / ${m.totalRiskPoints}`,
      `${m.healthScore}%`,
    ];
    let cx = margin;
    cells.forEach((val, cIdx) => {
      const colColor =
        cIdx === 5
          ? m.healthScore >= 85
            ? EMERALD
            : m.healthScore >= 55
              ? AMBER
              : RED
          : INK;
      pdf.drawText(val.slice(0, 62), cx + 6, y + 12, cIdx === 5 ? 'F2' : 'F1', 8, colColor);
      cx += layerCols[cIdx].w;
    });
    y += rowH;
  });

  y += 18;

  // 5. Complete QC Issue Register with Severity Scores & Issue Timestamps
  const issueCols = [
    { w: 26, title: '#' },
    { w: 86, title: dual('Skor & Severiti', 'Score & Severity', pdfLang) },
    { w: 90, title: dual('Lapisan & Status', 'Layer & Status', pdfLang) },
    { w: 206, title: dual('Tajuk & Temuan Isu', 'Issue Title & Finding', pdfLang) },
    { w: 204, title: dual('Langkah Pembetulan & Nota', 'Fix Steps & Notes', pdfLang) },
    { w: 162, title: dual('Bukti & Cap Masa Isu', 'Evidence & Timestamps', pdfLang) },
  ];

  const drawIssueTableHeader = () => {
    pdf.drawText(
      dual(
        `Daftar Lengkap Isu QC (${sortedItems.length} item) - Skor Severiti & Cap Masa`,
        `Complete QC Issue Register (${sortedItems.length} items) - Severity Scores & Timestamps`,
        pdfLang
      ),
      margin,
      y + 10,
      'F2',
      10,
      INK
    );
    y += 16;
    pdf.fillRect(margin, y, contentW, 20, BLUE);
    let ix = margin;
    for (const col of issueCols) {
      pdf.drawText(col.title, ix + 5, y + 13, 'F2', 7.8, WHITE);
      ix += col.w;
    }
    y += 20;
  };

  if (y > bottomLimit - 85) {
    pdf.addPage();
    y = margin;
  }
  drawIssueTableHeader();

  if (sortedItems.length === 0) {
    pdf.strokeRect(margin, y, contentW, 28, BORDER, 0.6);
    pdf.drawText(
      dual(
        'Tiada item QC direkodkan buat masa ini.',
        'No QC items logged for this project yet.',
        pdfLang
      ),
      margin + 8,
      y + 17,
      'F1',
      8.5,
      MUTED
    );
  } else {
    sortedItems.forEach((item, idx) => {
      const sevScore = SEVERITY_WEIGHTS[item.severity] ?? 4;
      const sevText = dual(
        SEVERITY_LABELS[item.severity].bm,
        SEVERITY_LABELS[item.severity].en,
        pdfLang,
        '\n'
      );
      const layerMeta = QC_LAYERS.find((l) => l.id === item.layer);
      const layerLabel = layerMeta
        ? dual(layerMeta.labelBm, layerMeta.labelEn, pdfLang)
        : item.layer;
      const statusLabel = dual(
        STATUS_LABELS[item.status].bm,
        STATUS_LABELS[item.status].en,
        pdfLang
      );

      const titleAndFinding = `${dual(item.titleBm, item.titleEn, pdfLang, '\n')}\n${dual(
        item.findingBm,
        item.findingEn,
        pdfLang,
        '\n'
      )}`;
      const fixAndNote =
        dual(item.fixStepsBm, item.fixStepsEn, pdfLang, '\n') +
        (item.fixNote?.trim()
          ? `\n[${dual('Nota', 'Note', pdfLang)}] ${item.fixNote.trim()}`
          : '');
      const createdStr = formatIssueTimestamp(item.createdAt, 'iso');
      const updatedStr = formatIssueTimestamp(item.updatedAt ?? item.createdAt, 'iso');
      const evidenceAndTimes = [
        item.evidence || '-',
        `${dual('Direkod', 'Logged', pdfLang)}: ${createdStr}`,
        `${dual('Kemas Kini', 'Updated', pdfLang)}: ${updatedStr}`,
      ].join('\n');

      const cellSpecs: Array<{
        lines: string[];
        font: PdfFontKey;
        size: number;
        color: Rgb;
      }> = [
        { lines: [String(idx + 1)], font: 'F3', size: 8, color: MUTED },
        {
          lines: wrapText(`${sevScore}/10\n${sevText}`, issueCols[1].w - 10, 7.6, 'F2'),
          font: 'F2',
          size: 7.6,
          color: severityColor(item.severity),
        },
        {
          lines: wrapText(`${layerLabel}\n[${statusLabel}]`, issueCols[2].w - 10, 7.6, 'F1'),
          font: 'F1',
          size: 7.6,
          color: INK,
        },
        {
          lines: wrapText(titleAndFinding, issueCols[3].w - 10, 7.6, 'F1'),
          font: 'F1',
          size: 7.6,
          color: INK,
        },
        {
          lines: wrapText(fixAndNote, issueCols[4].w - 10, 7.6, 'F1'),
          font: 'F1',
          size: 7.6,
          color: SLATE,
        },
        {
          lines: wrapText(evidenceAndTimes, issueCols[5].w - 10, 7.3, 'F3'),
          font: 'F3',
          size: 7.3,
          color: SLATE,
        },
      ];

      const maxLines = Math.max(...cellSpecs.map((c) => c.lines.length));
      const lineH = 10.2;
      const rowH = Math.max(26, maxLines * lineH + 10);

      if (y + rowH > bottomLimit) {
        pdf.addPage();
        y = margin;
        drawIssueTableHeader();
      }

      if (idx % 2 === 1) {
        pdf.fillRect(margin, y, contentW, rowH, ROW_ALT);
      }
      pdf.strokeRect(margin, y, contentW, rowH, BORDER, 0.5);

      let cx = margin;
      cellSpecs.forEach((spec, cIdx) => {
        if (cIdx > 0) {
          pdf.drawLine(cx, y, cx, y + rowH, BORDER, 0.45);
        }
        pdf.drawLines(spec.lines, cx + 5, y + 12, spec.font, spec.size, lineH, spec.color);
        cx += issueCols[cIdx].w;
      });

      y += rowH;
    });
  }

  // 6. Bilingual Page Footers on Every Page
  const totalPages = pdf.pageCount;
  for (let p = 0; p < totalPages; p++) {
    const footerText = `${dual('Laporan Audit QC LapisQC Studio', 'LapisQC Studio QC Audit Report', pdfLang)} | ${appLabel} | ${generatedAt}`;
    pdf.drawText(footerText, margin, pdf.height - 16, 'F1', 7.8, MUTED, p);
    const pageLabel = `${dual('Halaman', 'Page', pdfLang)} ${p + 1} / ${totalPages}`;
    pdf.drawText(pageLabel, pdf.width - margin - 68, pdf.height - 16, 'F1', 7.8, MUTED, p);
  }

  // Trigger clean client-side PDF download (iframe-safe, no window.open)
  const pdfBytes = pdf.toBytes();
  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const langSuffix = pdfLang === 'both' ? 'bm-en' : pdfLang;
  const filename = `qc-audit-${safeFileSlug(project.appName || 'app')}-${langSuffix}-${dateStamp}.pdf`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
