import {
  getIsoWeekNumber,
  getMondayOfWeek,
  parseIsoDate,
  toIsoDate,
} from '../components/CalendarPicker';
import {
  createEmptyZoneMap,
  formatMinutesToHours,
  getDaySportTotalMinutes,
  getDayTotalLoadMinutes,
  getDayZoneTotalMinutes,
  INTENSITY_ZONES,
} from '../config/trainingConfig';
import {
  createDefaultPhases,
  getSeasonStartYear,
} from '../data/defaultTerminovka';
import { TrainingPhase } from '../types/terminovka';
import {
  DayRecord,
  IntensityZoneId,
  ShootingBout,
  SportConfig,
  ZoneMinutesMap,
} from '../types/training';
import {
  computeShootingSummary,
  isBoutFilled,
  normalizeShootingBouts,
} from './shootingUtils';

const STORAGE_KEY_PHASES = 'terminovka_biatlon_phases_v1';

export const SEASON_MONTH_ORDER = [3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2]; // Duben (3) .. Březen (2)

export const CZECH_MONTH_SHORT = [
  'Led',
  'Úno',
  'Bře',
  'Dub',
  'Kvě',
  'Čvn',
  'Čvc',
  'Srp',
  'Zář',
  'Říj',
  'Lis',
  'Pro',
];

export const CZECH_MONTH_FULL = [
  'Leden',
  'Únor',
  'Březen',
  'Duben',
  'Květen',
  'Červen',
  'Červenec',
  'Srpen',
  'Září',
  'Říjen',
  'Listopad',
  'Prosinec',
];

export interface SeasonBounds {
  startYear: number;
  label: string; // e.g. "2026/27"
  startIso: string; // YYYY-04-01
  endIso: string; // (YYYY+1)-03-31
  rangeText: string; // "1. 4. 2026 – 31. 3. 2027"
}

export function getSeasonBounds(startYear: number): SeasonBounds {
  const nextYear = startYear + 1;
  return {
    startYear,
    label: `${startYear}/${String(nextYear).slice(-2)}`,
    startIso: `${startYear}-04-01`,
    endIso: `${nextYear}-03-31`,
    rangeText: `1. 4. ${startYear} – 31. 3. ${nextYear}`,
  };
}

export function getSeasonStartYearForIso(isoDate: string): number {
  const d = parseIsoDate(isoDate);
  return getSeasonStartYear(d);
}

export function getAvailableSeasonYears(
  daysMap: Record<string, DayRecord>
): number[] {
  const currentStartYear = getSeasonStartYear(new Date());
  const set = new Set<number>([currentStartYear]);
  for (const iso of Object.keys(daysMap)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      set.add(getSeasonStartYearForIso(iso));
    }
  }
  return Array.from(set).sort((a, b) => b - a);
}

export function loadSeasonPhases(startYear: number): TrainingPhase[] {
  const refDate = new Date(startYear, 6, 1); // 1. červenec dané sezóny
  const defaults = createDefaultPhases(refDate);
  try {
    const saved = localStorage.getItem(STORAGE_KEY_PHASES);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const bounds = getSeasonBounds(startYear);
        const extendedEnd = `${startYear + 1}-04-30`;
        const matching = parsed.filter(
          (p: TrainingPhase) =>
            p &&
            typeof p.startDate === 'string' &&
            typeof p.endDate === 'string' &&
            p.startDate <= extendedEnd &&
            p.endDate >= bounds.startIso
        );
        if (matching.length > 0) {
          return [...matching].sort((a, b) =>
            a.startDate.localeCompare(b.startDate)
          );
        }
      }
    }
  } catch {}
  return defaults;
}

export interface MonthlyBucket {
  key: string; // YYYY-MM
  year: number;
  monthIndex: number; // 0..11
  shortLabel: string;
  fullLabel: string;
  totalMinutes: number;
  zoneMinutes: ZoneMinutesMap;
  sportMinutes: Record<string, number>;
  dzDays: number;
  jzUnits: number;
  raceDays: number;
  sickDays: number;
  activeRegenMinutes: number;
  passiveRegenMinutes: number;
  avgMorningHr: number | null;
  avgRpe: number | null;
  avgSleepHours: number | null;
  avgSleepQuality: number | null;
  avgReadiness: number | null;
  shootingBouts: number;
  shootingShots: number;
  shootingHits: number;
  shootingAccuracyPct: number | null;
  proneAccuracyPct: number | null;
  standingAccuracyPct: number | null;
}

export interface WeeklyBucket {
  mondayIso: string;
  weekNumber: number;
  label: string; // T14
  rangeLabel: string; // 6. 4. – 12. 4.
  totalMinutes: number;
  zoneMinutes: ZoneMinutesMap;
  sportMinutes: Record<string, number>;
  dzDays: number;
  jzUnits: number;
  raceDays: number;
  sickDays: number;
  shootingShots: number;
  shootingAccuracyPct: number | null;
}

export interface PhaseAnalyticsRow {
  phase: TrainingPhase;
  totalMinutes: number;
  weeksCount: number;
  avgWeeklyMinutes: number;
  dzDays: number;
  jzUnits: number;
  raceDays: number;
  sickDays: number;
  lowPct: number; // VOL + I1 + I2
  midPct: number; // I3 + I4
  highPct: number; // I5 + I5+ + I6
  shootingShots: number;
  shootingAccuracyPct: number | null;
}

export interface HeatmapDayCell {
  iso: string;
  dateShort: string;
  monthIndex: number;
  dayOfWeek: number; // 0 = Po .. 6 = Ne
  totalMinutes: number;
  dz: boolean;
  jz: number;
  race: boolean;
  sick: boolean;
  rpe: number | null;
  shootingShots: number;
  shootingAccuracyPct: number | null;
  inSeason: boolean;
}

