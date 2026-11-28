import { INTENSITY_ZONES } from '../config/trainingConfig';
import {
  ShootingBout,
  ShootingIntensity,
  ShootingPosition,
} from '../types/training';

const STORAGE_KEY_SHOOTING_SEED_PREFIX = 'trend_shooting_demo_seeded_v1';

export interface ShootingIntensityOption {
  id: ShootingIntensity;
  label: string;
  shortDesc: string;
  badgeClass: string;
  barColor: string;
}

export const SHOOTING_INTENSITY_OPTIONS: ShootingIntensityOption[] = [
  {
    id: 'KLID',
    label: 'Klid',
    shortDesc: 'Klidová',
    badgeClass:
      'bg-[var(--bg-input)] text-[var(--text-secondary)] border-transparent',
    barColor: '#7b8190',
  },
  ...INTENSITY_ZONES.map((z) => ({
    id: z.id as ShootingIntensity,
    label: z.label,
    shortDesc: z.shortDesc,
    badgeClass: z.badgeClass,
    barColor: z.barColor,
  })),
];

const VALID_INTENSITY_SET = new Set<string>(
  SHOOTING_INTENSITY_OPTIONS.map((o) => o.id)
);

export function getShootingIntensityMeta(
  intensity?: ShootingIntensity | ''
): ShootingIntensityOption | null {
  if (!intensity) return null;
  return SHOOTING_INTENSITY_OPTIONS.find((o) => o.id === intensity) || null;
}

export function getShootingSeedKey(ownerEmail: string | null): string {
  return ownerEmail
    ? `${STORAGE_KEY_SHOOTING_SEED_PREFIX}::${ownerEmail.trim().toLowerCase()}`
    : STORAGE_KEY_SHOOTING_SEED_PREFIX;
}

/** 8 ukázkových položek na nečisto pro dnešní den (4× Ležka, 4× Stojka, čas 1./posl. rána) */
export function createSampleTodayShootingBouts(): ShootingBout[] {
  return [
    { id: 1, position: 'L', intensity: 'KLID', misses: 0, clockPositions: '', firstShotTime: '14/28' },
    { id: 2, position: 'L', intensity: 'I2', misses: 1, clockPositions: '10', firstShotTime: '14/27' },
    { id: 3, position: 'L', intensity: 'I3', misses: 0, clockPositions: '', firstShotTime: '13/26' },
    { id: 4, position: 'L', intensity: 'I4', misses: 1, clockPositions: '2', firstShotTime: '14/28' },
    { id: 5, position: 'S', intensity: 'I3', misses: 1, clockPositions: '7', firstShotTime: '12/25' },
    { id: 6, position: 'S', intensity: 'I4', misses: 2, clockPositions: '3, 11', firstShotTime: '13/27' },
    { id: 7, position: 'S', intensity: 'I4', misses: 0, clockPositions: '', firstShotTime: '12/24' },
    { id: 8, position: 'S', intensity: 'I5', misses: 1, clockPositions: '6', firstShotTime: '12/26' },
  ];
}

export function isBoutFilled(b: ShootingBout): boolean {
  return (
    b.misses !== '' ||
    b.clockPositions.trim() !== '' ||
    b.firstShotTime.trim() !== ''
  );
}

/** Bezpečná normalizace položek (zpětně kompatibilní se starším formátem) */
export function normalizeShootingBouts(raw?: unknown): ShootingBout[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];

  const normalized: ShootingBout[] = raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const posRaw = String(item.position || 'L').toUpperCase();
      const position: ShootingPosition = posRaw === 'S' ? 'S' : 'L';

      const intRaw = typeof item.intensity === 'string' ? item.intensity.trim().toUpperCase() : '';
      const intensity: ShootingIntensity | '' = VALID_INTENSITY_SET.has(intRaw)
        ? (intRaw as ShootingIntensity)
        : '';

      let misses: number | '' = '';
      if (item.misses !== undefined && item.misses !== null && item.misses !== '') {
        const n = Number(item.misses);
        if (!Number.isNaN(n)) {
          misses = Math.max(0, Math.min(5, Math.round(n)));
        }
      }

      const clockPositions =
        typeof item.clockPositions === 'string' ? item.clockPositions : '';

      const rawFirst =
        typeof item.firstShotTime === 'string'
          ? item.firstShotTime
          : typeof item.time === 'string' && item.time.trim().length <= 10
          ? item.time
          : '';

      return {
        id: typeof item.id === 'number' && !Number.isNaN(item.id) ? item.id : idx + 1,
        position,
        intensity,
        misses,
        clockPositions,
        firstShotTime: rawFirst,
      };
    });

  // Pokud přišlo ze staré 10-slotové struktury vše prázdné, vrať prázdné pole
  const hasAnyContent = normalized.some(isBoutFilled);
  if (!hasAnyContent && normalized.length >= 10) {
    return [];
  }

  return normalized;
}

