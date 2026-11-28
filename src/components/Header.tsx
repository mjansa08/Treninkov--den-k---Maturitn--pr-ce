import React, { useState } from 'react';
import {
  ResolvedAthlete,
  ResolvedCoach,
  UserAccount,
  UserProfile,
} from '../types/auth';
import { DayRecord, SportConfig } from '../types/training';
import { AccountWidget } from './auth/AccountWidget';

export type MainTab = 'skutecnost' | 'strelba' | 'terminovka' | 'analytika' | 'rtc';

interface HeaderProps {
  weekDays: DayRecord[];
  sports: SportConfig[];
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onAddSport: (name: string, shortName: string) => void;
  layoutMode: 'split' | 'daily-only' | 'matrix-only';
  onChangeLayoutMode: (mode: 'split' | 'daily-only' | 'matrix-only') => void;
  activeTab: MainTab;
  onChangeTab: (tab: MainTab) => void;
  currentUser: UserAccount | null;
  userProfile: UserProfile;
  resolvedAthletes: ResolvedAthlete[];
  resolvedCoaches: ResolvedCoach[];
  viewedAthleteEmail: string | null;
  weekIsoDates: string[];
  activeWeekLoadMinutes: number;
  onOpenAuthModal: (mode?: 'login' | 'register') => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
  onUpdateProfile: (nextProfile: UserProfile) => void;
  onSelectViewedAthlete: (email: string | null) => void;
  onAddAthlete: (
    athleteEmail: string,
    athleteName?: string
  ) => { ok: boolean; error?: string; existed?: boolean };
  onRemoveAthlete: (athleteEmail: string) => void;
  onAddCoach: (
    coachEmail: string,
    coachName?: string
  ) => { ok: boolean; error?: string; existed?: boolean };
  onRemoveCoach: (coachEmail: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  darkMode,
  onToggleDarkMode,
  onAddSport,
  activeTab,
  onChangeTab,
  currentUser,
  userProfile,
  resolvedAthletes,
  resolvedCoaches,
  viewedAthleteEmail,
  weekIsoDates,
  activeWeekLoadMinutes,
  onOpenAuthModal,
  onLogout,
  onDeleteAccount,
  onUpdateProfile,
  onSelectViewedAthlete,
  onAddAthlete,
  onRemoveAthlete,
  onAddCoach,
  onRemoveCoach,
}) => {
  const [showAddSportModal, setShowAddSportModal] = useState(false);
  const [newSportName, setNewSportName] = useState('');
  const [newSportShort, setNewSportShort] = useState('');

  const handleCreateSport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSportName.trim()) return;
    onAddSport(
      newSportName.trim().toUpperCase(),
      (newSportShort.trim() || newSportName.trim()).slice(0, 12)
    );
    setNewSportName('');
    setNewSportShort('');
    setShowAddSportModal(false);
  };

  const activeTabIndex =
    activeTab === 'skutecnost'
      ? 0
      : activeTab === 'strelba'
      ? 1
      : activeTab === 'terminovka'
      ? 2
      : activeTab === 'analytika'
      ? 3
      : 4;

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-header)] backdrop-blur-[12px]">
      <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3 relative">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-7 h-7 rounded-[9px] bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent)] font-semibold text-[11px] tracking-tight">
            TR
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              TREND
            </span>
            <span className="text-xs font-normal text-[var(--text-muted)] hidden xl:inline">
              Tréninkový deník
            </span>
          </div>
        </div>

        {/* Pill segmented control s klouzavým indikátorem */}
        <nav className="relative grid grid-cols-5 items-center p-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] xl:absolute xl:left-1/2 xl:-translate-x-1/2">
          <span
            aria-hidden="true"
            style={{
              transform: `translateX(${activeTabIndex * 100}%)`,
              transition: 'transform 180ms var(--ease-out-modern)',
            }}
            className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/5)] rounded-full bg-[var(--accent-soft)] shadow-[var(--glow-active)]"
          />

          <button
            type="button"
            onClick={() => onChangeTab('skutecnost')}
            className={`relative z-10 flex items-center justify-center gap-1.5 px-2 sm:px-3.5 py-1 rounded-full text-xs sm:text-[13px] whitespace-nowrap ${
              activeTab === 'skutecnost'
                ? 'text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-normal'
            }`}
          >
            <svg
              className={`w-3.5 h-3.5 shrink-0 ${
                activeTab === 'skutecnost' ? 'text-[var(--accent)]' : 'opacity-70'
              }`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
              <path d="M9 14l2 2 4-4" />
            </svg>
            <span>Skutečnost</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('strelba')}
            className={`relative z-10 flex items-center justify-center gap-1.5 px-2 sm:px-3.5 py-1 rounded-full text-xs sm:text-[13px] whitespace-nowrap ${
              activeTab === 'strelba'
                ? 'text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-normal'
            }`}
          >
            <svg
              className={`w-3.5 h-3.5 shrink-0 ${
                activeTab === 'strelba' ? 'text-[var(--accent)]' : 'opacity-70'
              }`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <circle cx="12" cy="12" r="6" />
              <circle cx="12" cy="12" r="2" />
              <line x1="22" y1="12" x2="18" y2="12" />
              <line x1="6" y1="12" x2="2" y2="12" />
              <line x1="12" y1="6" x2="12" y2="2" />
              <line x1="12" y1="22" x2="12" y2="18" />
            </svg>
            <span>Střelba</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('terminovka')}
            className={`relative z-10 flex items-center justify-center gap-1.5 px-2 sm:px-3.5 py-1 rounded-full text-xs sm:text-[13px] whitespace-nowrap ${
              activeTab === 'terminovka'
                ? 'text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-normal'
            }`}
          >
            <svg
              className={`w-3.5 h-3.5 shrink-0 ${
                activeTab === 'terminovka' ? 'text-[var(--accent)]' : 'opacity-70'
              }`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span>Termínovka</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('analytika')}
            className={`relative z-10 flex items-center justify-center gap-1.5 px-2 sm:px-3.5 py-1 rounded-full text-xs sm:text-[13px] whitespace-nowrap ${
              activeTab === 'analytika'
                ? 'text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-normal'
            }`}
          >
            <svg
              className={`w-3.5 h-3.5 shrink-0 ${
                activeTab === 'analytika' ? 'text-[var(--accent)]' : 'opacity-70'
              }`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
            <span>Analytika</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('rtc')}
            className={`relative z-10 flex items-center justify-center gap-1.5 px-2 sm:px-3.5 py-1 rounded-full text-xs sm:text-[13px] whitespace-nowrap ${
              activeTab === 'rtc'
                ? 'text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-normal'
            }`}
          >
            <svg
              className={`w-3.5 h-3.5 shrink-0 ${
                activeTab === 'rtc' ? 'text-[var(--accent)]' : 'opacity-70'
              }`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="8" r="6" />
              <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
            </svg>
            <span className="sm:hidden">RTC</span>
            <span className="hidden sm:inline">Hodnocení RTC</span>
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddSportModal(true)}
            className="h-8 px-3.5 rounded-full text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] shadow-[0_0_20px_rgba(124,109,242,0.22)]"
          >
            + Sport
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            title={darkMode ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim'}
            aria-label="Přepnout barevný režim"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            {darkMode ? (
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2" />
                <path d="M12 20v2" />
                <path d="m4.93 4.93 1.41 1.41" />
                <path d="m17.66 17.66 1.41 1.41" />
                <path d="M2 12h2" />
                <path d="M20 12h2" />
                <path d="m6.34 17.66-1.41 1.41" />
                <path d="m19.07 4.93-1.41 1.41" />
              </svg>
            ) : (
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            )}
          </button>

          <AccountWidget
            currentUser={currentUser}
            userProfile={userProfile}
            resolvedAthletes={resolvedAthletes}
            resolvedCoaches={resolvedCoaches}
            viewedAthleteEmail={viewedAthleteEmail}
            weekIsoDates={weekIsoDates}
            activeWeekLoadMinutes={activeWeekLoadMinutes}
            onOpenAuthModal={onOpenAuthModal}
            onLogout={onLogout}
            onDeleteAccount={onDeleteAccount}
            onUpdateProfile={onUpdateProfile}
            onSelectViewedAthlete={onSelectViewedAthlete}
            onAddAthlete={onAddAthlete}
            onRemoveAthlete={onRemoveAthlete}
            onAddCoach={onAddCoach}
            onRemoveCoach={onRemoveCoach}
          />
        </div>
      </div>

      {showAddSportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 animate-trend-backdrop">
          <div className="bento-card max-w-sm w-full p-5 animate-trend-modal">
            <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] mb-1">
              Nový sport
            </h3>
            <p className="text-xs text-[var(--text-muted)] mb-4">
              Sport se přidá do denních karet i týdenní tabulky (I1–I6).
            </p>
            <form onSubmit={handleCreateSport} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Název sportu
                </label>
                <input
                  type="text"
                  required
                  value={newSportName}
                  onChange={(e) => setNewSportName(e.target.value)}
                  className="trend-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Zkratka
                </label>
                <input
                  type="text"
                  value={newSportShort}
                  onChange={(e) => setNewSportShort(e.target.value)}
                  className="trend-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSportModal(false)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  Zrušit
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-full text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)]"
                >
                  Přidat
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
};