export interface SeasonHighlights {
  biggestWeek: {
    mondayIso: string;
    weekNumber: number;
    rangeLabel: string;
    totalMinutes: number;
  } | null;
  biggestDay: {
    iso: string;
    dateShort: string;
    totalMinutes: number;
  } | null;
  longestStreakDays: number;
  bestShootingDay: {
    iso: string;
    dateShort: string;
    bouts: number;
    shots: number;
    accuracyPct: number;
  } | null;
}

export interface SportSeasonStat {
  sport: SportConfig;
  totalMinutes: number;
  sharePct: number;
  activeDays: number;
  topZoneId: IntensityZoneId | null;
  zoneMinutes: ZoneMinutesMap;
}

export interface SeasonAnalyticsData {
  bounds: SeasonBounds;
  isAllTime: boolean;
  recordedDaysCount: number;
  activeTrainingDays: number; // days with load > 0 or dz
  totalLoadMinutes: number;
  activeWeeksCount: number;
  avgWeeklyMinutes: number;
  avgSessionMinutes: number;
  dzDays: number;
  jzUnits: number;
  raceDays: number;
  sickDays: number;
  activeRegenMinutes: number;
  passiveRegenMinutes: number;
  zoneMinutes: ZoneMinutesMap;
  lowIntensityMinutes: number; // VOL + I1 + I2
  midIntensityMinutes: number; // I3 + I4
  highIntensityMinutes: number; // I5 + I5+ + I6
  lowIntensityPct: number;
  midIntensityPct: number;
  highIntensityPct: number;
  sportStats: SportSeasonStat[];
  monthly: MonthlyBucket[];
  weekly: WeeklyBucket[];
  phases: PhaseAnalyticsRow[];
  heatmapWeeks: HeatmapDayCell[][];
  avgMorningHr: number | null;
  minMorningHr: number | null;
  maxMorningHr: number | null;
  avgRpe: number | null;
  avgSleepHours: number | null;
  avgSleepQuality: number | null;
  avgReadiness: number | null;
  shooting: {
    bouts: number;
    shots: number;
    hits: number;
    misses: number;
    cleanBouts: number;
    accuracyPct: number | null;
    proneAccuracyPct: number | null;
    standingAccuracyPct: number | null;
    proneBouts: number;
    standingBouts: number;
    avgFirstShotSec: number | null;
    avgLastShotSec: number | null;
  };
  highlights: SeasonHighlights;
}