/** Vytáhne hodiny (1–12) z libovolného zápisu typu "10", "2, 7", "3h 11h", "6/9" */
export function parseClockHours(raw: string): number[] {
  if (!raw || !raw.trim()) return [];
  const matches = raw.match(/\d{1,2}/g);
  if (!matches) return [];
  const hours: number[] = [];
  for (const token of matches) {
    const n = Number(token);
    if (n >= 1 && n <= 12) {
      hours.push(n);
    }
  }
  return hours;
}

function parseSingleSeconds(token?: string): number | null {
  if (!token || !token.trim()) return null;
  const cleaned = token.replace(',', '.').replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (Number.isNaN(n) || n <= 0 || n > 180) return null;
  return n;
}

/**
 * Rozparsuje čas ve tvaru "12/34" (1. rána / poslední rána),
 * případně jen "12" (pouze 1. rána) nebo "/34" (pouze poslední rána).
 */
export function parseBoutTimes(raw?: string): {
  firstShotSec: number | null;
  lastShotSec: number | null;
} {
  if (!raw || !raw.trim()) {
    return { firstShotSec: null, lastShotSec: null };
  }
  const normalized = raw.trim().replace(/\\/g, '/');
  if (normalized.includes('/')) {
    const [firstPart, lastPart] = normalized.split('/');
    return {
      firstShotSec: parseSingleSeconds(firstPart),
      lastShotSec: parseSingleSeconds(lastPart),
    };
  }
  return {
    firstShotSec: parseSingleSeconds(normalized),
    lastShotSec: null,
  };
}

/** Zpětně kompatibilní alias pro čas 1. rány v sekundách */
export function parseShotTimeSec(raw?: string): number | null {
  return parseBoutTimes(raw).firstShotSec;
}

/** Formátuje dvojici časů (1. rána / poslední rána) např. "13.0/26.4 s" */
export function formatShotTimePair(
  firstSec: number | null,
  lastSec: number | null,
  withUnit = true
): string {
  const unit = withUnit ? ' s' : '';
  if (firstSec !== null && lastSec !== null) {
    return `${firstSec}/${lastSec}${unit}`;
  }
  if (firstSec !== null) {
    return `${firstSec}${unit}`;
  }
  if (lastSec !== null) {
    return `–/${lastSec}${unit}`;
  }
  return '—';
}

export interface PositionStats {
  bouts: number;
  shots: number;
  misses: number;
  hits: number;
  accuracyPct: number | null;
  cleanBouts: number;
  avgFirstShotSec: number | null;
  fastestFirstShotSec: number | null;
  avgLastShotSec: number | null;
  fastestLastShotSec: number | null;
  topClockHour: { hour: number; count: number } | null;
}

export interface IntensityShootingStat extends PositionStats {
  intensity: ShootingIntensity;
  label: string;
  shortDesc: string;
  badgeClass: string;
  barColor: string;
  prone: PositionStats;
  standing: PositionStats;
}

export interface ClockDirectionStat {
  id: 'top' | 'right' | 'bottom' | 'left';
  label: string;
  hoursLabel: string;
  count: number;
  pct: number;
}

