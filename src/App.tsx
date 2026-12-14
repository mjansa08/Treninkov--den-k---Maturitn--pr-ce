import React, { useEffect, useState } from 'react';
import { Header, MainTab } from './components/Header';
import { AuthModal } from './components/auth/AuthModal';
import { CoachBar } from './components/auth/CoachBar';
import { DailyLogColumn } from './components/daily/DailyLogColumn';
import { WeeklyMatrixColumn } from './components/matrix/WeeklyMatrixColumn';
import { ShootingAnalyticsView } from './components/shooting/ShootingAnalyticsView';
import { SeasonAnalyticsView } from './components/analytics/SeasonAnalyticsView';
import { RtcEvaluationView } from './components/rtc/RtcEvaluationView';
import { TerminovkaView } from './components/terminovka/TerminovkaView';
import {
  getIsoWeekNumber,
  getMondayOfWeek,
  parseIsoDate,
  toIsoDate,
} from './components/CalendarPicker';
import {
  createEmptyDryShooting,
  createEmptySsiMap,
  createEmptyVnMap,
  createEmptyZoneMap,
  getWeekTotalLoadMinutes,
} from './config/trainingConfig';
import { GuestConnections, UserAccount, UserProfile } from './types/auth';
import {
  DayRecord,
  IntensityZoneId,
  ShootingBout,
  SleepRecord,
  SportConfig,
  SportId,
  SporttesterActivity,
  SsiZoneId,
  VnCategoryId,
} from './types/training';
import {
  addAthleteByEmail,
  addCoachByEmail,
  addGuestAthleteByEmail,
  addGuestCoachByEmail,
  deleteAccount,
  loadDiaryForOwner,
  loadGuestConnections,
  loadGuestProfile,
  loadSessionEmail,
  loadUsers,
  normalizeUserProfile,
  removeAthleteByEmail,
  removeCoachByEmail,
  removeGuestAthleteByEmail,
  removeGuestCoachByEmail,
  resolveAthletesFromList,
  resolveCoachesFromList,
  saveDiaryForOwner,
  saveGuestProfile,
  saveSessionEmail,
  updateUserProfile,
} from './utils/authStorage';
import {
  createSampleTodayShootingBouts,
  getShootingSeedKey,
  normalizeShootingBouts,
} from './utils/shootingUtils';

const DAY_NAMES_SHORT = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];
const DAY_NAMES_FULL = [
  'Neděle',
  'Pondělí',
  'Úterý',
  'Středa',
  'Čtvrtek',
  'Pátek',
  'Sobota',
];

function createCleanDayRecord(d: Date, sportsList: SportConfig[]): DayRecord {
  const iso = toIsoDate(d);
  const dow = d.getDay();
  const sportsZones: Record<SportId, Record<IntensityZoneId, number>> = {};
  sportsList.forEach((s) => {
    sportsZones[s.id] = createEmptyZoneMap();
  });

  return {
    date: iso,
    dayShort: DAY_NAMES_SHORT[dow],
    dayName: DAY_NAMES_FULL[dow],
    dateShort: `${d.getDate()}. ${d.getMonth() + 1}.`,
    phases: { morning: '', forenoon: '', afternoon: '' },
    shooting: { notes: '', proneStats: '', standingStats: '' },
    hr: { morning: '', evening: '' },
    sleep: { hours: '', quality: 0, readiness: 0, soreness: '', note: '' },
    rpe: { training: '', forenoon: '', afternoon: '' },
    indicators: { dz: false, jz: 0, sick: false, race: false },
    regeneration: { activeMinutes: 0, passiveMinutes: 0 },
    sportsZones,
    dryShooting: createEmptyDryShooting(),
    ssiZones: createEmptySsiMap(),
    vnShots: createEmptyVnMap(),
    ntValue: 0,
    activities: [],
  };
}

interface DiaryOwnerState {
  ownerEmail: string | null;
  daysMap: Record<string, DayRecord>;
  sports: SportConfig[];
}

function isExactSampleShootingSet(bouts?: ShootingBout[]): boolean {
  const normalized = normalizeShootingBouts(bouts);
  const sample = createSampleTodayShootingBouts();
  if (normalized.length !== sample.length) return false;
  return normalized.every(
    (b, i) =>
      b.position === sample[i].position &&
      (b.intensity || '') === (sample[i].intensity || '') &&
      b.misses === sample[i].misses &&
      b.clockPositions.trim() === sample[i].clockPositions.trim() &&
      b.firstShotTime.trim() === sample[i].firstShotTime.trim()
  );
}

