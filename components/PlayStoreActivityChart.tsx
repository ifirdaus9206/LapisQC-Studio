'use client';

import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, TrendingUp } from 'lucide-react';
import { PlayTestDayRecord, UiLang } from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';

interface PlayStoreActivityChartProps {
  days: PlayTestDayRecord[];
  selectedDay: number;
  targetTesters: number;
  startDate?: string;
  lang: UiLang;
  onSelectDay: (dayNumber: number) => void;
}

export function PlayStoreActivityChart({
  days,
  selectedDay,
  targetTesters,
  startDate,
  lang,
  onSelectDay,
}: PlayStoreActivityChartProps) {
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  const stats = useMemo(() => {
    const counts = days.map((d) => d.activeTesterCount);
    const activeLogged = days.filter((d) => d.activeTesterCount > 0 || d.completed);
    const avg =
      activeLogged.length > 0
        ? (
            activeLogged.reduce((sum, d) => sum + d.activeTesterCount, 0) / activeLogged.length
          ).toFixed(1)
        : '0.0';
    const peak = counts.length ? Math.max(...counts) : 0;
    const minLogged = activeLogged.length
      ? Math.min(...activeLogged.map((d) => d.activeTesterCount))
      : 0;
    const aboveMinDays = days.filter((d) => d.activeTesterCount >= 12).length;
    const maxY = Math.max(16, targetTesters + 2, peak + 2);
    return { avg, peak, minLogged, aboveMinDays, maxY };
  }, [days, targetTesters]);

  function dateForDay(dayNum: number): string | null {
    if (!startDate) return null;
    const base = new Date(`${startDate}T00:00:00`);
    if (Number.isNaN(base.getTime())) return null;
    base.setDate(base.getDate() + (dayNum - 1));
    return base.toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US', {
      month: 'short',
      day: 'numeric',
    });
  }

  // SVG coordinate system
  const svgW = 760;
  const svgH = 236;
  const padL = 42;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const yFor = (val: number) => padT + plotH - (Math.min(stats.maxY, Math.max(0, val)) / stats.maxY) * plotH;
  const stepX = plotW / 14;
  const xCenter = (idx: number) => padL + stepX * idx + stepX / 2;

  const points = days.map((d, idx) => ({
    day: d,
    x: xCenter(idx),
    y: yFor(d.activeTesterCount),
  }));

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const minLineY = yFor(12);
  const targetLineY = yFor(targetTesters);
  const yTicks = [0, Math.round(stats.maxY * 0.25), Math.round(stats.maxY * 0.5), 12, stats.maxY]
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .sort((a, b) => a - b);

  const inspectedNum = hoveredDay ?? selectedDay;
  const inspectedRec = days[inspectedNum - 1] ?? days[0];
  const inspectedDate = dateForDay(inspectedNum);
  const deltaFrom12 = inspectedRec ? inspectedRec.activeTesterCount - 12 : -12;

  return (
    <section className="bento-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <TrendingUp className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
            {pick(UI_COPY.playstore.trendChartTitle, lang)}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {pick(UI_COPY.playstore.trendChartSubtitle, lang)}
          </p>
        </div>

        {/* Compact Trend KPIs */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div>
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'bm' ? 'Purata Harian' : 'Daily Avg'}
            </span>
            <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {stats.avg}
            </p>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'bm' ? 'Tertinggi' : 'Peak'}
            </span>
            <p className="font-mono text-sm font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
              {stats.peak}
            </p>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'bm' ? 'Terendah' : 'Lowest'}
            </span>
            <p
              className={`font-mono text-sm font-semibold tabular-nums ${
                stats.minLogged >= 12
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {stats.minLogged}
            </p>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'bm' ? 'Hari ≥12' : 'Days ≥12'}
            </span>
            <p className="font-mono text-sm font-semibold text-[#2563EB] tabular-nums dark:text-blue-400">
              {stats.aboveMinDays}/14
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Inspector Bar for Hovered / Selected Day */}
      {inspectedRec && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Activity className="h-3.5 w-3.5 text-[#2563EB]" />
            <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {lang === 'bm' ? `Hari ${inspectedRec.dayNumber}` : `Day ${inspectedRec.dayNumber}`}
              {inspectedDate ? ` (${inspectedDate})` : ''}
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span className="font-mono font-semibold text-slate-800 tabular-nums dark:text-slate-200">
              {inspectedRec.activeTesterCount}{' '}
              {lang === 'bm' ? 'penguji aktif' : 'active testers'}
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span
              className={`font-mono font-medium tabular-nums ${
                deltaFrom12 >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {deltaFrom12 >= 0 ? `+${deltaFrom12}` : deltaFrom12}{' '}
              {lang === 'bm' ? 'drp min 12' : 'vs 12 min'}
            </span>
            {inspectedRec.bugReported && (
              <>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                  <AlertTriangle className="h-3 w-3" />
                  {lang === 'bm' ? 'Pepijat Dilaporkan' : 'Bug Reported'}
                </span>
              </>
            )}
            {inspectedRec.completed && inspectedRec.activeTesterCount >= 12 && (
              <>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  {lang === 'bm' ? 'Hari Sah' : 'Qualified Day'}
                </span>
              </>
            )}
          </div>

          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'bm' ? 'Klik mana-mana bar hari untuk menyunting' : 'Click any day bar to edit'}
          </span>
        </div>
      )}

      {/* Responsive SVG Visual Trend Chart */}
      <div className="mt-4 overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-56 w-full min-w-[540px] select-none"
          role="img"
          aria-label={pick(UI_COPY.playstore.trendChartTitle, lang)}
        >
          <defs>
            <linearGradient id="lapisqcTrendArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y Labels */}
          {yTicks.map((tick) => {
            const ty = yFor(tick);
            const isMin = tick === 12;
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={ty}
                  x2={svgW - padR}
                  y2={ty}
                  stroke={isMin ? '#10B981' : 'currentColor'}
                  strokeOpacity={isMin ? 0.65 : 0.12}
                  strokeDasharray={isMin ? '5 4' : undefined}
                  strokeWidth={isMin ? 1.4 : 1}
                  className={isMin ? '' : 'text-slate-400 dark:text-slate-600'}
                />
                <text
                  x={padL - 8}
                  y={ty + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fontFamily="monospace"
                  className={
                    isMin
                      ? 'fill-emerald-600 font-semibold dark:fill-emerald-400'
                      : 'fill-slate-400 dark:fill-slate-500'
                  }
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Optional Target Buffer Line (when > 12) */}
          {targetTesters > 12 && (
            <g>
              <line
                x1={padL}
                y1={targetLineY}
                x2={svgW - padR}
                y2={targetLineY}
                stroke="#2563EB"
                strokeOpacity="0.45"
                strokeDasharray="3 4"
                strokeWidth="1.1"
              />
              <text
                x={svgW - padR - 4}
                y={targetLineY - 4}
                textAnchor="end"
                fontSize="9.5"
                fontFamily="monospace"
                className="fill-[#2563EB] dark:fill-blue-400"
              >
                {lang === 'bm' ? `Sasaran (${targetTesters})` : `Target (${targetTesters})`}
              </text>
            </g>
          )}

          {/* 12-Tester Minimum Label */}
          <text
            x={svgW - padR - 4}
            y={minLineY - 4}
            textAnchor="end"
            fontSize="9.5"
            fontFamily="monospace"
            className="fill-emerald-600 font-semibold dark:fill-emerald-400"
          >
            {lang === 'bm' ? 'Min Google Play (12)' : 'Google Play Min (12)'}
          </text>

          {/* Trend Area Fill */}
          {areaPath && <path d={areaPath} fill="url(#lapisqcTrendArea)" />}

          {/* Per-Day Activity Bars */}
          {points.map(({ day, x }) => {
            const barW = Math.max(14, stepX * 0.44);
            const barTop = yFor(day.activeTesterCount);
            const barH = Math.max(2, padT + plotH - barTop);
            const isSelected = selectedDay === day.dayNumber;
            const isHovered = hoveredDay === day.dayNumber;
            const qualified = day.completed && day.activeTesterCount >= 12;
            const warn = day.bugReported || (day.completed && day.activeTesterCount < 12);

            const fillClass = warn
              ? 'fill-red-500/80'
              : qualified
                ? 'fill-emerald-500/80'
                : day.activeTesterCount >= 12
                  ? 'fill-blue-500/75'
                  : 'fill-slate-300 dark:fill-slate-700';

            return (
              <g
                key={day.dayNumber}
                onMouseEnter={() => setHoveredDay(day.dayNumber)}
                onMouseLeave={() => setHoveredDay(null)}
                onClick={() => onSelectDay(day.dayNumber)}
                className="cursor-pointer"
              >
                {/* Invisible wider hit column */}
                <rect
                  x={x - stepX / 2}
                  y={padT}
                  width={stepX}
                  height={plotH + padB}
                  fill="transparent"
                />

                {/* Active column highlight */}
                {(isSelected || isHovered) && (
                  <rect
                    x={x - stepX / 2 + 2}
                    y={padT}
                    width={stepX - 4}
                    height={plotH}
                    rx="4"
                    className="fill-blue-500/8 dark:fill-blue-400/10"
                  />
                )}

                <rect
                  x={x - barW / 2}
                  y={barTop}
                  width={barW}
                  height={barH}
                  rx="3"
                  className={`${fillClass} transition-all duration-200`}
                />

                {/* Day X Label */}
                <text
                  x={x}
                  y={svgH - 12}
                  textAnchor="middle"
                  fontSize="10"
                  fontFamily="monospace"
                  className={
                    isSelected
                      ? 'fill-[#2563EB] font-bold dark:fill-blue-400'
                      : 'fill-slate-500 dark:fill-slate-400'
                  }
                >
                  D{day.dayNumber}
                </text>
              </g>
            );
          })}

          {/* Smooth Trend Polyline & Data Nodes */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#4F46E5"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {points.map(({ day, x, y }) => {
            const isActive = selectedDay === day.dayNumber || hoveredDay === day.dayNumber;
            const nodeColor =
              day.bugReported || (day.completed && day.activeTesterCount < 12)
                ? '#EF4444'
                : day.completed && day.activeTesterCount >= 12
                  ? '#10B981'
                  : '#2563EB';
            return (
              <g
                key={`node-${day.dayNumber}`}
                onMouseEnter={() => setHoveredDay(day.dayNumber)}
                onMouseLeave={() => setHoveredDay(null)}
                onClick={() => onSelectDay(day.dayNumber)}
                className="cursor-pointer"
              >
                <circle
                  cx={x}
                  cy={y}
                  r={isActive ? 5 : 3.2}
                  fill={nodeColor}
                  stroke="#FFFFFF"
                  strokeWidth={isActive ? 2 : 1.3}
                />
                {isActive && (
                  <text
                    x={x}
                    y={Math.max(padT + 10, y - 9)}
                    textAnchor="middle"
                    fontSize="10"
                    fontFamily="monospace"
                    className="fill-slate-900 font-bold dark:fill-slate-100"
                  >
                    {day.activeTesterCount}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/80" />
          {lang === 'bm' ? 'Sah (≥12 & Selesai)' : 'Qualified (≥12 & Verified)'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-blue-500/75" />
          {lang === 'bm' ? '≥12 Penguji (Belum Tandakan)' : '≥12 Testers (Pending Verify)'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-red-500/80" />
          {lang === 'bm' ? 'Bawah 12 / Pepijat' : 'Below 12 / Bug Reported'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 border-t-2 border-dashed border-emerald-500" />
          {lang === 'bm' ? 'Garis Minimum 12 Penguji' : '12-Tester Policy Threshold'}
        </span>
      </div>
    </section>
  );
}