export interface ShootingSummary {
  total: PositionStats;
  prone: PositionStats;
  standing: PositionStats;
  byIntensity: IntensityShootingStat[];
  allIntensities: IntensityShootingStat[];
  clockCountsAll: Record<number, number>;
  clockCountsProne: Record<number, number>;
  clockCountsStanding: Record<number, number>;
  clockIntensityBreakdown: Record<number, Record<string, number>>;
  totalClockMarks: number;
  directions: ClockDirectionStat[];
  humanTip: string;
}

function emptyClockMap(): Record<number, number> {
  const map: Record<number, number> = {};
  for (let h = 1; h <= 12; h++) map[h] = 0;
  return map;
}

function computePositionStats(
  bouts: ShootingBout[],
  clockMap: Record<number, number>
): PositionStats {
  const validBouts = bouts.filter((b) => b.misses !== '');
  const count = validBouts.length;
  const shots = count * 5;
  const misses = validBouts.reduce((sum, b) => sum + (Number(b.misses) || 0), 0);
  const hits = Math.max(0, shots - misses);
  const accuracyPct = shots > 0 ? Math.round((hits / shots) * 1000) / 10 : null;
  const cleanBouts = validBouts.filter((b) => Number(b.misses) === 0).length;

  const parsedTimes = bouts.map((b) => parseBoutTimes(b.firstShotTime));
  const firstTimes = parsedTimes
    .map((t) => t.firstShotSec)
    .filter((t): t is number => t !== null);
  const lastTimes = parsedTimes
    .map((t) => t.lastShotSec)
    .filter((t): t is number => t !== null);

  const avgFirstShotSec =
    firstTimes.length > 0
      ? Math.round((firstTimes.reduce((a, b) => a + b, 0) / firstTimes.length) * 10) / 10
      : null;

  const fastestFirstShotSec =
    firstTimes.length > 0 ? Math.round(Math.min(...firstTimes) * 10) / 10 : null;

  const avgLastShotSec =
    lastTimes.length > 0
      ? Math.round((lastTimes.reduce((a, b) => a + b, 0) / lastTimes.length) * 10) / 10
      : null;

  const fastestLastShotSec =
    lastTimes.length > 0 ? Math.round(Math.min(...lastTimes) * 10) / 10 : null;

  let topClockHour: { hour: number; count: number } | null = null;
  for (let h = 1; h <= 12; h++) {
    if (clockMap[h] > 0 && (!topClockHour || clockMap[h] > topClockHour.count)) {
      topClockHour = { hour: h, count: clockMap[h] };
    }
  }

  return {
    bouts: count,
    shots,
    misses,
    hits,
    accuracyPct,
    cleanBouts,
    avgFirstShotSec,
    fastestFirstShotSec,
    avgLastShotSec,
    fastestLastShotSec,
    topClockHour,
  };
}