/**
 * Nový deník vždy začíná čistý bez předvyplněných ukázkových střeleb.
 * Zároveň jednorázově vyčistí nedotčené automaticky vložené ukázkové střelby
 * u uživatelů, kteří si aplikaci otevřeli dříve.
 */
function cleanupAutoSeededSampleShooting(
  ownerEmail: string | null,
  daysMap: Record<string, DayRecord>
): Record<string, DayRecord> {
  const seedKey = getShootingSeedKey(ownerEmail);
  const cleanedKey = `${seedKey}::cleaned_v1`;
  try {
    if (localStorage.getItem(cleanedKey) === '1') {
      return daysMap;
    }
    const wasAutoSeeded = localStorage.getItem(seedKey) === '1';
    localStorage.setItem(cleanedKey, '1');
    if (!wasAutoSeeded) {
      return daysMap;
    }
    localStorage.removeItem(seedKey);
  } catch {
    return daysMap;
  }

  let changed = false;
  const nextDaysMap: Record<string, DayRecord> = { ...daysMap };
  for (const [iso, record] of Object.entries(daysMap)) {
    if (isExactSampleShootingSet(record.shootingBouts)) {
      nextDaysMap[iso] = {
        ...record,
        shootingBouts: [],
      };
      changed = true;
    }
  }
  return changed ? nextDaysMap : daysMap;
}

