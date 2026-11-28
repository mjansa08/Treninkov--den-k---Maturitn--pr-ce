import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Building2,
  Calculator,
  Check,
  ChevronDown,
  Clock,
  Copy,
  HeartPulse,
  LogIn,
  LogOut,
  Mail,
  RotateCcw,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  formatMinutesToHours,
  INTENSITY_ZONES,
} from '../../config/trainingConfig';
import {
  ResolvedAthlete,
  ResolvedCoach,
  UserAccount,
  UserProfile,
} from '../../types/auth';
import { IntensityZoneId } from '../../types/training';
import {
  calculateHrZonesFromMax,
  createDefaultHrZones,
  formatHrZoneRange,
  getInitials,
  getOwnerWeekMinutes,
} from '../../utils/authStorage';

interface AccountWidgetProps {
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

type AddConnectionMode = 'coach' | 'athlete' | null;

const StravaIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
  </svg>
);

export const AccountWidget: React.FC<AccountWidgetProps> = ({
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
  const [open, setOpen] = useState(false);
  const [addMode, setAddMode] = useState<AddConnectionMode>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [addFeedback, setAddFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmDeleteAccount(false);
      return;
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const flashSaved = () => {
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1400);
  };

  const handleCopyEmail = async () => {
    if (!currentUser) return;
    try {
      await navigator.clipboard.writeText(currentUser.email);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    }
  };

  const handleClubChange = (club: string) => {
    onUpdateProfile({
      ...userProfile,
      club,
    });
    flashSaved();
  };

  const handleCategoryChange = (category: string) => {
    onUpdateProfile({
      ...userProfile,
      category,
    });
    flashSaved();
  };

  const handleBirthYearChange = (raw: string) => {
    const cleaned = raw.trim();
    if (cleaned !== '' && !/^\d+$/.test(cleaned)) return;
    const num = cleaned === '' ? '' : Math.min(2026, Number(cleaned));
    onUpdateProfile({
      ...userProfile,
      birthYear: num === 0 ? '' : num,
    });
    flashSaved();
  };

  const handleMetaHrChange = (field: 'restingHr' | 'maxHr', raw: string) => {
    const cleaned = raw.trim();
    const num = cleaned === '' ? '' : Math.max(0, Math.min(250, Math.round(Number(cleaned))));
    if (cleaned !== '' && !Number.isFinite(Number(cleaned))) return;
    onUpdateProfile({
      ...userProfile,
      [field]: num === 0 ? '' : num,
    });
    flashSaved();
  };

  const handleZoneHrChange = (
    zoneId: IntensityZoneId,
    bound: 'min' | 'max',
    raw: string
  ) => {
    const cleaned = raw.trim();
    if (cleaned !== '' && !Number.isFinite(Number(cleaned))) return;
    const num =
      cleaned === '' ? '' : Math.max(0, Math.min(250, Math.round(Number(cleaned))));
    onUpdateProfile({
      ...userProfile,
      hrZones: {
        ...userProfile.hrZones,
        [zoneId]: {
          ...userProfile.hrZones[zoneId],
          [bound]: num === 0 ? '' : num,
        },
      },
    });
    flashSaved();
  };

  const handleAutoCalculateZones = () => {
    const max = typeof userProfile.maxHr === 'number' ? userProfile.maxHr : 0;
    if (max < 120 || max > 240) return;
    onUpdateProfile({
      ...userProfile,
      hrZones: calculateHrZonesFromMax(max),
    });
    flashSaved();
  };

  const handleResetZones = () => {
    onUpdateProfile({
      ...userProfile,
      hrZones: createDefaultHrZones(),
    });
    flashSaved();
  };

  const toggleAddMode = (target: 'coach' | 'athlete') => {
    setAddFeedback(null);
    setNewEmail('');
    setNewName('');
    setAddMode((prev) => (prev === target ? null : target));
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addMode) return;
    setAddFeedback(null);

    if (addMode === 'athlete') {
      const res = onAddAthlete(newEmail, newName);
      if (!res.ok) {
        setAddFeedback({
          type: 'err',
          text: res.error || 'Nepodařilo se přidat sportovce.',
        });
        return;
      }
      setAddFeedback({
        type: 'ok',
        text: res.existed
          ? 'Sportovec byl propojen s existujícím účtem.'
          : 'Sportovec byl přidán (propojí se automaticky po jeho registraci).',
      });
    } else {
      const res = onAddCoach(newEmail, newName);
      if (!res.ok) {
        setAddFeedback({
          type: 'err',
          text: res.error || 'Nepodařilo se přidat trenéra.',
        });
        return;
      }
      setAddFeedback({
        type: 'ok',
        text: res.existed
          ? 'Trenér byl propojen s existujícím účtem.'
          : 'Trenér byl přidán (propojí se automaticky po jeho registraci).',
      });
    }

    setNewEmail('');
    setNewName('');
  };

  const isCoach = currentUser?.role === 'coach';
  const firstName = currentUser
    ? currentUser.name.trim().split(/\s+/)[0] || currentUser.name
    : 'Profil';
  const initials = currentUser
    ? getInitials(currentUser.name, currentUser.email)
    : '';
  const trimmedClub = userProfile.club.trim();
  const canCalculateFromMax =
    typeof userProfile.maxHr === 'number' &&
    userProfile.maxHr >= 120 &&
    userProfile.maxHr <= 240;

  const profileZones = INTENSITY_ZONES.filter((zone) => zone.id !== 'I5+');
  const trimmedCategory = userProfile.category.trim();

  const drawerContent = open
    ? createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-[3px] animate-trend-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Uživatelské rozhraní"
            className="w-full max-w-[1080px] max-h-[92vh] rounded-[20px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden flex flex-col animate-trend-modal"
          >
            {/* HLAVIČKA PANELU */}
            <div className="px-6 sm:px-8 py-6 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] shrink-0">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  {currentUser ? (
                    <div
                      className="w-14 h-14 rounded-[16px] text-white font-semibold text-lg flex items-center justify-center shrink-0 shadow-sm"
                      style={{ backgroundColor: currentUser.avatarColor }}
                    >
                      {initials}
                    </div>
                  ) : (
                    <div className="w-14 h-14 rounded-[16px] bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] flex items-center justify-center shrink-0">
                      <User className="w-7 h-7" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-xl font-semibold tracking-[-0.015em] text-[var(--text-primary)] truncate">
                        {currentUser ? currentUser.name : 'Uživatelský profil'}
                      </h2>
                      {currentUser && (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold uppercase tracking-wider shrink-0 ${
                            isCoach
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {isCoach ? (
                            <Users className="w-3.5 h-3.5" />
                          ) : (
                            <Activity className="w-3.5 h-3.5" />
                          )}
                          {isCoach ? 'Trenér' : 'Sportovec'}
                        </span>
                      )}
                    </div>

                    {currentUser ? (
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-sm font-mono text-[var(--text-muted)] truncate">
                          {currentUser.email}
                        </span>
                        {currentUser.emailVerified && (
                          <span
                            title="Ověřený e-mail"
                            className="inline-flex items-center text-emerald-600 dark:text-emerald-400 shrink-0"
                          >
                            <ShieldCheck className="w-4 h-4" />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={handleCopyEmail}
                          title="Zkopírovat e-mail"
                          className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0"
                        >
                          {copiedEmail ? (
                            <Check className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <p className="text-sm text-[var(--text-muted)] mt-0.5">
                        Lokální profil uložený v prohlížeči
                      </p>
                    )}

                    {(trimmedClub || trimmedCategory || userProfile.birthYear) && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {trimmedClub && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] max-w-full">
                            <Building2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            <span className="truncate">{trimmedClub}</span>
                          </span>
                        )}
                        {(trimmedCategory || userProfile.birthYear) && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                            {trimmedCategory}
                            {trimmedCategory && userProfile.birthYear ? ' · ' : ''}
                            {userProfile.birthYear ? `roč. ${userProfile.birthYear}` : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {savedToast && (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-medium">
                      <Check className="w-3.5 h-3.5" />
                      Uloženo
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Zavřít profil"
                    className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {!currentUser && (
                <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenAuthModal('login');
                    }}
                    className="flex-1 h-10 px-5 rounded-full text-sm font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] inline-flex items-center justify-center gap-2"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Přihlásit se</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenAuthModal('register');
                    }}
                    className="flex-1 h-10 px-5 rounded-full text-sm font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                  >
                    Vytvořit účet
                  </button>
                </div>
              )}
            </div>

            {/* HLAVNÍ OBSAH PANELU — PROSTORNÝ 2-SLOUPCOVÝ BENTO LAYOUT */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* LEVÝ SLOUPEC: KLUB & PROFIL + TRENÉŘI/SPORTOVCI + STRAVA */}
                <div className="lg:col-span-6 space-y-6">
                  {/* SEKCE 1: KLUB A ZÁKLADNÍ ÚDAJE */}
                  <section className="bento-card p-6 space-y-4">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5" />
                      </span>
                      <div>
                        <h3 className="text-base font-semibold text-[var(--text-primary)] leading-tight">
                          Klub a profil
                        </h3>
                        <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                          Klub, kategorie a ročník
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3.5">
                      <div>
                        <label className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                          Klub / oddíl, za který jezdíš
                        </label>
                        <input
                          type="text"
                          value={userProfile.club}
                          onChange={(e) => handleClubChange(e.target.value)}
                          placeholder="např. SKP Kornspitz Jablonec, KB Letohrad…"
                          className="trend-input w-full px-4 py-2.5 text-[15px]"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                            Kategorie
                          </label>
                          <input
                            type="text"
                            list="trend-category-presets"
                            value={userProfile.category}
                            onChange={(e) => handleCategoryChange(e.target.value)}
                            placeholder="např. Junioři"
                            className="trend-input w-full px-3.5 py-2.5 text-sm"
                          />
                          <datalist id="trend-category-presets">
                            <option value="Žactvo" />
                            <option value="Dorost" />
                            <option value="Junioři" />
                            <option value="Dospělí" />
                            <option value="Masters" />
                          </datalist>
                        </div>

                        <div>
                          <label className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                            Ročník
                          </label>
                          <input
                            type="number"
                            min={1940}
                            max={2026}
                            value={userProfile.birthYear}
                            onChange={(e) =>
                              handleBirthYearChange(e.target.value)
                            }
                            placeholder="např. 2007"
                            className="trend-input w-full px-3.5 py-2.5 text-sm font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* SEKCE 2: TRENÉŘI A SPORTOVCI (PŘESUNUTO ZLEVA) */}
                  <section className="bento-card p-6 space-y-4">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                        <Users className="w-5 h-5" />
                      </span>
                      <div>
                        <h3 className="text-base font-semibold text-[var(--text-primary)] leading-tight">
                          Trenéři a sportovci
                        </h3>
                        <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                          Propojení účtů a přepínání deníků
                        </p>
                      </div>
                    </div>

                    {/* Akční tlačítka: Přidat trenéra / Přidat sportovce */}
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => toggleAddMode('coach')}
                        className={`h-11 px-4 rounded-[11px] border text-sm font-medium inline-flex items-center justify-center gap-2 transition ${
                          addMode === 'coach'
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)] shadow-[var(--glow-active)]'
                            : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input-hover)]'
                        }`}
                      >
                        <UserCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <span>Přidat trenéra</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleAddMode('athlete')}
                        className={`h-11 px-4 rounded-[11px] border text-sm font-medium inline-flex items-center justify-center gap-2 transition ${
                          addMode === 'athlete'
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)] shadow-[var(--glow-active)]'
                            : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input-hover)]'
                        }`}
                      >
                        <UserPlus className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <span>Přidat sportovce</span>
                      </button>
                    </div>

                    {/* Inline formulář pro přidání trenéra nebo sportovce */}
                    {addMode && (
                      <form
                        onSubmit={handleAddSubmit}
                        className="p-4 rounded-[12px] bg-[var(--bg-panel)] border border-[var(--border-default)] space-y-3 animate-collapse-in"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                            {addMode === 'coach' ? (
                              <>
                                <UserCheck className="w-4 h-4 text-[var(--accent)]" />
                                <span>Přidat trenéra podle e-mailu</span>
                              </>
                            ) : (
                              <>
                                <UserPlus className="w-4 h-4 text-[var(--accent)]" />
                                <span>Přidat sportovce podle e-mailu</span>
                              </>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setAddMode(null);
                              setAddFeedback(null);
                            }}
                            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            Zavřít
                          </button>
                        </div>

                        <div className="relative">
                          <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="email"
                            required
                            value={newEmail}
                            onChange={(e) => setNewEmail(e.target.value)}
                            placeholder={
                              addMode === 'coach'
                                ? 'trener@email.cz'
                                : 'sportovec@email.cz'
                            }
                            className="trend-input w-full pl-10 pr-3.5 py-2.5 text-sm"
                          />
                        </div>

                        <input
                          type="text"
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          placeholder="Jméno (volitelné, u účtu se doplní samo)"
                          className="trend-input w-full px-3.5 py-2.5 text-sm"
                        />

                        {addFeedback && (
                          <div
                            className={`px-3.5 py-2.5 rounded-[9px] text-xs font-medium ${
                              addFeedback.type === 'ok'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {addFeedback.text}
                          </div>
                        )}

                        <button
                          type="submit"
                          className="w-full h-10 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-medium"
                        >
                          {addMode === 'coach'
                            ? 'Přidat trenéra'
                            : 'Přidat sportovce'}
                        </button>
                      </form>
                    )}

                    {/* Seznam přidaných trenérů */}
                    <div className="space-y-2">
                      <div className="trend-section-label px-0.5">
                        Moji trenéři ({resolvedCoaches.length})
                      </div>

                      {resolvedCoaches.length === 0 ? (
                        <div className="px-4 py-3 rounded-[10px] border border-dashed border-[var(--border-default)] text-[13px] text-[var(--text-muted)]">
                          Zatím nemáš přidaného žádného trenéra.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {resolvedCoaches.map((coach) => (
                            <div
                              key={coach.email}
                              className="flex items-center gap-3 px-3.5 py-2.5 rounded-[11px] bg-[var(--bg-input)] border border-[var(--border-subtle)]"
                            >
                              <span
                                className="w-9 h-9 rounded-[10px] text-white font-semibold text-xs flex items-center justify-center shrink-0"
                                style={{ backgroundColor: coach.avatarColor }}
                              >
                                {getInitials(coach.name, coach.email)}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                    {coach.name}
                                  </span>
                                  <span
                                    className={`px-1.5 py-[1px] rounded text-[10px] font-semibold uppercase shrink-0 ${
                                      coach.isRegistered
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                        : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                                    }`}
                                  >
                                    {coach.isRegistered ? 'Aktivní' : 'Pozván'}
                                  </span>
                                </div>
                                <div className="text-xs font-mono text-[var(--text-muted)] truncate">
                                  {coach.email}
                                  {coach.club ? ` · ${coach.club}` : ''}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onRemoveCoach(coach.email)}
                                title="Odebrat trenéra"
                                className="p-2 rounded-[8px] text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Seznam přidaných sportovců + přepínač deníku */}
                    <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                      <div className="flex items-center justify-between px-0.5 pt-1">
                        <span className="trend-section-label">
                          Moji sportovci ({resolvedAthletes.length})
                        </span>
                        {viewedAthleteEmail !== null && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectViewedAthlete(null);
                              setOpen(false);
                            }}
                            className="text-xs font-medium text-[var(--accent)] hover:underline"
                          >
                            Zpět na můj deník
                          </button>
                        )}
                      </div>

                      {resolvedAthletes.length === 0 ? (
                        <div className="px-4 py-3 rounded-[10px] border border-dashed border-[var(--border-default)] text-[13px] text-[var(--text-muted)]">
                          Zatím nemáš přidaného žádného sportovce.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectViewedAthlete(null);
                              setOpen(false);
                            }}
                            className={`w-full px-3.5 py-2.5 rounded-[11px] flex items-center justify-between gap-2 text-left border transition ${
                              viewedAthleteEmail === null
                                ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)]'
                                : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input-hover)]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium truncate">
                                Můj vlastní deník
                              </div>
                              <div className="text-xs text-[var(--text-muted)] truncate">
                                Osobní tréninkové záznamy
                              </div>
                            </div>
                            {viewedAthleteEmail === null && (
                              <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                            )}
                          </button>

                          {resolvedAthletes.map((athlete) => {
                            const active = viewedAthleteEmail === athlete.email;
                            const weekMin = active
                              ? activeWeekLoadMinutes
                              : getOwnerWeekMinutes(athlete.email, weekIsoDates);
                            return (
                              <div
                                key={athlete.email}
                                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-[11px] border transition ${
                                  active
                                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)]'
                                    : 'bg-[var(--bg-input)] border-[var(--border-subtle)] hover:border-[var(--border-default)] text-[var(--text-primary)]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectViewedAthlete(athlete.email);
                                    setOpen(false);
                                  }}
                                  className="flex-1 min-w-0 flex items-center gap-3 text-left"
                                >
                                  <span
                                    className="w-9 h-9 rounded-[10px] text-white font-semibold text-xs flex items-center justify-center shrink-0"
                                    style={{ backgroundColor: athlete.avatarColor }}
                                  >
                                    {getInitials(athlete.name, athlete.email)}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-sm font-semibold truncate">
                                        {athlete.name}
                                      </span>
                                      <span
                                        className={`px-1.5 py-[1px] rounded text-[10px] font-semibold uppercase shrink-0 ${
                                          athlete.isRegistered
                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                            : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                                        }`}
                                      >
                                        {athlete.isRegistered ? 'Aktivní' : 'Pozván'}
                                      </span>
                                    </div>
                                    <div className="text-xs font-mono text-[var(--text-muted)] truncate">
                                      {athlete.email}
                                    </div>
                                  </div>
                                  <span className="text-xs font-mono font-semibold text-[var(--text-secondary)] shrink-0">
                                    {weekMin > 0
                                      ? formatMinutesToHours(weekMin)
                                      : '0:00'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onRemoveAthlete(athlete.email);
                                  }}
                                  title="Odebrat sportovce"
                                  className="p-2 rounded-[8px] text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 shrink-0"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </section>

                  {/* SEKCE 4: PÁROVÁNÍ SE STRAVOU (ZATÍM JEN PŘIPRAVENÉ ROZHRANÍ) */}
                  <section className="bento-card p-6 space-y-4">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-[12px] bg-[#FC4C02]/15 text-[#FC4C02] flex items-center justify-center shrink-0">
                        <StravaIcon className="w-5 h-5" />
                      </span>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-semibold text-[var(--text-primary)] leading-tight">
                            Párování se Stravou
                          </h3>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FC4C02]/12 text-[#FC4C02]">
                            <Clock className="w-3 h-3" />
                            Připravujeme
                          </span>
                        </div>
                        <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                          Automatický přenos aktivit a tepových zón
                        </p>
                      </div>
                    </div>

                    <div className="p-4 rounded-[12px] bg-[var(--bg-panel)] border border-dashed border-[var(--border-default)] flex items-center justify-between gap-3">
                      <div className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                        Propojení účtu Strava je připraveno a bude aktivováno v další verzi.
                      </div>
                      <button
                        type="button"
                        disabled
                        title="Párování se Stravou zatím není aktivní"
                        className="h-10 px-4 rounded-full text-sm font-semibold bg-[#FC4C02]/15 text-[#FC4C02] border border-[#FC4C02]/30 opacity-65 cursor-not-allowed inline-flex items-center gap-2 shrink-0"
                      >
                        <StravaIcon className="w-4 h-4" />
                        <span>Připojit</span>
                      </button>
                    </div>
                  </section>
                </div>

                {/* PRAVÝ SLOUPEC: TEPOVÉ ZÓNY (BEZ I5+ MAXIMÁLNÍ) */}
                <div className="lg:col-span-6">
                  <section className="bento-card p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="w-10 h-10 rounded-[12px] bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                          <HeartPulse className="w-5 h-5" />
                        </span>
                        <div>
                          <h3 className="text-base font-semibold text-[var(--text-primary)] leading-tight">
                            Tepové zóny (TF)
                          </h3>
                          <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                            Vlastní rozsahy pro pásma VOL a I1–I6
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleResetZones}
                        title="Obnovit výchozí hodnoty pásem"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Výchozí</span>
                      </button>
                    </div>

                    {/* Klidová a maximální TF + rychlý přepočet */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                          Klidová TF (bpm)
                        </label>
                        <input
                          type="number"
                          min={25}
                          max={120}
                          value={userProfile.restingHr}
                          onChange={(e) =>
                            handleMetaHrChange('restingHr', e.target.value)
                          }
                          placeholder="např. 48"
                          className="trend-input w-full px-3.5 py-2.5 text-[15px] font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                          Max. TF (bpm)
                        </label>
                        <input
                          type="number"
                          min={120}
                          max={240}
                          value={userProfile.maxHr}
                          onChange={(e) =>
                            handleMetaHrChange('maxHr', e.target.value)
                          }
                          placeholder="např. 198"
                          className="trend-input w-full px-3.5 py-2.5 text-[15px] font-mono"
                        />
                      </div>
                    </div>

                    {canCalculateFromMax && (
                      <button
                        type="button"
                        onClick={handleAutoCalculateZones}
                        className="w-full h-10 px-4 rounded-[10px] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] border border-[var(--border-subtle)] text-[13px] font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-2"
                      >
                        <Calculator className="w-4 h-4 text-[var(--accent)]" />
                        <span>
                          Přepočítat zóny z max. TF ({userProfile.maxHr} bpm)
                        </span>
                      </button>
                    )}

                    {/* Tabulka jednotlivých zón (bez Maximální zóny I5+ v tomto profilu) */}
                    <div className="space-y-2.5 pt-1">
                      {profileZones.map((zone) => {
                        const range = userProfile.hrZones[zone.id] || {
                          min: '',
                          max: '',
                        };
                        const previewLabel = formatHrZoneRange(
                          range,
                          zone.hrRangeLabel
                        );

                        return (
                          <div
                            key={zone.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-[12px] bg-[var(--bg-panel)] border border-[var(--border-subtle)]"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`font-mono font-semibold text-xs px-2.5 py-1 rounded-md w-12 text-center shrink-0 ${zone.badgeClass}`}
                              >
                                {zone.label}
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                  {zone.shortDesc}
                                </div>
                                <div className="text-xs font-mono text-[var(--text-muted)]">
                                  {previewLabel}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <input
                                type="number"
                                min={40}
                                max={240}
                                aria-label={`${zone.label} minimum TF`}
                                value={range.min}
                                onChange={(e) =>
                                  handleZoneHrChange(
                                    zone.id,
                                    'min',
                                    e.target.value
                                  )
                                }
                                placeholder="od"
                                className="trend-input w-20 px-2.5 py-2 text-[15px] font-mono text-center"
                              />
                              <span className="text-sm text-[var(--text-muted)]">
                                –
                              </span>
                              <input
                                type="number"
                                min={40}
                                max={240}
                                aria-label={`${zone.label} maximum TF`}
                                value={range.max}
                                onChange={(e) =>
                                  handleZoneHrChange(
                                    zone.id,
                                    'max',
                                    e.target.value
                                  )
                                }
                                placeholder="do"
                                className="trend-input w-20 px-2.5 py-2 text-[15px] font-mono text-center"
                              />
                              <span className="text-xs font-mono text-[var(--text-muted)] w-6">
                                TF
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>
              </div>
            </div>

            {/* PATIČKA PANELU */}
            <div className="px-6 sm:px-8 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-card)] shrink-0">
              {currentUser ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onLogout();
                    }}
                    className="h-10 px-4 rounded-[10px] inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Odhlásit se</span>
                  </button>

                  {confirmDeleteAccount ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-rose-500 dark:text-rose-400">
                        Opravdu trvale smazat účet i deník?
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAccount(false)}
                        className="h-9 px-3.5 rounded-[10px] text-xs font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Zrušit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteAccount(false);
                          setOpen(false);
                          onDeleteAccount();
                        }}
                        className="h-9 px-4 rounded-[10px] inline-flex items-center gap-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Ano, smazat účet</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccount(true)}
                      className="h-10 px-4 rounded-[10px] inline-flex items-center gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/25"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Smazat účet</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-[13px] text-[var(--text-muted)]">
                    <span>Nastavení se ukládá lokálně v prohlížeči.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onOpenAuthModal('login');
                      }}
                      className="font-semibold text-[var(--accent)] hover:underline shrink-0"
                    >
                      Přihlásit se
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled
                    title="Pro smazání účtu se nejprve přihlas"
                    className="h-10 px-4 rounded-[10px] inline-flex items-center gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 opacity-50 cursor-not-allowed"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Smazat účet</span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>,
        document.body
      )
    : null;

  return (
    <div className="flex items-center gap-1.5">
      {!currentUser && (
        <button
          type="button"
          onClick={() => onOpenAuthModal('login')}
          title="Přihlásit se nebo vytvořit účet"
          className="h-8 px-2.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] hover:border-[var(--border-default)] hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] select-none"
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>Přihlásit</span>
        </button>
      )}

      {/* Tlačítko uživatelského rozhraní vpravo nahoře */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        title={
          currentUser
            ? `${currentUser.name}${trimmedClub ? ` · ${trimmedClub}` : ''} (${
                isCoach ? 'Trenér' : 'Sportovec'
              })`
            : 'Otevřít uživatelské rozhraní (klub, tepové zóny, Strava, trenéři a sportovci)'
        }
        className={`h-8 pl-1 pr-2.5 rounded-full border flex items-center gap-2 select-none ${
          open
            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-[var(--glow-active)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] hover:border-[var(--border-default)]'
        }`}
      >
        {currentUser ? (
          <span
            className="relative w-6 h-6 rounded-full text-white/95 font-semibold text-[10px] tracking-tight flex items-center justify-center shrink-0"
            style={{ backgroundColor: currentUser.avatarColor }}
          >
            {initials}
            <span
              className={`absolute bottom-0 right-0 w-1.5 h-1.5 rounded-full ring-2 ring-[var(--bg-panel)] ${
                isCoach ? 'bg-[var(--zone-i4)]' : 'bg-[var(--zone-i1)]'
              }`}
            />
          </span>
        ) : (
          <span className="w-6 h-6 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <User className="w-3.5 h-3.5" />
          </span>
        )}

        <div className="hidden sm:flex flex-col items-start leading-none text-left">
          <span className="text-xs font-medium text-[var(--text-primary)] max-w-[104px] truncate">
            {currentUser ? firstName : trimmedClub || 'Profil'}
          </span>
          <span className="text-[9px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)] mt-0.5 max-w-[104px] truncate">
            {currentUser
              ? trimmedClub || (isCoach ? 'Trenér' : 'Sportovec')
              : 'Uživatel'}
          </span>
        </div>

        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform ${
            open ? 'rotate-180 text-[var(--text-primary)]' : ''
          }`}
        />
      </button>

      {drawerContent}
    </div>
  );
};
