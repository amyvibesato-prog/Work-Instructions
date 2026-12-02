import React, { useEffect, useState } from 'react';
import { Minus, Square, Copy, X, Moon, Sun, Download, RefreshCw, StickyNote } from 'lucide-react';
import { UpdateState } from '../types';

export type AppTheme = 'light' | 'dark' | 'black';

interface DesktopWindowFrameProps {
  title?: string;
  theme?: AppTheme;
  onSelectTheme?: (theme: AppTheme) => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
  isNotesActive?: boolean;
  notesCount?: number;
  onToggleNotes?: () => void;
  updateState?: UpdateState | null;
  onOpenUpdatesTab?: () => void;
  onDownloadUpdate?: () => void;
  onInstallUpdate?: () => void;
  onDismissUpdateBanner?: () => void;
  onSkipUpdateVersion?: (version?: string) => void;
  showUpdateBanner?: boolean;
  children: React.ReactNode;
}

export const DesktopWindowFrame: React.FC<DesktopWindowFrameProps> = ({
  theme = 'light',
  onSelectTheme,
  isDark = false,
  onToggleTheme,
  isNotesActive = false,
  notesCount = 0,
  onToggleNotes,
  updateState,
  onOpenUpdatesTab,
  onDownloadUpdate,
  onInstallUpdate,
  onDismissUpdateBanner,
  onSkipUpdateVersion,
  showUpdateBanner = false,
  children,
}) => {
  const [isMaximized, setIsMaximized] = useState<boolean>(true);

  useEffect(() => {
    if (!window.desktop) return;
    window.desktop.windowIsMaximized().then(setIsMaximized).catch(() => {});
    const unsubscribe = window.desktop.onWindowMaximizeChange((val) => {
      setIsMaximized(val);
    });
    return unsubscribe;
  }, []);

  // Determine effective theme
  const currentTheme: AppTheme = theme || (isDark ? 'dark' : 'light');

  const getContainerBg = () => {
    switch (currentTheme) {
      case 'black':
        return 'bg-[#000000] text-neutral-100';
      case 'dark':
        return 'bg-[#0b0f17] text-slate-100';
      case 'light':
      default:
        return 'bg-[#eef2f6] text-slate-800';
    }
  };

  const getTitlebarClasses = () => {
    switch (currentTheme) {
      case 'black':
        return 'bg-[#0a0a0a] border-[#262626] text-neutral-300';
      case 'dark':
        return 'bg-[#131720] border-slate-800/80 text-slate-300';
      case 'light':
      default:
        return 'bg-[#f8fafc] border-slate-200/80 text-slate-700';
    }
  };

  const getMainClasses = () => {
    switch (currentTheme) {
      case 'black':
        return 'bg-[#000000]';
      case 'dark':
        return 'bg-[#0f131a]';
      case 'light':
      default:
        return 'bg-white';
    }
  };

  const handleMinimize = () => {
    window.desktop?.windowMinimize();
  };

  const handleToggleMaximize = () => {
    window.desktop?.windowToggleMaximize().then(setIsMaximized).catch(() => {});
  };

  const handleClose = () => {
    if (window.desktop) {
      window.desktop.windowClose();
    } else {
      window.close();
    }
  };

  return (
    <div
      className={`flex flex-col h-screen w-screen overflow-hidden select-none font-sans transition-colors duration-150 ${getContainerBg()}`}
    >
      {/* Windows 11 Fluent Titlebar */}
      <div
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
        onDoubleClick={handleToggleMaximize}
        className={`h-9 min-h-[36px] border-b flex items-center justify-between px-3 text-xs select-none z-30 transition-colors duration-150 ${getTitlebarClasses()}`}
      >
        {/* Left & Center: Titlebar drag area */}
        <div className="flex-1 flex items-center gap-2.5 h-full">
          <span className="font-semibold tracking-tight opacity-85">
            {updateState?.currentVersion || '1.0.19'}v
          </span>
          {/* Non-intrusive pill if an update is ready */}
          {updateState &&
            (updateState.status === 'available' || updateState.status === 'downloaded') &&
            updateState.availableVersion !== updateState.skippedVersion && (
              <button
                type="button"
                style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
                onClick={onOpenUpdatesTab}
                className="px-2 py-0.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-600 dark:text-sky-300 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Переглянути параметри оновлення в налаштуваннях"
              >
                <Download className="w-3 h-3" />
                <span>
                  {updateState.status === 'downloaded'
                    ? `Оновлення v${updateState.availableVersion} готове`
                    : `Доступна версія v${updateState.availableVersion}`}
                </span>
              </button>
            )}
        </div>

        {/* Right: Notes Icon + Theme Segmented Switcher + Windows Controls */}
        <div
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          className="flex items-center -mr-3 h-full"
        >
          {/* Personal Notes Icon Button right before Theme Selector */}
          {onToggleNotes && (
            <button
              type="button"
              onClick={onToggleNotes}
              className={`relative h-7 w-7 rounded-lg mr-2 inline-flex items-center justify-center border transition-all cursor-pointer ${
                isNotesActive
                  ? 'bg-emerald-600 text-white border-emerald-500 shadow-2xs'
                  : currentTheme === 'black'
                  ? 'bg-[#141414] border-[#2b2b2b] text-neutral-300 hover:text-emerald-400 hover:border-emerald-700'
                  : currentTheme === 'dark'
                  ? 'bg-[#1a202c] border-slate-700 text-slate-300 hover:text-emerald-400 hover:border-emerald-700'
                  : 'bg-slate-200/70 border-slate-300 text-slate-600 hover:text-emerald-600 hover:border-emerald-400'
              }`}
              title={`Особисті нотатки${notesCount > 0 ? ` (${notesCount})` : ''}`}
            >
              <StickyNote className="w-3.5 h-3.5" />
            </button>
          )}

          {/* 3-State Theme Selector: Світла / Темна / Чорна */}
          {onSelectTheme ? (
            <div
              className={`flex items-center p-0.5 rounded-lg text-[11px] font-medium mr-3 border ${
                currentTheme === 'black'
                  ? 'bg-[#141414] border-[#2b2b2b]'
                  : currentTheme === 'dark'
                  ? 'bg-[#1a202c] border-slate-700'
                  : 'bg-slate-200/70 border-slate-300'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectTheme('light')}
                className={`px-2 py-0.5 rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                  currentTheme === 'light'
                    ? 'bg-white text-slate-900 shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
                title="Світла тема"
              >
                <Sun className="w-3 h-3 text-amber-500" />
                <span>Світла</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectTheme('dark')}
                className={`px-2 py-0.5 rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                  currentTheme === 'dark'
                    ? 'bg-sky-950/80 text-sky-200 ring-1 ring-sky-700 shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
                title="Темна тема (графітово-синя)"
              >
                <Moon className="w-3 h-3 text-sky-400" />
                <span>Темна</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectTheme('black')}
                className={`px-2 py-0.5 rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                  currentTheme === 'black'
                    ? 'bg-black text-white ring-1 ring-neutral-700 shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
                title="Чорна тема (глибока темно-сіра/чорна без синяви)"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-neutral-900 border border-neutral-600 inline-block"></span>
                <span>Чорна</span>
              </button>
            </div>
          ) : (
            onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="px-2.5 h-full inline-flex items-center gap-1.5 transition-colors cursor-pointer text-[11px] font-medium"
              >
                <Moon className="w-3.5 h-3.5" />
              </button>
            )
          )}

          {/* Minimize */}
          <button
            type="button"
            className={`w-11 h-full inline-flex items-center justify-center transition-colors cursor-pointer ${
              currentTheme !== 'light'
                ? 'hover:bg-slate-800 text-slate-300'
                : 'hover:bg-slate-200/70 text-slate-600'
            }`}
            title="Згорнути"
            onClick={handleMinimize}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          {/* Maximize / Restore */}
          <button
            type="button"
            className={`w-11 h-full inline-flex items-center justify-center transition-colors cursor-pointer ${
              currentTheme !== 'light'
                ? 'hover:bg-slate-800 text-slate-300'
                : 'hover:bg-slate-200/70 text-slate-600'
            }`}
            title={isMaximized ? 'Відновити розмір' : 'Розгорнути'}
            onClick={handleToggleMaximize}
          >
            {isMaximized ? <Copy className="w-3 h-3 rotate-180" /> : <Square className="w-3 h-3" />}
          </button>

          {/* Close */}
          <button
            type="button"
            className={`w-11 h-full inline-flex items-center justify-center hover:bg-rose-600 hover:text-white transition-colors cursor-pointer ${
              currentTheme !== 'light' ? 'text-slate-300' : 'text-slate-600'
            }`}
            title="Закрити"
            onClick={handleClose}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Optional Non-Mandatory Update Banner */}
      {showUpdateBanner &&
        updateState &&
        (updateState.status === 'available' ||
          updateState.status === 'downloading' ||
          updateState.status === 'downloaded') && (
          <div className="px-4 py-2 bg-sky-600 text-white text-xs flex items-center justify-between gap-3 z-20 shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              {updateState.status === 'downloading' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate font-medium">
                {updateState.status === 'downloading'
                  ? `Завантаження оновлення v${updateState.availableVersion || ''}... (${
                      updateState.progressPercent || 0
                    }%)`
                  : updateState.status === 'downloaded'
                  ? `Оновлення v${updateState.availableVersion || ''} завантажено. Встановіть зараз або коли буде зручно в налаштуваннях.`
                  : `Доступна нова версія додатку v${updateState.availableVersion || ''} (поточна v${
                      updateState.currentVersion
                    }).`}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {updateState.status === 'available' && (
                <>
                  <button
                    type="button"
                    onClick={onDownloadUpdate}
                    className="px-2.5 py-1 bg-white text-sky-700 hover:bg-sky-50 font-bold rounded-md cursor-pointer transition-colors"
                  >
                    Завантажити
                  </button>
                  <button
                    type="button"
                    onClick={onDismissUpdateBanner}
                    className="px-2.5 py-1 bg-sky-700/80 hover:bg-sky-800 text-white rounded-md cursor-pointer transition-colors"
                  >
                    Пізніше
                  </button>
                  <button
                    type="button"
                    onClick={() => onSkipUpdateVersion?.(updateState.availableVersion)}
                    className="px-2 py-1 text-sky-100 hover:text-white underline cursor-pointer"
                  >
                    Пропустити цю версію
                  </button>
                </>
              )}

              {updateState.status === 'downloaded' && (
                <>
                  <button
                    type="button"
                    onClick={onInstallUpdate}
                    className="px-2.5 py-1 bg-emerald-400 text-slate-950 hover:bg-emerald-300 font-bold rounded-md cursor-pointer transition-colors"
                  >
                    Встановити та перезапустити
                  </button>
                  <button
                    type="button"
                    onClick={onDismissUpdateBanner}
                    className="px-2.5 py-1 bg-sky-700/80 hover:bg-sky-800 text-white rounded-md cursor-pointer transition-colors"
                  >
                    Відкласти
                  </button>
                </>
              )}
            </div>
          </div>
        )}

      {/* Main App Container */}
      <div
        className={`flex-1 flex overflow-hidden shadow-xs transition-colors duration-150 ${getMainClasses()}`}
      >
        {children}
      </div>
    </div>
  );
};