export function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('trend_theme_dark');
      return saved !== null ? saved === '1' : true;
    } catch {
      return true;
    }
  });

  // Autentizace, profil uživatele & trenérský režim
  const [allUsers, setAllUsers] = useState<UserAccount[]>(() => loadUsers());
  const [sessionEmail, setSessionEmail] = useState<string | null>(() =>
    loadSessionEmail()
  );
  const [guestProfile, setGuestProfile] = useState<UserProfile>(() =>
    loadGuestProfile()
  );
  const [guestConnections, setGuestConnections] = useState<GuestConnections>(
    () => loadGuestConnections()
  );
  const [viewedAthleteEmail, setViewedAthleteEmail] = useState<string | null>(
    null
  );
  const [authModalMode, setAuthModalMode] = useState<
    'login' | 'register' | null
  >(null);

  const currentUser = sessionEmail
    ? allUsers.find((u) => u.email === sessionEmail) || null
    : null;

  const userProfile: UserProfile = currentUser
    ? normalizeUserProfile(currentUser.profile)
    : guestProfile;

  const resolvedAthletes = currentUser
    ? resolveAthletesFromList(
        currentUser.athleteEmails,
        currentUser.invitedAthletes,
        allUsers
      )
    : resolveAthletesFromList(
        guestConnections.athleteEmails,
        guestConnections.invitedAthletes,
        allUsers
      );

  const resolvedCoaches = currentUser
    ? resolveCoachesFromList(
        currentUser.coachEmails,
        currentUser.invitedCoaches,
        allUsers,
        currentUser.email
      )
    : resolveCoachesFromList(
        guestConnections.coachEmails,
        guestConnections.invitedCoaches,
        allUsers
      );

  const activeOwnerEmail: string | null = viewedAthleteEmail
    ? viewedAthleteEmail
    : currentUser
    ? currentUser.email
    : null;

  const activeOwnerAccount = activeOwnerEmail
    ? allUsers.find((u) => u.email === activeOwnerEmail) || null
    : null;

  const activeHrZones = activeOwnerAccount?.profile
    ? normalizeUserProfile(activeOwnerAccount.profile).hrZones
    : userProfile.hrZones;

  const [diaryState, setDiaryState] = useState<DiaryOwnerState>(() => {
    const initialUsers = loadUsers();
    const initialSession = loadSessionEmail();
    const initialUser = initialSession
      ? initialUsers.find((u) => u.email === initialSession) || null
      : null;
    const owner = initialUser ? initialUser.email : null;
    const loaded = loadDiaryForOwner(owner);
    return {
      ownerEmail: owner,
      daysMap: cleanupAutoSeededSampleShooting(owner, loaded.daysMap),
      sports: loaded.sports,
    };
  });

  const { daysMap, sports } = diaryState;

  const [selectedDate, setSelectedDate] = useState<string>(() => toIsoDate(new Date()));
  const [layoutMode, setLayoutMode] = useState<'split' | 'daily-only' | 'matrix-only'>(
    'split'
  );
  const [activeTab, setActiveTab] = useState<MainTab>('skutecnost');

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('trend_theme_dark', darkMode ? '1' : '0');
    } catch {}
  }, [darkMode]);

  // Bezpečné přepnutí dat deníku při změně přihlášeného uživatele nebo sledovaného sportovce
  useEffect(() => {
    if (diaryState.ownerEmail !== activeOwnerEmail) {
      const loaded = loadDiaryForOwner(activeOwnerEmail);
      setDiaryState({
        ownerEmail: activeOwnerEmail,
        daysMap: cleanupAutoSeededSampleShooting(
          activeOwnerEmail,
          loaded.daysMap
        ),
        sports: loaded.sports,
      });
    }
  }, [activeOwnerEmail, diaryState.ownerEmail]);

  // Ukládání jen tehdy, pokud aktivní stav patří aktuálně zvolenému vlastníkovi
  useEffect(() => {
    if (diaryState.ownerEmail === activeOwnerEmail) {
      saveDiaryForOwner(
        diaryState.ownerEmail,
        diaryState.daysMap,
        diaryState.sports
      );
    }
  }, [diaryState, activeOwnerEmail]);

  const handleAuthSuccess = (user: UserAccount) => {
    setAllUsers(loadUsers());
    setSessionEmail(user.email);
    setViewedAthleteEmail(null);
  };

  const handleLogout = () => {
    saveSessionEmail(null);
    setSessionEmail(null);
    setViewedAthleteEmail(null);
  };

  const handleDeleteAccount = () => {
    if (!currentUser) return;
    const res = deleteAccount(currentUser.email);
    setAllUsers(res.users);
    setSessionEmail(null);
    setViewedAthleteEmail(null);
  };

  const handleUpdateProfile = (nextProfile: UserProfile) => {
    const normalized = normalizeUserProfile(nextProfile);
    if (currentUser) {
      const res = updateUserProfile(currentUser.email, normalized);
      if (res) setAllUsers(res.users);
    } else {
      saveGuestProfile(normalized);
      setGuestProfile(normalized);
    }
  };

  const handleAddAthlete = (athleteEmail: string, athleteName?: string) => {
    if (currentUser) {
      const res = addAthleteByEmail({
        coachEmail: currentUser.email,
        athleteEmail,
        athleteName,
      });
      if (!res.ok) {
        return { ok: false, error: res.error };
      }
      setAllUsers(res.users);
      return { ok: true, existed: res.existed };
    }
    const res = addGuestAthleteByEmail({ athleteEmail, athleteName });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    setGuestConnections(res.connections);
    return { ok: true, existed: res.existed };
  };

  const handleRemoveAthlete = (athleteEmail: string) => {
    if (currentUser) {
      const res = removeAthleteByEmail(currentUser.email, athleteEmail);
      if (!res) return;
      setAllUsers(res.users);
    } else {
      setGuestConnections(removeGuestAthleteByEmail(athleteEmail));
    }
    if (viewedAthleteEmail === athleteEmail) {
      setViewedAthleteEmail(null);
    }
  };

  const handleAddCoach = (coachEmail: string, coachName?: string) => {
    if (currentUser) {
      const res = addCoachByEmail({
        userEmail: currentUser.email,
        coachEmail,
        coachName,
      });
      if (!res.ok) {
        return { ok: false, error: res.error };
      }
      setAllUsers(res.users);
      return { ok: true, existed: res.existed };
    }
    const res = addGuestCoachByEmail({ coachEmail, coachName });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    setGuestConnections(res.connections);
    return { ok: true, existed: res.existed };
  };

  const handleRemoveCoach = (coachEmail: string) => {
    if (currentUser) {
      const res = removeCoachByEmail(currentUser.email, coachEmail);
      if (!res) return;
      setAllUsers(res.users);
    } else {
      setGuestConnections(removeGuestCoachByEmail(coachEmail));
    }
  };

  const selectedDateObj = parseIsoDate(selectedDate);
  const mondayObj = getMondayOfWeek(selectedDateObj);
  const weekNumber = getIsoWeekNumber(selectedDateObj);

  const weekDays: DayRecord[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(mondayObj);
    d.setDate(mondayObj.getDate() + i);
    const iso = toIsoDate(d);
    const base = createCleanDayRecord(d, sports);
    const saved = daysMap[iso];
    weekDays.push(
      saved
        ? {
            ...base,
            ...saved,
            phases: { ...base.phases, ...(saved.phases || {}) },
            shooting: { ...base.shooting, ...(saved.shooting || {}) },
            hr: { ...base.hr, ...(saved.hr || {}) },
            sleep: {
              ...base.sleep,
              ...(saved.sleep || {}),
            } as DayRecord['sleep'],
            rpe: { ...base.rpe, ...(saved.rpe || {}) },
            indicators: { ...base.indicators, ...(saved.indicators || {}) },
            regeneration: { ...base.regeneration, ...(saved.regeneration || {}) },
            sportsZones: { ...base.sportsZones, ...(saved.sportsZones || {}) },
            dryShooting: { ...createEmptyDryShooting(), ...(saved.dryShooting || {}) },
            ssiZones: { ...createEmptySsiMap(), ...(saved.ssiZones || {}) },
            vnShots: { ...createEmptyVnMap(), ...(saved.vnShots || {}) },
            ntValue: Number(saved.ntValue) || 0,
            activities: Array.isArray(saved.activities) ? saved.activities : [],
          }
        : base
    );
  }

  const sundayObj = new Date(mondayObj);
  sundayObj.setDate(mondayObj.getDate() + 6);
  const dateRangeLabel = `${mondayObj.getDate()}. ${
    mondayObj.getMonth() + 1
  }. – ${sundayObj.getDate()}. ${sundayObj.getMonth() + 1}.`;

  const updateDay = (iso: string, updater: (day: DayRecord) => DayRecord) => {
    setDiaryState((prev) => {
      const existing =
        prev.daysMap[iso] || createCleanDayRecord(parseIsoDate(iso), prev.sports);
      return {
        ...prev,
        daysMap: {
          ...prev.daysMap,
          [iso]: updater(existing),
        },
      };
    });
  };

  const handleUpdatePhase = (
    date: string,
    phase: 'morning' | 'forenoon' | 'afternoon',
    value: string
  ) => {
    updateDay(date, (d) => ({ ...d, phases: { ...d.phases, [phase]: value } }));
  };

  const handleUpdateHrMorning = (date: string, value: number | '') => {
    updateDay(date, (d) => ({ ...d, hr: { ...d.hr, morning: value } }));
  };

  const handleUpdateSleep = (date: string, partialSleep: Partial<SleepRecord>) => {
    updateDay(date, (d) => {
      const prevSleep: SleepRecord = d.sleep || {
        hours: '',
        quality: 0,
        readiness: 0,
        soreness: '',
        note: '',
      };
      return {
        ...d,
        sleep: { ...prevSleep, ...partialSleep },
      };
    });
  };

  const handleUpdateTrainingRpe = (date: string, value: number | '') => {
    updateDay(date, (d) => ({
      ...d,
      rpe: { ...d.rpe, training: value },
    }));
  };

  const handleUpdateShootingBouts = (date: string, bouts: ShootingBout[]) => {
    updateDay(date, (d) => ({
      ...d,
      shootingBouts: bouts,
    }));
  };

  const handleLoadSampleShootingToday = () => {
    const todayIso = toIsoDate(new Date());
    updateDay(todayIso, (d) => ({
      ...d,
      shootingBouts: createSampleTodayShootingBouts(),
    }));
    setSelectedDate(todayIso);
  };

  const handleJumpToDay = (isoDate: string) => {
    setSelectedDate(isoDate);
    setActiveTab('skutecnost');
    setTimeout(() => {
      const el = document.getElementById(`day-card-${isoDate}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleUpdateIndicator = (
    date: string,
    field: 'dz' | 'jz' | 'sick' | 'race',
    value: boolean | number
  ) => {
    updateDay(date, (d) => ({
      ...d,
      indicators: { ...d.indicators, [field]: value },
    }));
  };

  const handleUpdateRegeneration = (
    date: string,
    field: 'activeMinutes' | 'passiveMinutes',
    value: number
  ) => {
    updateDay(date, (d) => ({
      ...d,
      regeneration: { ...d.regeneration, [field]: value },
    }));
  };

  const handleUpdateSportZone = (
    date: string,
    sportId: SportId,
    zoneId: IntensityZoneId,
    minutes: number
  ) => {
    updateDay(date, (d) => {
      const currentSportZones = d.sportsZones[sportId] || createEmptyZoneMap();
      return {
        ...d,
        sportsZones: {
          ...d.sportsZones,
          [sportId]: { ...currentSportZones, [zoneId]: minutes },
        },
      };
    });
  };

  const handleUpdateDryShooting = (
    date: string,
    field: 'proneMinutes' | 'standingMinutes',
    minutes: number
  ) => {
    updateDay(date, (d) => ({
      ...d,
      dryShooting: {
        ...createEmptyDryShooting(),
        ...(d.dryShooting || {}),
        [field]: minutes,
      },
    }));
  };

  const handleUpdateSsiZone = (
    date: string,
    zoneId: SsiZoneId,
    minutes: number
  ) => {
    updateDay(date, (d) => ({
      ...d,
      ssiZones: {
        ...createEmptySsiMap(),
        ...(d.ssiZones || {}),
        [zoneId]: minutes,
      },
    }));
  };

  const handleUpdateVnShots = (
    date: string,
    categoryId: VnCategoryId,
    shots: number
  ) => {
    updateDay(date, (d) => ({
      ...d,
      vnShots: {
        ...createEmptyVnMap(),
        ...(d.vnShots || {}),
        [categoryId]: shots,
      },
    }));
  };

  const handleUpdateNtValue = (date: string, value: number) => {
    updateDay(date, (d) => ({
      ...d,
      ntValue: value,
    }));
  };

  const handleAddSport = (name: string, shortName: string) => {
    const id = `sport-${Date.now()}`;
    const palette = ['#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6'];
    setDiaryState((prev) => {
      const accentColor = palette[prev.sports.length % palette.length];
      const newSport: SportConfig = {
        id,
        name,
        shortName,
        category: 'supplementary',
        unit: 'min',
        hasZones: true,
        accentColor,
      };
      return {
        ...prev,
        sports: [...prev.sports, newSport],
      };
    });
  };

  const handleSimulateImportActivity = (date: string) => {
    const newAct: SporttesterActivity = {
      id: `act-${Date.now()}`,
      device: 'Garmin',
      sportId: 'ski',
      sportLabel: 'Lyže',
      phase: 'Odpoledne',
      title: 'Odpolední trénink (Import FIT)',
      startTime: '16:00',
      durationMinutes: 65,
      distanceKm: 15.4,
      avgHr: 149,
      maxHr: 174,
      elevationGainM: 285,
      hrSeries: [116, 132, 144, 151, 158, 169, 174, 148, 153, 162, 146, 135, 122],
    };

    updateDay(date, (d) => {
      const currentSki = d.sportsZones.ski || createEmptyZoneMap();
      return {
        ...d,
        indicators: { ...d.indicators, dz: true, jz: d.indicators.jz + 1 },
        sportsZones: {
          ...d.sportsZones,
          ski: {
            ...currentSki,
            I1: currentSki.I1 + 25,
            I2: currentSki.I2 + 30,
            I3: currentSki.I3 + 10,
          },
        },
        activities: [...d.activities, newAct],
      };
    });
  };

  const shiftWeek = (deltaWeeks: number) => {
    const d = parseIsoDate(selectedDate);
    d.setDate(d.getDate() + deltaWeeks * 7);
    setSelectedDate(toIsoDate(d));
  };

  const weekIsoDates = weekDays.map((d) => d.date);
  const activeWeekLoadMinutes = getWeekTotalLoadMinutes(weekDays, sports);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      <Header
        weekDays={weekDays}
        sports={sports}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        onAddSport={handleAddSport}
        layoutMode={layoutMode}
        onChangeLayoutMode={setLayoutMode}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        currentUser={currentUser}
        userProfile={userProfile}
        resolvedAthletes={resolvedAthletes}
        resolvedCoaches={resolvedCoaches}
        viewedAthleteEmail={viewedAthleteEmail}
        weekIsoDates={weekIsoDates}
        activeWeekLoadMinutes={activeWeekLoadMinutes}
        onOpenAuthModal={(mode = 'login') => setAuthModalMode(mode)}
        onLogout={handleLogout}
        onDeleteAccount={handleDeleteAccount}
        onUpdateProfile={handleUpdateProfile}
        onSelectViewedAthlete={setViewedAthleteEmail}
        onAddAthlete={handleAddAthlete}
        onRemoveAthlete={handleRemoveAthlete}
        onAddCoach={handleAddCoach}
        onRemoveCoach={handleRemoveCoach}
      />

      <main className="flex-1 max-w-[1680px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10">
        {resolvedAthletes.length > 0 &&
          (activeTab === 'skutecnost' ||
            activeTab === 'analytika' ||
            activeTab === 'rtc') && (
            <CoachBar
              athletes={resolvedAthletes}
              viewedAthleteEmail={viewedAthleteEmail}
              weekIsoDates={weekIsoDates}
              activeWeekLoadMinutes={activeWeekLoadMinutes}
              onSelectViewedAthlete={setViewedAthleteEmail}
            />
          )}

        {activeTab === 'skutecnost' ? (
          <div
            className={`grid gap-6 items-start ${
              layoutMode === 'split'
                ? 'grid-cols-1 xl:grid-cols-12'
                : 'grid-cols-1'
            }`}
          >
            {(layoutMode === 'split' || layoutMode === 'daily-only') && (
              <div
                className={
                  layoutMode === 'split'
                    ? 'xl:col-span-5'
                    : 'w-full max-w-3xl mx-auto'
                }
              >
                <DailyLogColumn
                  days={weekDays}
                  daysMap={daysMap}
                  sports={sports}
                  selectedDate={selectedDate}
                  weekNumber={weekNumber}
                  dateRangeLabel={dateRangeLabel}
                  onSelectDay={setSelectedDate}
                  onPrevWeek={() => shiftWeek(-1)}
                  onNextWeek={() => shiftWeek(1)}
                  onUpdatePhase={handleUpdatePhase}
                  onUpdateHrMorning={handleUpdateHrMorning}
                  onUpdateSleep={handleUpdateSleep}
                  onUpdateTrainingRpe={handleUpdateTrainingRpe}
                  onUpdateShootingBouts={handleUpdateShootingBouts}
                  onUpdateIndicator={handleUpdateIndicator}
                  onUpdateRegeneration={handleUpdateRegeneration}
                  onUpdateSportZone={handleUpdateSportZone}
                  onSimulateImportActivity={handleSimulateImportActivity}
                  onOpenShootingTab={() => setActiveTab('strelba')}
                />
              </div>
            )}

            {(layoutMode === 'split' || layoutMode === 'matrix-only') && (
              <div
                className={
                  layoutMode === 'split'
                    ? 'xl:col-span-7 xl:sticky xl:top-16'
                    : 'w-full'
                }
              >
                <WeeklyMatrixColumn
                  days={weekDays}
                  sports={sports}
                  selectedDate={selectedDate}
                  hrZones={activeHrZones}
                  onSelectDay={setSelectedDate}
                  onUpdateIndicator={handleUpdateIndicator}
                  onUpdateRegeneration={handleUpdateRegeneration}
                  onUpdateSportZone={handleUpdateSportZone}
                  onUpdateDryShooting={handleUpdateDryShooting}
                  onUpdateSsiZone={handleUpdateSsiZone}
                  onUpdateVnShots={handleUpdateVnShots}
                  onUpdateNtValue={handleUpdateNtValue}
                />
              </div>
            )}
          </div>
        ) : activeTab === 'terminovka' ? (
          <TerminovkaView />
        ) : activeTab === 'analytika' ? (
          <SeasonAnalyticsView
            daysMap={daysMap}
            sports={sports}
            userProfile={
              activeOwnerAccount?.profile
                ? normalizeUserProfile(activeOwnerAccount.profile)
                : userProfile
            }
            hrZones={activeHrZones}
            onJumpToDay={handleJumpToDay}
            onOpenShootingTab={() => setActiveTab('strelba')}
            onOpenTerminovkaTab={() => setActiveTab('terminovka')}
          />
        ) : activeTab === 'rtc' ? (
          <RtcEvaluationView
            ownerEmail={activeOwnerEmail}
            daysMap={daysMap}
            sports={sports}
            userProfile={
              activeOwnerAccount?.profile
                ? normalizeUserProfile(activeOwnerAccount.profile)
                : userProfile
            }
            hrZones={activeHrZones}
            onJumpToDay={handleJumpToDay}
            onOpenTerminovkaTab={() => setActiveTab('terminovka')}
            onOpenAnalyticsTab={() => setActiveTab('analytika')}
          />
        ) : (
          <ShootingAnalyticsView
            daysMap={daysMap}
            weekDays={weekDays}
            selectedDate={selectedDate}
            onJumpToDay={handleJumpToDay}
            onLoadSampleToday={handleLoadSampleShootingToday}
          />
        )}
      </main>

      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          onClose={() => setAuthModalMode(null)}
          onAuthSuccess={handleAuthSuccess}
        />
      )}
    </div>
  );
}

export default App;
