'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  Clapperboard,
  FolderArchive,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { LayoutGroup, motion } from 'motion/react';
import { ProjectRecord, UiLang, WorkspaceTabId } from '@/lib/types';
import { pick, UI_COPY } from '@/lib/i18n';

interface ProjectSidebarProps {
  projects: ProjectRecord[];
  activeProjectId: string | null;
  activeTab: WorkspaceTabId;
  collapsed: boolean;
  gateQcApproved?: boolean;
  gateImagesApproved?: boolean;
  onToggleCollapse: () => void;
  onSelectTab: (tab: WorkspaceTabId) => void;
  onSelectProject: (id: string) => void;
  onNewProject: () => void;
  onDeleteProject: (id: string) => void;
  onOpenDomainGuide: () => void;
  lang: UiLang;
}

export function ProjectSidebar({
  projects,
  activeProjectId,
  activeTab,
  collapsed,
  gateQcApproved = false,
  gateImagesApproved = false,
  onToggleCollapse,
  onSelectTab,
  onSelectProject,
  onNewProject,
  onDeleteProject,
  onOpenDomainGuide,
  lang,
}: ProjectSidebarProps) {
  const [hoveredNav, setHoveredNav] = useState<WorkspaceTabId | null>(null);
  const navSpring = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.8 };

  const navItems: Array<{
    id: WorkspaceTabId;
    label: string;
    icon: typeof ShieldCheck;
    locked: boolean;
  }> = [
    { id: 'audit', label: pick(UI_COPY.nav.audit, lang), icon: ShieldCheck, locked: false },
    { id: 'playstore', label: pick(UI_COPY.nav.playstore, lang), icon: Smartphone, locked: false },
    {
      id: 'images',
      label: pick(UI_COPY.nav.images, lang),
      icon: ImageIcon,
      locked: !gateQcApproved,
    },
    {
      id: 'video',
      label: pick(UI_COPY.nav.video, lang),
      icon: Clapperboard,
      locked: !gateImagesApproved,
    },
    {
      id: 'vault',
      label: pick(UI_COPY.nav.vault, lang),
      icon: FolderArchive,
      locked: false,
    },
  ];

  return (
    <aside
      className={`flex w-full shrink-0 flex-col border-b border-slate-200/90 bg-white transition-[width] duration-200 ease-out lg:border-b-0 lg:border-r dark:border-slate-800 dark:bg-[#0D1424] ${
        collapsed ? 'lg:w-[72px]' : 'lg:w-[260px]'
      }`}
    >
      {/* Top Rail Header + Collapse Toggle */}
      <div
        className={`flex items-center border-b border-slate-200/80 px-3 py-3 dark:border-slate-800 ${
          collapsed ? 'justify-between lg:justify-center' : 'justify-between gap-2 px-4'
        }`}
      >
        {!collapsed && (
          <span className="text-xs font-semibold tracking-tight text-slate-600 dark:text-slate-400">
            {lang === 'bm' ? 'Ruang Kerja' : 'Workspace'}
          </span>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          title={
            collapsed
              ? lang === 'bm'
                ? 'Kembangkan bar sisi'
                : 'Expand sidebar'
              : lang === 'bm'
                ? 'Lipat bar sisi ke mod ikon'
                : 'Collapse sidebar to icon rail'
          }
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200/90 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:inline-flex dark:border-slate-700/80 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>

        {/* Mobile New Project Shortcut */}
        <button
          type="button"
          onClick={onNewProject}
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#4F46E5] px-2.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 lg:hidden whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          {pick(UI_COPY.sidebar.newProject, lang)}
        </button>
      </div>

      {/* Desktop Workspace Navigation Links */}
      <LayoutGroup id="sidebar-nav">
        <nav
          aria-label="Workspace modules"
          onMouseLeave={() => setHoveredNav(null)}
          className={`hidden border-b border-slate-200/80 p-2.5 lg:block dark:border-slate-800 ${
            collapsed ? 'space-y-1.5' : 'space-y-1'
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isCurrent = activeTab === item.id;
            const isHovered = hoveredNav === item.id && !isCurrent;
            return (
              <motion.button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                onMouseEnter={() => setHoveredNav(item.id)}
                onFocus={() => setHoveredNav(item.id)}
                title={item.label}
                whileHover={{ x: collapsed ? 0 : 2, transition: navSpring }}
                whileTap={{ scale: 0.98 }}
                className={`relative flex w-full items-center rounded-xl transition-colors duration-150 ${
                  collapsed ? 'h-10 justify-center px-0' : 'h-9 gap-2.5 px-3 text-left'
                } ${
                  isCurrent
                    ? 'font-semibold text-[#4F46E5] dark:text-indigo-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {isHovered && (
                  <motion.span
                    layoutId="sidebar-nav-hover"
                    transition={navSpring}
                    className="pointer-events-none absolute inset-0 rounded-xl bg-slate-100/85 dark:bg-slate-800/70"
                  />
                )}
                {isCurrent && (
                  <motion.span
                    layoutId="sidebar-nav-active"
                    transition={navSpring}
                    className="absolute inset-0 rounded-xl bg-indigo-50 ring-1 ring-indigo-200/70 dark:bg-indigo-950/60 dark:ring-indigo-800/60"
                  />
                )}
                <Icon className="relative z-10 h-4 w-4 shrink-0" />
                {!collapsed && (
                  <>
                    <span className="relative z-10 flex-1 truncate text-[13px]">{item.label}</span>
                    {item.locked && <Lock className="relative z-10 h-3 w-3 shrink-0 opacity-60" />}
                  </>
                )}
              </motion.button>
            );
          })}
        </nav>
      </LayoutGroup>

      {/* Projects Section Header */}
      <div
        className={`hidden items-center px-3 pt-3 pb-1.5 lg:flex ${
          collapsed ? 'justify-center' : 'justify-between gap-2 px-4'
        }`}
      >
        {!collapsed && (
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <FolderKanban className="h-3.5 w-3.5" />
            {pick(UI_COPY.sidebar.projects, lang)}
          </span>
        )}
        <button
          type="button"
          onClick={onNewProject}
          title={pick(UI_COPY.sidebar.newProject, lang)}
          aria-label={pick(UI_COPY.sidebar.newProject, lang)}
          className={`inline-flex items-center justify-center rounded-lg border border-slate-200/90 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-[#4F46E5] dark:border-slate-700/80 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/40 ${
            collapsed ? 'h-9 w-9' : 'h-7 gap-1 px-2 whitespace-nowrap shrink-0'
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
          {!collapsed && <span>{pick(UI_COPY.sidebar.newProject, lang)}</span>}
        </button>
      </div>

      {/* Project List (Expanded or Compact Monogram Icons) */}
      <div
        className={`flex flex-1 flex-row gap-1.5 overflow-x-auto p-2.5 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto ${
          collapsed ? 'lg:items-center' : ''
        }`}
      >
        {projects.length === 0 ? (
          !collapsed && (
            <p className="px-2 py-4 text-xs text-slate-500 dark:text-slate-400">
              {pick(UI_COPY.sidebar.empty, lang)}
            </p>
          )
        ) : (
          projects.map((p) => {
            const isActive = p.id === activeProjectId;
            const safeName = typeof p.appName === 'string' ? p.appName.trim() : '';
            const safeUrl = typeof p.targetUrl === 'string' ? p.targetUrl.trim() : '';
            const title = safeName || safeUrl || 'Project';
            const initials = title.slice(0, 2).toUpperCase() || 'PR';

            if (collapsed) {
              return (
                <motion.button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectProject(p.id)}
                  title={title}
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  transition={navSpring}
                  className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-semibold transition-colors lg:flex ${
                    isActive
                      ? 'bg-[#4F46E5] text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 hover:text-[#4F46E5] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {initials}
                </motion.button>
              );
            }

            return (
              <motion.div
                key={p.id}
                whileHover={{ x: 2, transition: navSpring }}
                className={`group flex min-w-[205px] items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors lg:min-w-0 ${
                  isActive
                    ? 'border-indigo-200/90 bg-indigo-50/70 text-slate-900 dark:border-indigo-800/80 dark:bg-indigo-950/40 dark:text-slate-100'
                    : 'border-transparent text-slate-600 hover:bg-slate-100/70 dark:text-slate-400 dark:hover:bg-slate-800/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectProject(p.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-sm font-medium">{title}</p>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {p.gateImagesApproved ? (
                      <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : p.gateQcApproved ? (
                      <CheckCircle2 className="h-3 w-3 shrink-0 text-[#4F46E5] dark:text-indigo-400" />
                    ) : (
                      <Lock className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
                    )}
                    <span className="truncate tabular-nums">
                      {p.gateImagesApproved
                        ? lang === 'bm'
                          ? 'Sedia Video'
                          : 'Video Ready'
                        : p.gateQcApproved
                          ? lang === 'bm'
                            ? 'Studio Imej'
                            : 'Image Studio'
                          : lang === 'bm'
                            ? 'Semakan QC'
                            : 'QC Review'}
                    </span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteProject(p.id)}
                  aria-label={pick(UI_COPY.sidebar.delete, lang)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 opacity-70 transition-colors hover:bg-red-50 hover:text-red-600 lg:opacity-0 lg:group-hover:opacity-100 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })
        )}
      </div>

      {/* Bottom Domain Guide Button */}
      <div className="border-t border-slate-200/80 p-2.5 dark:border-slate-800">
        <button
          type="button"
          onClick={onOpenDomainGuide}
          title={pick(UI_COPY.sidebar.domainGuide, lang)}
          className={`flex w-full items-center rounded-xl text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100 ${
            collapsed ? 'h-10 justify-center px-0' : 'gap-2 px-3 py-2 text-left'
          }`}
        >
          <Globe className="h-4 w-4 shrink-0 text-[#4F46E5] dark:text-indigo-400" />
          {!collapsed && <span className="truncate">{pick(UI_COPY.sidebar.domainGuide, lang)}</span>}
        </button>
      </div>
    </aside>
  );
}