function getEffectiveRpe(day: DayRecord): number | null {
  const candidates = [
    day.rpe?.training,
    day.rpe?.afternoon,
    day.rpe?.forenoon,
  ];
  for (const c of candidates) {
    const n = Number(c);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

function avgOrNull(values: number[], decimals = 1): number | null {
  if (values.length === 0) return null;
  const factor = Math.pow(10, decimals);
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * factor) / factor;
}

function getDayMinutesForFilter(
  day: DayRecord,
  sports: SportConfig[],
  sportFilterId: string
): number {
  if (sportFilterId === 'all') {
    return getDayTotalLoadMinutes(day, sports);
  }
  return getDaySportTotalMinutes(day, sportFilterId);
}

function getDayZoneMinutesForFilter(
  day: DayRecord,
  zoneId: IntensityZoneId,
  sports: SportConfig[],
  sportFilterId: string
): number {
  if (sportFilterId === 'all') {
    return getDayZoneTotalMinutes(day, zoneId, sports);
  }
  return Number(day.sportsZones?.[sportFilterId]?.[zoneId]) || 0;
}

function hasAnyDayActivity(day: DayRecord, sports: SportConfig[]): boolean {
  if (getDayTotalLoadMinutes(day, sports) > 0) return true;
  if (
    day.indicators?.dz ||
    (Number(day.indicators?.jz) || 0) > 0 ||
    day.indicators?.race ||
    day.indicators?.sick
  ) {
    return true;
  }
  if (
    (Number(day.regeneration?.activeMinutes) || 0) > 0 ||
    (Number(day.regeneration?.passiveMinutes) || 0) > 0
  ) {
    return true;
  }
  if (Number(day.hr?.morning) > 0) return true;
  if (day.sleep && (day.sleep.hours !== '' || day.sleep.quality > 0 || day.sleep.readiness > 0)) {
    return true;
  }
  if (getEffectiveRpe(day) !== null) return true;
  if (normalizeShootingBouts(day.shootingBouts).some(isBoutFilled)) return true;
  return false;
}

export function computeSeasonAnalytics(params: {
  daysMap: Record<string, DayRecord>;
  sports: SportConfig[];
  seasonStartYear: number;
  scope: 'season' | 'all';
  sportFilterId: string; // 'all' or sportId
  phases?: TrainingPhase[];
}): SeasonAnalyticsData {
  const { daysMap, sports, seasonStartYear, scope, sportFilterId } = params;
  const bounds = getSeasonBounds(seasonStartYear);
  const isAllTime = scope === 'all';

  const allEntries = Object.values(daysMap)
    .filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  const scopedDays = allEntries.filter((day) => {
    if (!hasAnyDayActivity(day, sports)) return false;
    if (isAllTime) return true;
    return day.date >= bounds.startIso && day.date <= bounds.endIso;
  });

  // 1. Měsíční sloty (pro sezónu vždy 12 měsíců Dub -> Bře; pro Vše dynamicky dle dat nebo 12 měsíců)
  const monthlyMap = new Map<
    string,
    {
      year: number;
      monthIndex: number;
      days: DayRecord[];
    }
  >();

  if (!isAllTime) {
    for (const mIdx of SEASON_MONTH_ORDER) {
      const yr = mIdx >= 3 ? seasonStartYear : seasonStartYear + 1;
      const key = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
      monthlyMap.set(key, { year: yr, monthIndex: mIdx, days: [] });
    }
  }

  for (const day of scopedDays) {
    const key = day.date.slice(0, 7);
    if (!monthlyMap.has(key)) {
      const [yStr, mStr] = key.split('-');
      monthlyMap.set(key, {
        year: Number(yStr),
        monthIndex: Number(mStr) - 1,
        days: [],
      });
    }
    monthlyMap.get(key)!.days.push(day);
  }

  if (isAllTime && monthlyMap.size === 0) {
    for (const mIdx of SEASON_MONTH_ORDER) {
      const yr = mIdx >= 3 ? seasonStartYear : seasonStartYear + 1;
      const key = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
      monthlyMap.set(key, { year: yr, monthIndex: mIdx, days: [] });
    }
  }

  const orderedMonthEntries = isAllTime
    ? Array.from(monthlyMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))
    : Array.from(monthlyMap.entries());

  const monthly: MonthlyBucket[] = orderedMonthEntries.map(([key, item]) => {
    const zoneMinutes = createEmptyZoneMap();
    const sportMinutes: Record<string, number> = {};
    sports.forEach((s) => {
      sportMinutes[s.id] = 0;
    });

    let totalMinutes = 0;
    let dzDays = 0;
    let jzUnits = 0;
    let raceDays = 0;
    let sickDays = 0;
    let activeRegenMinutes = 0;
    let passiveRegenMinutes = 0;
    const hrVals: number[] = [];
    const rpeVals: number[] = [];
    const sleepH: number[] = [];
    const sleepQ: number[] = [];
    const readinessVals: number[] = [];
    const monthBouts: ShootingBout[] = [];

    for (const day of item.days) {
      const dayMin = getDayMinutesForFilter(day, sports, sportFilterId);
      totalMinutes += dayMin;

      for (const z of INTENSITY_ZONES) {
        zoneMinutes[z.id] += getDayZoneMinutesForFilter(
          day,
          z.id,
          sports,
          sportFilterId
        );
      }

      for (const s of sports) {
        if (sportFilterId !== 'all' && s.id !== sportFilterId) continue;
        sportMinutes[s.id] = (sportMinutes[s.id] || 0) + getDaySportTotalMinutes(day, s.id);
      }

      if (day.indicators?.dz || dayMin > 0) dzDays += 1;
      jzUnits += Number(day.indicators?.jz) || 0;
      if (day.indicators?.race) raceDays += 1;
      if (day.indicators?.sick) sickDays += 1;
      activeRegenMinutes += Number(day.regeneration?.activeMinutes) || 0;
      passiveRegenMinutes += Number(day.regeneration?.passiveMinutes) || 0;

      const hrM = Number(day.hr?.morning);
      if (Number.isFinite(hrM) && hrM > 25 && hrM < 220) hrVals.push(hrM);

      const rpe = getEffectiveRpe(day);
      if (rpe !== null) rpeVals.push(rpe);

      const sh = Number(day.sleep?.hours);
      if (day.sleep?.hours !== '' && Number.isFinite(sh) && sh > 0) sleepH.push(sh);
      if (day.sleep?.quality && day.sleep.quality > 0) sleepQ.push(day.sleep.quality);
      if (day.sleep?.readiness && day.sleep.readiness > 0) {
        readinessVals.push(day.sleep.readiness);
      }

      const filledBouts = normalizeShootingBouts(day.shootingBouts).filter(isBoutFilled);
      if (filledBouts.length > 0) monthBouts.push(...filledBouts);
    }

    const shootSum = computeShootingSummary(monthBouts);

    return {
      key,
      year: item.year,
      monthIndex: item.monthIndex,
      shortLabel: CZECH_MONTH_SHORT[item.monthIndex],
      fullLabel: `${CZECH_MONTH_FULL[item.monthIndex]} ${item.year}`,
      totalMinutes,
      zoneMinutes,
      sportMinutes,
      dzDays,
      jzUnits,
      raceDays,
      sickDays,
      activeRegenMinutes,
      passiveRegenMinutes,
      avgMorningHr: avgOrNull(hrVals, 0),
      avgRpe: avgOrNull(rpeVals, 1),
      avgSleepHours: avgOrNull(sleepH, 1),
      avgSleepQuality: avgOrNull(sleepQ, 1),
      avgReadiness: avgOrNull(readinessVals, 1),
      shootingBouts: shootSum.total.bouts,
      shootingShots: shootSum.total.shots,
      shootingHits: shootSum.total.hits,
      shootingAccuracyPct: shootSum.total.accuracyPct,
      proneAccuracyPct: shootSum.prone.accuracyPct,
      standingAccuracyPct: shootSum.standing.accuracyPct,
    };
  });

  // 2. Týdenní agregace
  const weekMap = new Map<string, DayRecord[]>();
  for (const day of scopedDays) {
    const mon = getMondayOfWeek(parseIsoDate(day.date));
    const monIso = toIsoDate(mon);
    if (!weekMap.has(monIso)) weekMap.set(monIso, []);
    weekMap.get(monIso)!.push(day);
  }

  const weekly: WeeklyBucket[] = Array.from(weekMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([mondayIso, wDays]) => {
      const monObj = parseIsoDate(mondayIso);
      const sunObj = new Date(monObj);
      sunObj.setDate(monObj.getDate() + 6);
      const weekNumber = getIsoWeekNumber(monObj);
      const rangeLabel = `${monObj.getDate()}. ${monObj.getMonth() + 1}. – ${sunObj.getDate()}. ${sunObj.getMonth() + 1}.`;

      const zoneMinutes = createEmptyZoneMap();
      const sportMinutes: Record<string, number> = {};
      sports.forEach((s) => {
        sportMinutes[s.id] = 0;
      });

      let totalMinutes = 0;
      let dzDays = 0;
      let jzUnits = 0;
      let raceDays = 0;
      let sickDays = 0;
      const bouts: ShootingBout[] = [];

      for (const day of wDays) {
        const dm = getDayMinutesForFilter(day, sports, sportFilterId);
        totalMinutes += dm;
        for (const z of INTENSITY_ZONES) {
          zoneMinutes[z.id] += getDayZoneMinutesForFilter(
            day,
            z.id,
            sports,
            sportFilterId
          );
        }
        for (const s of sports) {
          if (sportFilterId !== 'all' && s.id !== sportFilterId) continue;
          sportMinutes[s.id] = (sportMinutes[s.id] || 0) + getDaySportTotalMinutes(day, s.id);
        }
        if (day.indicators?.dz || dm > 0) dzDays += 1;
        jzUnits += Number(day.indicators?.jz) || 0;
        if (day.indicators?.race) raceDays += 1;
        if (day.indicators?.sick) sickDays += 1;
        bouts.push(...normalizeShootingBouts(day.shootingBouts).filter(isBoutFilled));
      }

      const shootSum = computeShootingSummary(bouts);
      return {
        mondayIso,
        weekNumber,
        label: `T${weekNumber}`,
        rangeLabel,
        totalMinutes,
        zoneMinutes,
        sportMinutes,
        dzDays,
        jzUnits,
        raceDays,
        sickDays,
        shootingShots: shootSum.total.shots,
        shootingAccuracyPct: shootSum.total.accuracyPct,
      };
    });

  // 3. Celkové sezónní součty
  const zoneMinutes = createEmptyZoneMap();
  let totalLoadMinutes = 0;
  let dzDays = 0;
  let jzUnits = 0;
  let raceDays = 0;
  let sickDays = 0;
  let activeRegenMinutes = 0;
  let passiveRegenMinutes = 0;
  let activeTrainingDays = 0;

  const allHrVals: number[] = [];
  const allRpeVals: number[] = [];
  const allSleepH: number[] = [];
  const allSleepQ: number[] = [];
  const allReadiness: number[] = [];
  const allBouts: ShootingBout[] = [];

  const sportTotalsMap = new Map<
    string,
    { minutes: number; activeDays: number; zoneMinutes: ZoneMinutesMap }
  >();
  for (const s of sports) {
    sportTotalsMap.set(s.id, {
      minutes: 0,
      activeDays: 0,
      zoneMinutes: createEmptyZoneMap(),
    });
  }

  let biggestDay: SeasonHighlights['biggestDay'] = null;
  let bestShootingDay: SeasonHighlights['bestShootingDay'] = null;
  const trainingDayIsos: string[] = [];

  for (const day of scopedDays) {
    const dayMin = getDayMinutesForFilter(day, sports, sportFilterId);
    totalLoadMinutes += dayMin;

    for (const z of INTENSITY_ZONES) {
      zoneMinutes[z.id] += getDayZoneMinutesForFilter(
        day,
        z.id,
        sports,
        sportFilterId
      );
    }

    for (const s of sports) {
      const sm = getDaySportTotalMinutes(day, s.id);
      const entry = sportTotalsMap.get(s.id)!;
      entry.minutes += sm;
      if (sm > 0) entry.activeDays += 1;
      for (const z of INTENSITY_ZONES) {
        entry.zoneMinutes[z.id] += Number(day.sportsZones?.[s.id]?.[z.id]) || 0;
      }
    }

    const isTrainingDay = Boolean(day.indicators?.dz) || dayMin > 0;
    if (isTrainingDay) {
      dzDays += 1;
      activeTrainingDays += 1;
      trainingDayIsos.push(day.date);
    }
    jzUnits += Number(day.indicators?.jz) || 0;
    if (day.indicators?.race) raceDays += 1;
    if (day.indicators?.sick) sickDays += 1;
    activeRegenMinutes += Number(day.regeneration?.activeMinutes) || 0;
    passiveRegenMinutes += Number(day.regeneration?.passiveMinutes) || 0;

    if (dayMin > 0 && (!biggestDay || dayMin > biggestDay.totalMinutes)) {
      const dObj = parseIsoDate(day.date);
      biggestDay = {
        iso: day.date,
        dateShort: `${dObj.getDate()}. ${dObj.getMonth() + 1}. ${dObj.getFullYear()}`,
        totalMinutes: dayMin,
      };
    }

    const hrM = Number(day.hr?.morning);
    if (Number.isFinite(hrM) && hrM > 25 && hrM < 220) allHrVals.push(hrM);
    const rpe = getEffectiveRpe(day);
    if (rpe !== null) allRpeVals.push(rpe);
    const sh = Number(day.sleep?.hours);
    if (day.sleep?.hours !== '' && Number.isFinite(sh) && sh > 0) allSleepH.push(sh);
    if (day.sleep?.quality && day.sleep.quality > 0) allSleepQ.push(day.sleep.quality);
    if (day.sleep?.readiness && day.sleep.readiness > 0) {
      allReadiness.push(day.sleep.readiness);
    }

    const filledBouts = normalizeShootingBouts(day.shootingBouts).filter(isBoutFilled);
    if (filledBouts.length > 0) {
      allBouts.push(...filledBouts);
      const dayShoot = computeShootingSummary(filledBouts);
      if (
        dayShoot.total.bouts >= 2 &&
        dayShoot.total.accuracyPct !== null &&
        (!bestShootingDay ||
          dayShoot.total.accuracyPct > bestShootingDay.accuracyPct ||
          (dayShoot.total.accuracyPct === bestShootingDay.accuracyPct &&
            dayShoot.total.shots > bestShootingDay.shots))
      ) {
        const dObj = parseIsoDate(day.date);
        bestShootingDay = {
          iso: day.date,
          dateShort: `${dObj.getDate()}. ${dObj.getMonth() + 1}. ${dObj.getFullYear()}`,
          bouts: dayShoot.total.bouts,
          shots: dayShoot.total.shots,
          accuracyPct: dayShoot.total.accuracyPct,
        };
      }
    }
  }

  // Nejdelší série tréninkových dnů v řadě
  let longestStreakDays = 0;
  if (trainingDayIsos.length > 0) {
    const uniqueSorted = Array.from(new Set(trainingDayIsos)).sort();
    let currentStreak = 1;
    longestStreakDays = 1;
    for (let i = 1; i < uniqueSorted.length; i++) {
      const prev = parseIsoDate(uniqueSorted[i - 1]);
      const curr = parseIsoDate(uniqueSorted[i]);
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
      if (diffDays === 1) {
        currentStreak += 1;
        if (currentStreak > longestStreakDays) longestStreakDays = currentStreak;
      } else {
        currentStreak = 1;
      }
    }
  }

  const weeksWithLoad = weekly.filter((w) => w.totalMinutes > 0);
  const activeWeeksCount = weeksWithLoad.length;
  const avgWeeklyMinutes =
    activeWeeksCount > 0 ? Math.round(totalLoadMinutes / activeWeeksCount) : 0;
  const avgSessionMinutes =
    jzUnits > 0
      ? Math.round(totalLoadMinutes / jzUnits)
      : activeTrainingDays > 0
      ? Math.round(totalLoadMinutes / activeTrainingDays)
      : 0;

  let biggestWeek: SeasonHighlights['biggestWeek'] = null;
  for (const w of weeksWithLoad) {
    if (!biggestWeek || w.totalMinutes > biggestWeek.totalMinutes) {
      biggestWeek = {
        mondayIso: w.mondayIso,
        weekNumber: w.weekNumber,
        rangeLabel: w.rangeLabel,
        totalMinutes: w.totalMinutes,
      };
    }
  }

  // Polarizace: Nízká (VOL, I1, I2), Střední (I3, I4), Vysoká (I5, I5+, I6)
  const lowIntensityMinutes =
    zoneMinutes.VOLNA + zoneMinutes.I1 + zoneMinutes.I2;
  const midIntensityMinutes = zoneMinutes.I3 + zoneMinutes.I4;
  const highIntensityMinutes =
    zoneMinutes.I5 + zoneMinutes['I5+'] + zoneMinutes.I6;
  const lowIntensityPct =
    totalLoadMinutes > 0
      ? Math.round((lowIntensityMinutes / totalLoadMinutes) * 1000) / 10
      : 0;
  const midIntensityPct =
    totalLoadMinutes > 0
      ? Math.round((midIntensityMinutes / totalLoadMinutes) * 1000) / 10
      : 0;
  const highIntensityPct =
    totalLoadMinutes > 0
      ? Math.round((highIntensityMinutes / totalLoadMinutes) * 1000) / 10
      : 0;

  // Rozdělení podle sportů (vždy za všechny sporty pro přehled podílů)
  const allSportsTotalMin = Array.from(sportTotalsMap.values()).reduce(
    (s, x) => s + x.minutes,
    0
  );
  const sportStats: SportSeasonStat[] = sports
    .map((sport) => {
      const entry = sportTotalsMap.get(sport.id)!;
      let topZoneId: IntensityZoneId | null = null;
      let topZoneVal = 0;
      for (const z of INTENSITY_ZONES) {
        if (entry.zoneMinutes[z.id] > topZoneVal) {
          topZoneVal = entry.zoneMinutes[z.id];
          topZoneId = z.id;
        }
      }
      return {
        sport,
        totalMinutes: entry.minutes,
        sharePct:
          allSportsTotalMin > 0
            ? Math.round((entry.minutes / allSportsTotalMin) * 1000) / 10
            : 0,
        activeDays: entry.activeDays,
        topZoneId,
        zoneMinutes: entry.zoneMinutes,
      };
    })
    .sort((a, b) => b.totalMinutes - a.totalMinutes);

  // 4. Fáze sezóny (z Termínovky)
  const seasonPhases = params.phases || loadSeasonPhases(seasonStartYear);
  const phases: PhaseAnalyticsRow[] = seasonPhases.map((phase) => {
    const pDays = scopedDays.filter(
      (d) => d.date >= phase.startDate && d.date <= phase.endDate
    );
    const startObj = parseIsoDate(phase.startDate);
    const endObj = parseIsoDate(phase.endDate);
    const spanDays = Math.max(
      1,
      Math.round((endObj.getTime() - startObj.getTime()) / 86400000) + 1
    );
    const weeksCount = Math.max(1, Math.round((spanDays / 7) * 10) / 10);

    let totalMinutes = 0;
    let pLow = 0;
    let pMid = 0;
    let pHigh = 0;
    let pDz = 0;
    let pJz = 0;
    let pRace = 0;
    let pSick = 0;
    const pBouts: ShootingBout[] = [];

    for (const d of pDays) {
      const dm = getDayMinutesForFilter(d, sports, sportFilterId);
      totalMinutes += dm;
      pLow +=
        getDayZoneMinutesForFilter(d, 'VOLNA', sports, sportFilterId) +
        getDayZoneMinutesForFilter(d, 'I1', sports, sportFilterId) +
        getDayZoneMinutesForFilter(d, 'I2', sports, sportFilterId);
      pMid +=
        getDayZoneMinutesForFilter(d, 'I3', sports, sportFilterId) +
        getDayZoneMinutesForFilter(d, 'I4', sports, sportFilterId);
      pHigh +=
        getDayZoneMinutesForFilter(d, 'I5', sports, sportFilterId) +
        getDayZoneMinutesForFilter(d, 'I5+', sports, sportFilterId) +
        getDayZoneMinutesForFilter(d, 'I6', sports, sportFilterId);

      if (d.indicators?.dz || dm > 0) pDz += 1;
      pJz += Number(d.indicators?.jz) || 0;
      if (d.indicators?.race) pRace += 1;
      if (d.indicators?.sick) pSick += 1;
      pBouts.push(...normalizeShootingBouts(d.shootingBouts).filter(isBoutFilled));
    }

    const shoot = computeShootingSummary(pBouts);
    const activePhaseWeeks = new Set(
      pDays
        .filter((d) => getDayMinutesForFilter(d, sports, sportFilterId) > 0)
        .map((d) => toIsoDate(getMondayOfWeek(parseIsoDate(d.date))))
    ).size;

    return {
      phase,
      totalMinutes,
      weeksCount,
      avgWeeklyMinutes:
        activePhaseWeeks > 0 ? Math.round(totalMinutes / activePhaseWeeks) : 0,
      dzDays: pDz,
      jzUnits: pJz,
      raceDays: pRace,
      sickDays: pSick,
      lowPct: totalMinutes > 0 ? Math.round((pLow / totalMinutes) * 100) : 0,
      midPct: totalMinutes > 0 ? Math.round((pMid / totalMinutes) * 100) : 0,
      highPct: totalMinutes > 0 ? Math.round((pHigh / totalMinutes) * 100) : 0,
      shootingShots: shoot.total.shots,
      shootingAccuracyPct: shoot.total.accuracyPct,
    };
  });

  // 5. Roční teplotní mapa (Dub -> Bře vybrané sezóny)
  const heatmapStart = getMondayOfWeek(parseIsoDate(bounds.startIso));
  const seasonEndObj = parseIsoDate(bounds.endIso);
  const heatmapWeeks: HeatmapDayCell[][] = [];
  const cursor = new Date(heatmapStart);
  while (cursor <= seasonEndObj) {
    const col: HeatmapDayCell[] = [];
    for (let dow = 0; dow < 7; dow++) {
      const iso = toIsoDate(cursor);
      const inSeason = iso >= bounds.startIso && iso <= bounds.endIso;
      const rec = daysMap[iso];
      const totalMinutes =
        rec && inSeason ? getDayMinutesForFilter(rec, sports, sportFilterId) : 0;
      const bouts =
        rec && inSeason
          ? normalizeShootingBouts(rec.shootingBouts).filter(isBoutFilled)
          : [];
      const shootSum = bouts.length > 0 ? computeShootingSummary(bouts) : null;

      col.push({
        iso,
        dateShort: `${cursor.getDate()}. ${cursor.getMonth() + 1}. ${cursor.getFullYear()}`,
        monthIndex: cursor.getMonth(),
        dayOfWeek: dow,
        totalMinutes,
        dz: Boolean(rec && inSeason && (rec.indicators?.dz || totalMinutes > 0)),
        jz: rec && inSeason ? Number(rec.indicators?.jz) || 0 : 0,
        race: Boolean(rec && inSeason && rec.indicators?.race),
        sick: Boolean(rec && inSeason && rec.indicators?.sick),
        rpe: rec && inSeason ? getEffectiveRpe(rec) : null,
        shootingShots: shootSum ? shootSum.total.shots : 0,
        shootingAccuracyPct: shootSum ? shootSum.total.accuracyPct : null,
        inSeason,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    heatmapWeeks.push(col);
  }

  // 6. Střelecký souhrn sezóny
  const shootingSum = computeShootingSummary(allBouts);

  return {
    bounds,
    isAllTime,
    recordedDaysCount: scopedDays.length,
    activeTrainingDays,
    totalLoadMinutes,
    activeWeeksCount,
    avgWeeklyMinutes,
    avgSessionMinutes,
    dzDays,
    jzUnits,
    raceDays,
    sickDays,
    activeRegenMinutes,
    passiveRegenMinutes,
    zoneMinutes,
    lowIntensityMinutes,
    midIntensityMinutes,
    highIntensityMinutes,
    lowIntensityPct,
    midIntensityPct,
    highIntensityPct,
    sportStats,
    monthly,
    weekly,
    phases,
    heatmapWeeks,
    avgMorningHr: avgOrNull(allHrVals, 0),
    minMorningHr: allHrVals.length > 0 ? Math.min(...allHrVals) : null,
    maxMorningHr: allHrVals.length > 0 ? Math.max(...allHrVals) : null,
    avgRpe: avgOrNull(allRpeVals, 1),
    avgSleepHours: avgOrNull(allSleepH, 1),
    avgSleepQuality: avgOrNull(allSleepQ, 1),
    avgReadiness: avgOrNull(allReadiness, 1),
    shooting: {
      bouts: shootingSum.total.bouts,
      shots: shootingSum.total.shots,
      hits: shootingSum.total.hits,
      misses: shootingSum.total.misses,
      cleanBouts: shootingSum.total.cleanBouts,
      accuracyPct: shootingSum.total.accuracyPct,
      proneAccuracyPct: shootingSum.prone.accuracyPct,
      standingAccuracyPct: shootingSum.standing.accuracyPct,
      proneBouts: shootingSum.prone.bouts,
      standingBouts: shootingSum.standing.bouts,
      avgFirstShotSec: shootingSum.total.avgFirstShotSec,
      avgLastShotSec: shootingSum.total.avgLastShotSec,
    },
    highlights: {
      biggestWeek,
      biggestDay,
      longestStreakDays,
      bestShootingDay,
    },
  };
}

/**
 * Generátor realistické ukázkové biatlonové sezóny (pouze v paměti pro náhled,
 * nezasahuje do skutečných dat uživatele v localStorage).
 */
export function buildDemoSeasonData(seasonStartYear: number): {
  daysMap: Record<string, DayRecord>;
  sports: SportConfig[];
} {
  const demoSports: SportConfig[] = [
    {
      id: 'run',
      name: 'BĚH',
      shortName: 'Běh',
      category: 'endurance',
      unit: 'min',
      hasZones: true,
      accentColor: '#0ea5e9',
    },
    {
      id: 'rollerski',
      name: 'KOLEČKOVÉ LYŽE',
      shortName: 'KL',
      category: 'specific',
      unit: 'min',
      hasZones: true,
      accentColor: '#f59e0b',
    },
    {
      id: 'ski',
      name: 'LYŽE',
      shortName: 'Lyže',
      category: 'specific',
      unit: 'min',
      hasZones: true,
      accentColor: '#7c6df2',
    },
    {
      id: 'strength',
      name: 'SÍLA / KOMP.',
      shortName: 'Síla',
      category: 'supplementary',
      unit: 'min',
      hasZones: true,
      accentColor: '#10b981',
    },
  ];

  // Deterministický PRNG
  let seed = seasonStartYear * 9301 + 49297;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const bounds = getSeasonBounds(seasonStartYear);
  const start = parseIsoDate(bounds.startIso);
  const end = parseIsoDate(bounds.endIso);
  const todayIso = toIsoDate(new Date());
  const daysMap: Record<string, DayRecord> = {};

  const DAY_SHORT = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];
  const DAY_FULL = ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'];

  // Typické měsíční zatížení biatlonisty (násobitel objemu a intenzity)
  const monthProfile: Record<
    number,
    { loadMult: number; highShare: number; primarySport: string; secondarySport: string; shootProb: number }
  > = {
    3: { loadMult: 0.55, highShare: 0.05, primarySport: 'run', secondarySport: 'strength', shootProb: 0.2 }, // Duben - přechod
    4: { loadMult: 0.9, highShare: 0.08, primarySport: 'run', secondarySport: 'rollerski', shootProb: 0.45 }, // Květen
    5: { loadMult: 1.05, highShare: 0.1, primarySport: 'rollerski', secondarySport: 'run', shootProb: 0.55 }, // Červen
    6: { loadMult: 1.2, highShare: 0.13, primarySport: 'rollerski', secondarySport: 'run', shootProb: 0.6 }, // Červenec
    7: { loadMult: 1.25, highShare: 0.16, primarySport: 'rollerski', secondarySport: 'run', shootProb: 0.65 }, // Srpen
    8: { loadMult: 1.1, highShare: 0.18, primarySport: 'rollerski', secondarySport: 'run', shootProb: 0.65 }, // Září
    9: { loadMult: 1.15, highShare: 0.16, primarySport: 'rollerski', secondarySport: 'ski', shootProb: 0.65 }, // Říjen
    10: { loadMult: 1.25, highShare: 0.15, primarySport: 'ski', secondarySport: 'strength', shootProb: 0.7 }, // Listopad - ledovec
    11: { loadMult: 1.0, highShare: 0.22, primarySport: 'ski', secondarySport: 'run', shootProb: 0.75 }, // Prosinec - start závodů
    0: { loadMult: 0.95, highShare: 0.25, primarySport: 'ski', secondarySport: 'strength', shootProb: 0.8 }, // Leden
    1: { loadMult: 0.92, highShare: 0.26, primarySport: 'ski', secondarySport: 'run', shootProb: 0.8 }, // Únor
    2: { loadMult: 0.8, highShare: 0.22, primarySport: 'ski', secondarySport: 'run', shootProb: 0.7 }, // Březen - vrchol
  };

  const cur = new Date(start);
  let dayIdx = 0;
  while (cur <= end) {
    const iso = toIsoDate(cur);
    // Pokud jde o budoucí dny v aktuální sezóně, necháme ukázku jen do dneška (nebo celou pokud je sezóna v minulosti/budoucnosti)
    const capFuture = bounds.startIso <= todayIso && todayIso <= bounds.endIso;
    if (capFuture && iso > todayIso) {
      break;
    }

    const dow = cur.getDay(); // 0=Ne, 1=Po
    const mIdx = cur.getMonth();
    const prof = monthProfile[mIdx];

    // Občasná krátká nemoc (např. 4 dny v říjnu nebo lednu)
    const isSick =
      (mIdx === 9 && cur.getDate() >= 21 && cur.getDate() <= 23) ||
      (mIdx === 0 && cur.getDate() >= 19 && cur.getDate() <= 21);

    // Pondělí bývá volnější / regenerační
    const isRestDay = !isSick && dow === 1 && rand() < 0.72;
    const isRace =
      !isSick &&
      (dow === 6 || dow === 0) &&
      (mIdx === 5 || mIdx === 7 || mIdx === 8 || mIdx === 11 || mIdx === 0 || mIdx === 1 || mIdx === 2) &&
      rand() < 0.26;

    const sportsZones: Record<string, ZoneMinutesMap> = {};
    demoSports.forEach((s) => {
      sportsZones[s.id] = createEmptyZoneMap();
    });

    let totalMin = 0;
    let jz = 0;

    if (!isSick && !isRestDay) {
      const baseMin = isRace
        ? 65 + Math.round(rand() * 30)
        : Math.round((75 + rand() * 75) * prof.loadMult);
      totalMin = Math.max(35, Math.round(baseMin / 5) * 5);
      jz = totalMin >= 115 ? 2 : 1;

      const highMin = Math.round(
        totalMin * (isRace ? 0.34 : prof.highShare * (0.7 + rand() * 0.6))
      );
      const midMin = Math.round(totalMin * (isRace ? 0.24 : 0.14 + rand() * 0.1));
      const lowMin = Math.max(15, totalMin - highMin - midMin);

      const primary = prof.primarySport;
      const secondary = prof.secondarySport;
      const splitSec = jz === 2 && rand() < 0.7;

      const pLow = splitSec ? Math.round(lowMin * 0.65) : lowMin;
      const sLow = lowMin - pLow;

      sportsZones[primary].I1 += Math.round(pLow * 0.35);
      sportsZones[primary].I2 += pLow - Math.round(pLow * 0.35);
      if (midMin > 0) {
        sportsZones[primary].I3 += Math.round(midMin * 0.6);
        sportsZones[primary].I4 += midMin - Math.round(midMin * 0.6);
      }
      if (highMin > 0) {
        sportsZones[primary].I5 += Math.round(highMin * 0.65);
        sportsZones[primary]['I5+'] += Math.round(highMin * 0.25);
        sportsZones[primary].I6 +=
          highMin - Math.round(highMin * 0.65) - Math.round(highMin * 0.25);
      }
      if (sLow > 0) {
        sportsZones[secondary].VOLNA += Math.round(sLow * 0.4);
        sportsZones[secondary].I1 += sLow - Math.round(sLow * 0.4);
      }
    }

    // Střelba
    const shootingBouts: ShootingBout[] = [];
    if (!isSick && !isRestDay && (isRace || rand() < prof.shootProb)) {
      const boutCount = isRace ? 4 : 4 + Math.floor(rand() * 5);
      // Mírné zlepšování úspěšnosti během sezóny
      const seasonProgress = Math.min(1, dayIdx / 260);
      for (let b = 0; b < boutCount; b++) {
        const position = b % 2 === 0 ? 'L' : 'S';
        const missProb = (position === 'L' ? 0.12 : 0.19) - seasonProgress * 0.035;
        let misses = 0;
        for (let shot = 0; shot < 5; shot++) {
          if (rand() < missProb) misses += 1;
        }
        const firstSec = Math.round((position === 'L' ? 14.5 : 12.8 - seasonProgress * 0.8 + (rand() - 0.5) * 2) * 10) / 10;
        const lastSec = Math.round((firstSec + 12.5 + rand() * 3.5) * 10) / 10;
        shootingBouts.push({
          id: b + 1,
          position,
          intensity: isRace ? 'I5' : b < 2 ? 'KLID' : 'I3',
          misses,
          clockPositions: misses > 0 ? String(1 + Math.floor(rand() * 12)) : '',
          firstShotTime: `${firstSec}/${lastSec}`,
        });
      }
    }

    const baseHr = 50 - Math.round((dayIdx / 365) * 3);
    const morningHr = isSick
      ? baseHr + 9 + Math.round(rand() * 4)
      : baseHr + Math.round((rand() - 0.5) * 6);

    const rpeVal = isSick
      ? ''
      : isRestDay
      ? 2
      : isRace
      ? 9
      : Math.min(9, Math.max(3, Math.round(4 + (totalMin / 150) * 4 + (rand() - 0.5) * 1.5)));

    daysMap[iso] = {
      date: iso,
      dayShort: DAY_SHORT[dow],
      dayName: DAY_FULL[dow],
      dateShort: `${cur.getDate()}. ${cur.getMonth() + 1}.`,
      phases: { morning: '', forenoon: '', afternoon: '' },
      shooting: { notes: '', proneStats: '', standingStats: '' },
      shootingBouts,
      hr: { morning: morningHr, evening: '' },
      sleep: {
        hours: Math.round((7.2 + (rand() - 0.3) * 1.8) * 2) / 2,
        quality: isSick ? 2 : Math.min(5, Math.max(3, Math.round(3.8 + (rand() - 0.4) * 1.6))),
        readiness: isSick ? 1 : Math.min(5, Math.max(2, Math.round(3.7 + (rand() - 0.4) * 1.8))),
        soreness: isRace ? 'Střední' : totalMin > 130 ? 'Mírná' : 'Žádná',
        note: '',
      },
      rpe: { training: rpeVal, forenoon: '', afternoon: '' },
      indicators: {
        dz: !isSick && !isRestDay && totalMin > 0,
        jz,
        sick: isSick,
        race: isRace,
      },
      regeneration: {
        activeMinutes: !isSick && totalMin > 0 ? (rand() < 0.7 ? 15 + Math.round(rand() * 15) : 0) : 0,
        passiveMinutes: !isSick && (dow === 0 || dow === 3) && rand() < 0.55 ? 30 : 0,
      },
      sportsZones,
      activities: [],
    };

    cur.setDate(cur.getDate() + 1);
    dayIdx += 1;
  }

  return { daysMap, sports: demoSports };
}

export function exportSeasonAnalyticsCsv(data: SeasonAnalyticsData): void {
  const headers = [
    'Měsíc',
    'Objem (h:mm)',
    'Objem (min)',
    'VOL (min)',
    'I1 (min)',
    'I2 (min)',
    'I3 (min)',
    'I4 (min)',
    'I5 (min)',
    'I5+ (min)',
    'I6 (min)',
    'DZ',
    'JZ',
    'Závody',
    'Nemoc',
    'Reg. aktivní (min)',
    'Reg. pasivní (min)',
    'Ø TF ráno',
    'Ø RPE',
    'Ø Spánek (h)',
    'Střelba rány',
    'Střelba úspěšnost (%)',
  ];

  const rows = data.monthly.map((m) =>
    [
      m.fullLabel,
      formatMinutesToHours(m.totalMinutes, false),
      m.totalMinutes,
      m.zoneMinutes.VOLNA,
      m.zoneMinutes.I1,
      m.zoneMinutes.I2,
      m.zoneMinutes.I3,
      m.zoneMinutes.I4,
      m.zoneMinutes.I5,
      m.zoneMinutes['I5+'],
      m.zoneMinutes.I6,
      m.dzDays,
      m.jzUnits,
      m.raceDays,
      m.sickDays,
      m.activeRegenMinutes,
      m.passiveRegenMinutes,
      m.avgMorningHr ?? '',
      m.avgRpe ?? '',
      m.avgSleepHours ?? '',
      m.shootingShots,
      m.shootingAccuracyPct ?? '',
    ].join(';')
  );

  const csv = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    `analytika-sezony-${data.bounds.label.replace('/', '-')}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