export function computeShootingSummary(bouts: ShootingBout[]): ShootingSummary {
  const clockAll = emptyClockMap();
  const clockProne = emptyClockMap();
  const clockStanding = emptyClockMap();
  const clockIntensityBreakdown: Record<number, Record<string, number>> = {};
  for (let h = 1; h <= 12; h++) clockIntensityBreakdown[h] = {};

  const proneBouts: ShootingBout[] = [];
  const standingBouts: ShootingBout[] = [];
  const intensityBoutsMap: Record<string, ShootingBout[]> = {};
  const intensityClockMap: Record<string, Record<number, number>> = {};

  for (const b of bouts) {
    if (b.position === 'S') standingBouts.push(b);
    else proneBouts.push(b);

    const intKey = b.intensity || '';
    if (intKey) {
      if (!intensityBoutsMap[intKey]) {
        intensityBoutsMap[intKey] = [];
        intensityClockMap[intKey] = emptyClockMap();
      }
      intensityBoutsMap[intKey].push(b);
    }

    const hours = parseClockHours(b.clockPositions);
    for (const h of hours) {
      clockAll[h] = (clockAll[h] || 0) + 1;
      if (b.position === 'S') {
        clockStanding[h] = (clockStanding[h] || 0) + 1;
      } else {
        clockProne[h] = (clockProne[h] || 0) + 1;
      }
      if (intKey) {
        intensityClockMap[intKey][h] = (intensityClockMap[intKey][h] || 0) + 1;
        clockIntensityBreakdown[h][intKey] =
          (clockIntensityBreakdown[h][intKey] || 0) + 1;
      }
    }
  }

  const total = computePositionStats(bouts, clockAll);
  const prone = computePositionStats(proneBouts, clockProne);
  const standing = computePositionStats(standingBouts, clockStanding);

  const allIntensities: IntensityShootingStat[] = SHOOTING_INTENSITY_OPTIONS.map(
    (opt) => {
      const intBouts = intensityBoutsMap[opt.id] || [];
      const intClock = intensityClockMap[opt.id] || emptyClockMap();
      const intProneBouts = intBouts.filter((b) => b.position !== 'S');
      const intStandingBouts = intBouts.filter((b) => b.position === 'S');
      const intProneClock = emptyClockMap();
      const intStandingClock = emptyClockMap();
      for (const b of intBouts) {
        const hrs = parseClockHours(b.clockPositions);
        for (const h of hrs) {
          if (b.position === 'S') {
            intStandingClock[h] = (intStandingClock[h] || 0) + 1;
          } else {
            intProneClock[h] = (intProneClock[h] || 0) + 1;
          }
        }
      }
      return {
        intensity: opt.id,
        label: opt.label,
        shortDesc: opt.shortDesc,
        badgeClass: opt.badgeClass,
        barColor: opt.barColor,
        ...computePositionStats(intBouts, intClock),
        prone: computePositionStats(intProneBouts, intProneClock),
        standing: computePositionStats(intStandingBouts, intStandingClock),
      };
    }
  );

  const byIntensity: IntensityShootingStat[] = allIntensities.filter(
    (item) => item.bouts > 0
  );

  const totalClockMarks = Object.values(clockAll).reduce((a, b) => a + b, 0);

  const topCount = clockAll[11] + clockAll[12] + clockAll[1];
  const rightCount = clockAll[2] + clockAll[3] + clockAll[4];
  const bottomCount = clockAll[5] + clockAll[6] + clockAll[7];
  const leftCount = clockAll[8] + clockAll[9] + clockAll[10];

  const pct = (n: number) =>
    totalClockMarks > 0 ? Math.round((n / totalClockMarks) * 100) : 0;

  const directions: ClockDirectionStat[] = [
    { id: 'top', label: 'Nahoře', hoursLabel: '11–1 h', count: topCount, pct: pct(topCount) },
    { id: 'right', label: 'Vpravo', hoursLabel: '2–4 h', count: rightCount, pct: pct(rightCount) },
    { id: 'bottom', label: 'Dole', hoursLabel: '5–7 h', count: bottomCount, pct: pct(bottomCount) },
    { id: 'left', label: 'Vlevo', hoursLabel: '8–10 h', count: leftCount, pct: pct(leftCount) },
  ];

  let humanTip = 'Zapiš první položky v záložce Skutečnost a hned uvidíš, kam rány padají.';
  if (total.bouts > 0) {
    if (total.misses === 0) {
      humanTip = 'Čistá střelba bez jediné chyby! Držíš skvělý střed terče.';
    } else if (totalClockMarks === 0) {
      humanTip = 'Doplň u chyb hodiny (1–12), ať ti terč ukáže směr odchylek.';
    } else {
      const sortedDirs = [...directions].sort((a, b) => b.count - a.count);
      const topDir = sortedDirs[0];
      const secondDir = sortedDirs[1];
      if (topDir.count > 0 && topDir.count > secondDir.count) {
        humanTip = `Nejvíce chyb padá ${topDir.label.toLowerCase()} (${topDir.hoursLabel}) — ${topDir.count} z ${totalClockMarks} zaznamenaných ran.`;
      } else {
        humanTip = 'Chyby jsou rozložené rovnoměrně kolem terče bez jedné výrazné tendence.';
      }
    }
  }

  return {
    total,
    prone,
    standing,
    byIntensity,
    allIntensities,
    clockCountsAll: clockAll,
    clockCountsProne: clockProne,
    clockCountsStanding: clockStanding,
    clockIntensityBreakdown,
    totalClockMarks,
    directions,
    humanTip,
  };
}
