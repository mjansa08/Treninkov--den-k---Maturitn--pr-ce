import React, { useMemo, useState } from 'react';
import {
  DayRecord,
  ShootingBout,
  ShootingIntensity,
  ShootingPosition,
} from '../../types/training';
import { parseIsoDate, toIsoDate } from '../CalendarPicker';
import {
  computeShootingSummary,
  formatShotTimePair,
  getShootingIntensityMeta,
  isBoutFilled,
  normalizeShootingBouts,
  parseBoutTimes,
  parseClockHours,
  SHOOTING_INTENSITY_OPTIONS,
} from '../../utils/shootingUtils';

interface ShootingAnalyticsViewProps {
  daysMap: Record<string, DayRecord>;
  weekDays: DayRecord[];
  selectedDate: string;
  onJumpToDay: (isoDate: string) => void;
  onLoadSampleToday: () => void;
}

type RangeFilter = 'week' | 'month' | 'all';
type PositionFilter = 'all' | ShootingPosition;
type IntensityFilter = 'all' | ShootingIntensity;
type ChartMode = 'bouts' | 'days';

interface IndexedBout {
  bout: ShootingBout;
  dateIso: string;
  dateShort: string;
  dayShort: string;
  dayName: string;
  boutOrderInDay: number;
}

interface DayAggregate {
  dateIso: string;
  dateShort: string;
  dayShort: string;
  dayName: string;
  bouts: ShootingBout[];
  misses: number;
  shots: number;
  accuracyPct: number;
  avgFirstShotSec: number | null;
  avgLastShotSec: number | null;
}

function polarPoint(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeRingSector(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startDeg: number,
  endDeg: number
): string {
  const p1 = polarPoint(cx, cy, rOuter, startDeg);
  const p2 = polarPoint(cx, cy, rOuter, endDeg);
  const p3 = polarPoint(cx, cy, rInner, endDeg);
  const p4 = polarPoint(cx, cy, rInner, startDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`,
    `A ${rOuter.toFixed(1)} ${rOuter.toFixed(1)} 0 ${largeArc} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
    `L ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`,
    `A ${rInner.toFixed(1)} ${rInner.toFixed(1)} 0 ${largeArc} 0 ${p4.x.toFixed(1)} ${p4.y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

function describeArcOnly(
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number
): string {
  const p1 = polarPoint(cx, cy, radius, startDeg);
  const p2 = polarPoint(cx, cy, radius, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${radius.toFixed(1)} ${radius.toFixed(1)} 0 ${largeArc} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
}

// Deterministické rozložení jednotlivých zásahů v rámci jedné hodiny (jako na SCATT terči)
const SHOT_CLUSTER_OFFSETS: Array<{ dr: number; da: number }> = [
  { dr: 0, da: 0 },
  { dr: -11, da: -6 },
  { dr: 10, da: 6 },
  { dr: -8, da: 7 },
  { dr: 12, da: -6 },
  { dr: -17, da: 1 },
  { dr: 19, da: 1 },
  { dr: 1, da: -9 },
  { dr: 2, da: 9 },
  { dr: -15, da: -8 },
  { dr: 16, da: 8 },
  { dr: -15, da: 8 },
];

export const ShootingAnalyticsView: React.FC<ShootingAnalyticsViewProps> = ({
  daysMap,
  weekDays,
  selectedDate,
  onJumpToDay,
  onLoadSampleToday,
}) => {
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('week');
  const [positionFilter, setPositionFilter] = useState<PositionFilter>('all');
  const [intensityFilter, setIntensityFilter] = useState<IntensityFilter>('all');
  const [chartMode, setChartMode] = useState<ChartMode>('bouts');
  const [hoveredBoutIdx, setHoveredBoutIdx] = useState<number | null>(null);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const weekIsoSet = useMemo(() => new Set(weekDays.map((d) => d.date)), [weekDays]);

  const allDaysWithBouts = useMemo(() => {
    const entries = Object.values(daysMap)
      .map((day) => {
        const bouts = normalizeShootingBouts(day.shootingBouts).filter(isBoutFilled);
        return { day, bouts };
      })
      .filter((item) => item.bouts.length > 0)
      .sort((a, b) => a.day.date.localeCompare(b.day.date));
    return entries;
  }, [daysMap]);

  const filteredDayEntries = useMemo(() => {
    const today = parseIsoDate(toIsoDate(new Date()));
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(today.getDate() - 30);
    const thirtyIso = toIsoDate(thirtyDaysAgo);

    return allDaysWithBouts
      .filter(({ day }) => {
        if (rangeFilter === 'week') return weekIsoSet.has(day.date);
        if (rangeFilter === 'month') return day.date >= thirtyIso;
        return true;
      })
      .map(({ day, bouts }) => ({
        day,
        bouts: bouts.filter((b) => {
          if (positionFilter !== 'all' && b.position !== positionFilter) {
            return false;
          }
          if (intensityFilter !== 'all' && b.intensity !== intensityFilter) {
            return false;
          }
          return true;
        }),
      }))
      .filter((item) => item.bouts.length > 0);
  }, [allDaysWithBouts, rangeFilter, positionFilter, intensityFilter, weekIsoSet]);

  // Souhrn bez filtru polohy (aby karty Ležka / Stojka vždy ukazovaly obě polohy za zvolené období)
  const periodAllBouts = useMemo(() => {
    const today = parseIsoDate(toIsoDate(new Date()));
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(today.getDate() - 30);
    const thirtyIso = toIsoDate(thirtyDaysAgo);

    const list: ShootingBout[] = [];
    for (const { day, bouts } of allDaysWithBouts) {
      if (rangeFilter === 'week' && !weekIsoSet.has(day.date)) continue;
      if (rangeFilter === 'month' && day.date < thirtyIso) continue;
      list.push(...bouts);
    }
    return list;
  }, [allDaysWithBouts, rangeFilter, weekIsoSet]);

  const periodSummary = useMemo(
    () => computeShootingSummary(periodAllBouts),
    [periodAllBouts]
  );

  // Souhrn pro 4 horní karty filtrovaný podle zvolené intenzity (nebo všechny intenzity dohromady)
  const cardsBouts = useMemo(() => {
    if (intensityFilter === 'all') return periodAllBouts;
    return periodAllBouts.filter((b) => b.intensity === intensityFilter);
  }, [periodAllBouts, intensityFilter]);

  const cardsSummary = useMemo(
    () => computeShootingSummary(cardsBouts),
    [cardsBouts]
  );

  const indexedBouts = useMemo<IndexedBout[]>(() => {
    const out: IndexedBout[] = [];
    for (const { day, bouts } of filteredDayEntries) {
      bouts.forEach((bout, idx) => {
        out.push({
          bout,
          dateIso: day.date,
          dateShort: day.dateShort,
          dayShort: day.dayShort,
          dayName: day.dayName,
          boutOrderInDay: idx + 1,
        });
      });
    }
    return out;
  }, [filteredDayEntries]);

  const filteredSummary = useMemo(
    () => computeShootingSummary(indexedBouts.map((x) => x.bout)),
    [indexedBouts]
  );

  const dayAggregates = useMemo<DayAggregate[]>(() => {
    return filteredDayEntries.map(({ day, bouts }) => {
      const valid = bouts.filter((b) => b.misses !== '');
      const shots = valid.length * 5;
      const misses = valid.reduce((s, b) => s + (Number(b.misses) || 0), 0);
      const accuracyPct =
        shots > 0 ? Math.round(((shots - misses) / shots) * 1000) / 10 : 0;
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
      const avgLastShotSec =
        lastTimes.length > 0
          ? Math.round((lastTimes.reduce((a, b) => a + b, 0) / lastTimes.length) * 10) / 10
          : null;
      return {
        dateIso: day.date,
        dateShort: day.dateShort,
        dayShort: day.dayShort,
        dayName: day.dayName,
        bouts,
        misses,
        shots,
        accuracyPct,
        avgFirstShotSec,
        avgLastShotSec,
      };
    });
  }, [filteredDayEntries]);

  const activeClockCounts =
    positionFilter === 'L'
      ? filteredSummary.clockCountsProne
      : positionFilter === 'S'
      ? filteredSummary.clockCountsStanding
      : filteredSummary.clockCountsAll;

  const maxClockCount = Math.max(1, ...Object.values(activeClockCounts));

  // Jednotlivé zásahy (tečky) pro elektronický biatlonový terč + vektor těžiště odchylek
  const targetShotGeometry = useMemo(() => {
    const cx = 160;
    const cy = 160;
    const perHourSeen: Record<number, number> = {};
    const dots: Array<{
      key: string;
      hour: number;
      position: ShootingPosition;
      x: number;
      y: number;
    }> = [];

    let sumUx = 0;
    let sumUy = 0;

    indexedBouts.forEach((item, bIdx) => {
      const hours = parseClockHours(item.bout.clockPositions);
      hours.forEach((hour, hIdx) => {
        const orderInHour = perHourSeen[hour] || 0;
        perHourSeen[hour] = orderInHour + 1;

        const baseAngle = (hour % 12) * 30 - 90;
        const offset =
          SHOT_CLUSTER_OFFSETS[orderInHour % SHOT_CLUSTER_OFFSETS.length];
        const ringLayer = Math.floor(orderInHour / SHOT_CLUSTER_OFFSETS.length);
        const radius = Math.max(
          44,
          Math.min(108, 72 + offset.dr + ringLayer * 7)
        );
        const angle = baseAngle + offset.da;
        const pt = polarPoint(cx, cy, radius, angle);

        const radBase = (baseAngle * Math.PI) / 180;
        sumUx += Math.cos(radBase);
        sumUy += Math.sin(radBase);

        dots.push({
          key: `dot-${item.dateIso}-${item.bout.id}-${bIdx}-${hIdx}`,
          hour,
          position: item.bout.position,
          x: pt.x,
          y: pt.y,
        });
      });
    });

    const total = dots.length;
    let driftPoint: { x: number; y: number } | null = null;
    if (total >= 2) {
      const avgUx = sumUx / total;
      const avgUy = sumUy / total;
      const mag = Math.hypot(avgUx, avgUy);
      if (mag > 0.22) {
        const scaledR = Math.min(82, 26 + mag * 62);
        driftPoint = {
          x: cx + (avgUx / mag) * scaledR,
          y: cy + (avgUy / mag) * scaledR,
        };
      }
    }

    return { dots, driftPoint };
  }, [indexedBouts]);

  // Výpočet bodů pro graf času 1. rány / poslední rány
  const timeSeries = useMemo(() => {
    if (chartMode === 'days') {
      return dayAggregates.map((d, idx) => ({
        key: d.dateIso,
        label: `${d.dayShort} ${d.dateShort}`,
        subLabel: `${d.bouts.length} pol.`,
        position: null as ShootingPosition | null,
        intensity: '' as ShootingIntensity | '',
        misses: d.misses,
        accuracyPct: d.accuracyPct,
        clockText: '',
        firstSec: d.avgFirstShotSec,
        lastSec: d.avgLastShotSec,
        order: idx + 1,
        tooltipTitle: `${d.dayName} ${d.dateShort}`,
        tooltipDetail: `${d.bouts.length} položek · ${d.accuracyPct} % (${d.misses} chyb)`,
      }));
    }
    return indexedBouts.map((item, idx) => {
      const intMeta = getShootingIntensityMeta(item.bout.intensity);
      const { firstShotSec, lastShotSec } = parseBoutTimes(item.bout.firstShotTime);
      return {
        key: `${item.dateIso}-${item.bout.id}-${idx}`,
        label: `#${idx + 1}`,
        subLabel: item.bout.position,
        position: item.bout.position,
        intensity: (item.bout.intensity || '') as ShootingIntensity | '',
        misses: item.bout.misses === '' ? 0 : Number(item.bout.misses),
        hasMissValue: item.bout.misses !== '',
        accuracyPct:
          item.bout.misses === ''
            ? 100
            : Math.round(((5 - Number(item.bout.misses)) / 5) * 100),
        clockText: item.bout.clockPositions.trim(),
        firstSec: firstShotSec,
        lastSec: lastShotSec,
        order: idx + 1,
        tooltipTitle: `Položka #${idx + 1} · ${
          item.bout.position === 'L' ? 'Ležka' : 'Stojka'
        }${intMeta ? ` · ${intMeta.label} (${intMeta.shortDesc})` : ''} (${
          item.dayShort
        } ${item.dateShort})`,
        tooltipDetail:
          item.bout.misses === 0
            ? 'Čistá položka (0 chyb)'
            : `${item.bout.misses === '' ? '–' : item.bout.misses} ${
                Number(item.bout.misses) === 1
                  ? 'chyba'
                  : Number(item.bout.misses) >= 2 && Number(item.bout.misses) <= 4
                  ? 'chyby'
                  : 'chyb'
              }${
                item.bout.clockPositions.trim()
                  ? ` · hodiny: ${item.bout.clockPositions.trim()}`
                  : ''
              }`,
      };
    });
  }, [chartMode, dayAggregates, indexedBouts]);

  const validFirstValues = timeSeries
    .map((p) => p.firstSec)
    .filter((t): t is number => t !== null);
  const validLastValues = timeSeries
    .map((p) => p.lastSec)
    .filter((t): t is number => t !== null);
  const allValidTimeValues = [...validFirstValues, ...validLastValues];
  const minTimeChart =
    allValidTimeValues.length > 0
      ? Math.max(0, Math.floor(Math.min(...allValidTimeValues) - 2))
      : 10;
  const maxTimeChart =
    allValidTimeValues.length > 0
      ? Math.ceil(Math.max(...allValidTimeValues) + 2)
      : 32;
  const timeRangeSpan = Math.max(4, maxTimeChart - minTimeChart);
  const avgFirstChart =
    validFirstValues.length > 0
      ? Math.round(
          (validFirstValues.reduce((a, b) => a + b, 0) / validFirstValues.length) * 10
        ) / 10
      : null;
  const avgLastChart =
    validLastValues.length > 0
      ? Math.round(
          (validLastValues.reduce((a, b) => a + b, 0) / validLastValues.length) * 10
        ) / 10
      : null;

  const hasAnyPeriodData = periodAllBouts.length > 0;
  const hasAnyData = indexedBouts.length > 0;
  const activeIntensityMeta =
    intensityFilter === 'all' ? null : getShootingIntensityMeta(intensityFilter);

  return (
    <div className="space-y-5 pb-12">
      {/* 1. HORNÍ LIŠTA + FILTRY */}
      <div className="bento-panel p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[19px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Střelecký přehled
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-[var(--bg-input)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
              {filteredSummary.total.bouts} položek
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Automaticky propojeno se střelbami zapsanými v denních kartách — poloha, intenzita, chyby na hodinách i čas 1. a poslední rány (12/34).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Období */}
          <div className="inline-flex items-center gap-0.5 bg-[var(--bg-input)] p-1 rounded-full border border-[var(--border-subtle)]">
            {(
              [
                { id: 'week', label: 'Tento týden' },
                { id: 'month', label: '30 dní' },
                { id: 'all', label: 'Vše' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRangeFilter(opt.id)}
                className={`px-3 py-1 rounded-full text-xs ${
                  rangeFilter === opt.id
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-normal'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Poloha */}
          <div className="inline-flex items-center gap-0.5 bg-[var(--bg-input)] p-1 rounded-full border border-[var(--border-subtle)]">
            {(
              [
                { id: 'all', label: 'Vše', dot: null },
                { id: 'L', label: 'Ležka (L)', dot: 'var(--zone-i3)' },
                { id: 'S', label: 'Stojka (S)', dot: 'var(--zone-i4)' },
              ] as const
            ).map((opt) => {
              const active = positionFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPositionFilter(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs ${
                    active
                      ? opt.id === 'L'
                        ? 'zone-pill-I3 font-medium ring-1 ring-[var(--zone-i3)]/35'
                        : opt.id === 'S'
                        ? 'zone-pill-I4 font-medium ring-1 ring-[var(--zone-i4)]/35'
                        : 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-normal'
                  }`}
                >
                  {opt.dot && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: opt.dot }}
                    />
                  )}
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onJumpToDay(selectedDate)}
            className="h-8 px-3.5 rounded-full text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] shadow-[var(--glow-active)] inline-flex items-center gap-1.5"
          >
            + Zapsat střelbu
          </button>
        </div>
      </div>

      {/* PRÁZDNÝ STAV ZA CELÉ OBDOBÍ */}
      {!hasAnyPeriodData ? (
        <div className="bento-card p-10 text-center space-y-3">
          <div className="w-11 h-11 mx-auto rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)]">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="10" />
              <circle cx="12" cy="12" r="6" />
              <circle cx="12" cy="12" r="2" />
            </svg>
          </div>
          <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Pro vybrané období zatím nejsou zapsané žádné položky
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
            Zapiš položky v levém sloupci záložky <strong className="font-medium text-[var(--text-primary)]">Skutečnost</strong> (výsledek, hodiny a čas 1. rány), nebo si zkus načíst 8 ukázkových položek do dnešního dne.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={onLoadSampleToday}
              className="px-4 py-2 rounded-full text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] shadow-[var(--glow-active)]"
            >
              Načíst 8 ukázkových střeleb do dneška
            </button>
            {rangeFilter !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setRangeFilter('all');
                  setPositionFilter('all');
                  setIntensityFilter('all');
                }}
                className="px-4 py-2 rounded-full text-xs font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]"
              >
                Zobrazit všechny položky
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* PŘEPÍNAČ INTENZIT PRO HORNÍ KARTY (DOHROMADY I VŠECHNY INTENZITY) */}
          <div className="bento-panel px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <span className="trend-section-label">
                Intenzita střelby:
              </span>
              <span className="text-xs font-medium text-[var(--text-primary)]">
                {activeIntensityMeta
                  ? `${activeIntensityMeta.label} — ${activeIntensityMeta.shortDesc}`
                  : 'Všechny intenzity dohromady'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIntensityFilter('all')}
                className={`px-3 py-1 rounded-full text-xs border flex items-center gap-1.5 ${
                  intensityFilter === 'all'
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)] shadow-[var(--glow-active)] font-medium'
                    : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-input-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>Dohromady</span>
                <span className="font-mono text-[10px] opacity-80">
                  {periodSummary.total.accuracyPct !== null
                    ? `${periodSummary.total.accuracyPct}%`
                    : '–'}
                </span>
              </button>

              {periodSummary.allIntensities.map((item) => {
                const active = intensityFilter === item.intensity;
                const hasBouts = item.bouts > 0;
                return (
                  <button
                    key={`top-int-${item.intensity}`}
                    type="button"
                    onClick={() =>
                      setIntensityFilter(active ? 'all' : item.intensity)
                    }
                    title={`${item.label} (${item.shortDesc}) — ${item.bouts} pol., úspěšnost: ${
                      item.accuracyPct !== null ? `${item.accuracyPct} %` : 'bez záznamu'
                    }`}
                    className={`px-2.5 py-1 rounded-full text-xs font-mono font-medium border flex items-center gap-1.5 ${
                      active
                        ? `${item.badgeClass} border-[var(--accent-border)] shadow-[var(--glow-active)]`
                        : hasBouts
                        ? `${item.badgeClass} border-transparent opacity-90 hover:opacity-100`
                        : 'bg-[var(--bg-input)] text-[var(--text-muted)] border-transparent opacity-65 hover:opacity-100'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="text-[10px] opacity-80">
                      {item.accuracyPct !== null ? `${item.accuracyPct}%` : '–'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. ČTYŘI JEDNODUCHÉ PŘEHLEDOVÉ KARTY */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* KARTA 1: CELKOVÁ ÚSPĚŠNOST */}
            <div className="bento-card p-4">
              <div className="flex items-center justify-between gap-1.5">
                <div className="trend-section-label">
                  Celková úspěšnost
                </div>
                <span
                  className={`text-[10px] font-mono font-medium px-2 py-0.5 rounded-full ${
                    activeIntensityMeta
                      ? activeIntensityMeta.badgeClass
                      : 'bg-[var(--bg-input)] text-[var(--text-secondary)]'
                  }`}
                >
                  {activeIntensityMeta ? activeIntensityMeta.label : 'Dohromady'}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-mono font-semibold tracking-tight text-[var(--text-primary)]">
                  {cardsSummary.total.accuracyPct !== null
                    ? `${cardsSummary.total.accuracyPct} %`
                    : '–'}
                </span>
                <span className="text-xs font-mono font-medium text-[var(--zone-i1)]">
                  {cardsSummary.total.cleanBouts}× čistá
                </span>
              </div>
              <div className="mt-1 text-xs font-mono text-[var(--text-muted)]">
                {cardsSummary.total.hits} / {cardsSummary.total.shots} ran ·{' '}
                {cardsSummary.total.misses} chyb
              </div>
            </div>

            {/* KARTA 2: LEŽKA (L) */}
            <div className="bento-card p-4">
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 trend-section-label !text-[var(--zone-i3)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--zone-i3)]" />
                  Ležka (L)
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    {cardsSummary.prone.bouts} pol.
                  </span>
                  <span
                    className={`text-[10px] font-mono font-medium px-2 py-0.5 rounded-full ${
                      activeIntensityMeta
                        ? activeIntensityMeta.badgeClass
                        : 'bg-[var(--bg-input)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {activeIntensityMeta ? activeIntensityMeta.label : 'Dohromady'}
                  </span>
                </div>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-mono font-semibold tracking-tight text-[var(--text-primary)]">
                  {cardsSummary.prone.accuracyPct !== null
                    ? `${cardsSummary.prone.accuracyPct} %`
                    : '–'}
                </span>
                {(cardsSummary.prone.avgFirstShotSec !== null ||
                  cardsSummary.prone.avgLastShotSec !== null) && (
                  <span className="text-xs font-mono font-medium text-[var(--zone-i3)]">
                    Ø{' '}
                    {formatShotTimePair(
                      cardsSummary.prone.avgFirstShotSec,
                      cardsSummary.prone.avgLastShotSec
                    )}
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs font-mono text-[var(--text-muted)]">
                {cardsSummary.prone.misses} chyb · {cardsSummary.prone.cleanBouts}× čistá
              </div>
            </div>

            {/* KARTA 3: STOJKA (S) */}
            <div className="bento-card p-4">
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 trend-section-label !text-[var(--zone-i4)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--zone-i4)]" />
                  Stojka (S)
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    {cardsSummary.standing.bouts} pol.
                  </span>
                  <span
                    className={`text-[10px] font-mono font-medium px-2 py-0.5 rounded-full ${
                      activeIntensityMeta
                        ? activeIntensityMeta.badgeClass
                        : 'bg-[var(--bg-input)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {activeIntensityMeta ? activeIntensityMeta.label : 'Dohromady'}
                  </span>
                </div>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-mono font-semibold tracking-tight text-[var(--text-primary)]">
                  {cardsSummary.standing.accuracyPct !== null
                    ? `${cardsSummary.standing.accuracyPct} %`
                    : '–'}
                </span>
                {(cardsSummary.standing.avgFirstShotSec !== null ||
                  cardsSummary.standing.avgLastShotSec !== null) && (
                  <span className="text-xs font-mono font-medium text-[var(--zone-i4)]">
                    Ø{' '}
                    {formatShotTimePair(
                      cardsSummary.standing.avgFirstShotSec,
                      cardsSummary.standing.avgLastShotSec
                    )}
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs font-mono text-[var(--text-muted)]">
                {cardsSummary.standing.misses} chyb · {cardsSummary.standing.cleanBouts}× čistá
              </div>
            </div>

            {/* KARTA 4: ČAS (1. / POSL. RÁNA) */}
            <div className="bento-card p-4">
              <div className="flex items-center justify-between gap-1.5">
                <div className="trend-section-label">
                  Čas (1. / posl. rána)
                </div>
                <span
                  className={`text-[10px] font-mono font-medium px-2 py-0.5 rounded-full ${
                    activeIntensityMeta
                      ? activeIntensityMeta.badgeClass
                      : 'bg-[var(--bg-input)] text-[var(--text-secondary)]'
                  }`}
                >
                  {activeIntensityMeta ? activeIntensityMeta.label : 'Dohromady'}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-mono font-semibold tracking-tight text-[var(--text-primary)]">
                  {formatShotTimePair(
                    filteredSummary.total.avgFirstShotSec,
                    filteredSummary.total.avgLastShotSec
                  )}
                </span>
              </div>
              <div className="mt-1 text-xs font-mono text-[var(--text-muted)]">
                {filteredSummary.total.fastestFirstShotSec !== null ||
                filteredSummary.total.fastestLastShotSec !== null
                  ? `Nejrychlejší: ${formatShotTimePair(
                      filteredSummary.total.fastestFirstShotSec,
                      filteredSummary.total.fastestLastShotSec
                    )}`
                  : 'Zapisuj čas ve tvaru 12/34'}
              </div>
            </div>
          </div>

          {!hasAnyData ? (
            <div className="bento-card p-8 text-center space-y-2.5">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Pro vybranou kombinaci filtru (
                {activeIntensityMeta ? activeIntensityMeta.label : 'Všechny intenzity'}
                {positionFilter !== 'all' ? ` · ${positionFilter === 'L' ? 'Ležka' : 'Stojka'}` : ''}
                ) zatím není žádná zapsaná položka
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Přepni intenzitu výše na jinou hodnotu nebo klikni na Dohromady.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIntensityFilter('all');
                  setPositionFilter('all');
                }}
                className="px-4 py-1.5 rounded-full text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] shadow-[var(--glow-active)]"
              >
                Zobrazit všechny intenzity dohromady
              </button>
            </div>
          ) : (
            <>

          {/* 3. HLAVNÍ VIZUÁLNÍ ŘÁDEK: ELEKTRONICKÝ BIATLONOVÝ TERČ + GRAFY VÝSLEDKŮ A ČASU 1. RÁNY */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* MODERNÍ ELEKTRONICKÝ TERČ (VÝSEČE + JEDNOTLIVÉ ZÁSAHY + SMĚR ODCHYLKY) */}
            <div className="lg:col-span-5 bento-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                      Biatlonový terč — dopad chyb
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {intensityFilter === 'all'
                        ? 'Zásahy mimo střed podle hodin (1–12 h) a směr odchylky'
                        : (() => {
                            const meta = getShootingIntensityMeta(intensityFilter);
                            return `Intenzita ${meta?.label ?? intensityFilter} (${
                              meta?.shortDesc ?? ''
                            }) — dopad chyb na terči`;
                          })()}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono font-medium px-2.5 py-0.5 rounded-full bg-[var(--bg-input)] text-[var(--text-secondary)] border border-[var(--border-subtle)] shrink-0">
                    {filteredSummary.totalClockMarks} ran
                  </span>
                </div>

                {/* Filtr intenzity přímo nad terčem */}
                {periodSummary.byIntensity.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 mb-3">
                    <span className="trend-section-label mr-1">
                      Intenzita:
                    </span>
                    <button
                      type="button"
                      onClick={() => setIntensityFilter('all')}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                        intensityFilter === 'all'
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)]'
                          : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Vše
                    </button>
                    {periodSummary.byIntensity.map((item) => {
                      const active = intensityFilter === item.intensity;
                      return (
                        <button
                          key={`chip-${item.intensity}`}
                          type="button"
                          onClick={() =>
                            setIntensityFilter(active ? 'all' : item.intensity)
                          }
                          title={`${item.label} — ${item.shortDesc} (${item.bouts} pol., ${item.accuracyPct ?? 0} %)`}
                          className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-medium border ${
                            active
                              ? `${item.badgeClass} border-[var(--accent-border)]`
                              : `${item.badgeClass} border-transparent opacity-80 hover:opacity-100`
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Hover info lišta */}
                <div className="min-h-[30px] mb-2 px-3 py-1.5 rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  {hoveredHour !== null ? (
                    <>
                      <span className="font-medium text-[var(--text-primary)]">
                        {hoveredHour} hodin — {activeClockCounts[hoveredHour] || 0}× chyba
                      </span>
                      <span className="font-mono text-[var(--text-secondary)]">
                        L: {positionFilter === 'S' ? 0 : filteredSummary.clockCountsProne[hoveredHour] || 0} · S:{' '}
                        {positionFilter === 'L' ? 0 : filteredSummary.clockCountsStanding[hoveredHour] || 0}
                        {(() => {
                          const intBreakdown =
                            filteredSummary.clockIntensityBreakdown[hoveredHour] || {};
                          const parts = SHOOTING_INTENSITY_OPTIONS.filter(
                            (o) => (intBreakdown[o.id] || 0) > 0
                          ).map((o) => `${o.label} ${intBreakdown[o.id]}×`);
                          return parts.length > 0 ? ` · ${parts.join(', ')}` : '';
                        })()}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[var(--text-muted)]">
                        Najeď myší na výseč pro rozpis
                      </span>
                      <div className="flex items-center gap-3 text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-[var(--zone-i3)]" />
                          Ležka
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-[var(--zone-i4)]" />
                          Stojka
                        </span>
                        {targetShotGeometry.driftPoint && (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full border border-[var(--zone-i5p)] bg-[var(--zone-i5p-bg)]" />
                            Směr
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* ELEKTRONICKÝ BIATLONOVÝ TERČ (SCATT / SIUS STYL) */}
                <div className="relative flex items-center justify-center my-1">
                  <svg
                    viewBox="0 0 320 320"
                    className="w-full max-w-[292px] h-auto select-none"
                  >
                    {/* Podklad terče */}
                    <circle
                      cx="160"
                      cy="160"
                      r="118"
                      fill="var(--bg-panel)"
                      stroke="var(--border-default)"
                      strokeWidth="1.25"
                    />

                    {/* Koncentrické terčové kruhy */}
                    <circle
                      cx="160"
                      cy="160"
                      r="94"
                      fill="none"
                      stroke="var(--border-subtle)"
                      strokeWidth="1"
                    />
                    <circle
                      cx="160"
                      cy="160"
                      r="68"
                      fill="none"
                      stroke="var(--border-default)"
                      strokeWidth="1"
                    />
                    <circle
                      cx="160"
                      cy="160"
                      r="46"
                      fill="none"
                      stroke="var(--border-subtle)"
                      strokeWidth="1"
                    />

                    {/* Jemný zaměřovací kříž */}
                    <line
                      x1="160"
                      y1="42"
                      x2="160"
                      y2="278"
                      stroke="var(--border-subtle)"
                      strokeWidth="1"
                    />
                    <line
                      x1="42"
                      y1="160"
                      x2="278"
                      y2="160"
                      stroke="var(--border-subtle)"
                      strokeWidth="1"
                    />

                    {/* Rysky 12 hodin po obvodu */}
                    {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((hour) => {
                      const deg = (hour % 12) * 30 - 90;
                      const isCardinal = hour % 3 === 0;
                      const pIn = polarPoint(160, 160, isCardinal ? 110 : 113, deg);
                      const pOut = polarPoint(160, 160, 118, deg);
                      return (
                        <line
                          key={`tick-${hour}`}
                          x1={pIn.x}
                          y1={pIn.y}
                          x2={pOut.x}
                          y2={pOut.y}
                          stroke={isCardinal ? 'var(--text-muted)' : 'var(--border-default)'}
                          strokeWidth={isCardinal ? '1.4' : '1'}
                        />
                      );
                    })}

                    {/* Radiální teplomapové výseče podle počtu chyb na každé hodině */}
                    {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((hour) => {
                      const count = activeClockCounts[hour] || 0;
                      if (count === 0) return null;

                      const centerDeg = (hour % 12) * 30 - 90;
                      const startDeg = centerDeg - 13;
                      const endDeg = centerDeg + 13;
                      const ratio = count / maxClockCount;
                      const rOuter = 54 + ratio * 60;
                      const isHovered = hoveredHour === hour;
                      const isDimmed = hoveredHour !== null && !isHovered;

                      const proneC =
                        positionFilter === 'S'
                          ? 0
                          : filteredSummary.clockCountsProne[hour] || 0;
                      const standC =
                        positionFilter === 'L'
                          ? 0
                          : filteredSummary.clockCountsStanding[hour] || 0;

                      const sectorColor =
                        proneC > 0 && standC === 0
                          ? 'var(--zone-i3)'
                          : standC > 0 && proneC === 0
                          ? 'var(--zone-i4)'
                          : 'var(--zone-i5p)';

                      return (
                        <g key={`wedge-${hour}`} className="pointer-events-none">
                          <path
                            d={describeRingSector(160, 160, 34, rOuter, startDeg, endDeg)}
                            fill={sectorColor}
                            opacity={isHovered ? 0.3 : isDimmed ? 0.06 : 0.14 + ratio * 0.12}
                            className="transition-opacity duration-150"
                          />
                          <path
                            d={describeArcOnly(160, 160, rOuter, startDeg, endDeg)}
                            fill="none"
                            stroke={sectorColor}
                            strokeWidth={isHovered ? '2.4' : '1.8'}
                            strokeLinecap="round"
                            opacity={isDimmed ? 0.25 : 0.85}
                            className="transition-all duration-150"
                          />
                        </g>
                      );
                    })}

                    {/* Střed biatlonového terče (čistý zásah) */}
                    <circle
                      cx="160"
                      cy="160"
                      r="30"
                      fill="var(--text-primary)"
                      opacity="0.92"
                    />
                    <circle
                      cx="160"
                      cy="160"
                      r="12"
                      fill="none"
                      stroke="var(--bg-card)"
                      strokeOpacity="0.35"
                      strokeWidth="1"
                    />
                    <line
                      x1="156"
                      y1="160"
                      x2="164"
                      y2="160"
                      stroke="var(--bg-card)"
                      strokeOpacity="0.45"
                      strokeWidth="1"
                    />
                    <line
                      x1="160"
                      y1="156"
                      x2="160"
                      y2="164"
                      stroke="var(--bg-card)"
                      strokeOpacity="0.45"
                      strokeWidth="1"
                    />

                    {/* Jednotlivé realistické zásahy (tečky) na terči */}
                    {targetShotGeometry.dots.map((dot) => {
                      const isHoveredHour = hoveredHour === dot.hour;
                      const isDimmed = hoveredHour !== null && !isHoveredHour;
                      const fill = dot.position === 'L' ? 'var(--zone-i3)' : 'var(--zone-i4)';
                      return (
                        <circle
                          key={dot.key}
                          cx={dot.x}
                          cy={dot.y}
                          r={isHoveredHour ? 4.6 : 3.7}
                          fill={fill}
                          stroke="var(--bg-card)"
                          strokeWidth="1.4"
                          opacity={isDimmed ? 0.28 : 0.96}
                          className="pointer-events-none transition-all duration-150"
                        />
                      );
                    })}

                    {/* Jemný ukazatel těžiště / směru odchylky */}
                    {targetShotGeometry.driftPoint && (
                      <g className="pointer-events-none">
                        <line
                          x1="160"
                          y1="160"
                          x2={targetShotGeometry.driftPoint.x}
                          y2={targetShotGeometry.driftPoint.y}
                          stroke="var(--zone-i5p)"
                          strokeWidth="1.5"
                          strokeDasharray="3 3"
                          opacity="0.85"
                        />
                        <circle
                          cx={targetShotGeometry.driftPoint.x}
                          cy={targetShotGeometry.driftPoint.y}
                          r="6.5"
                          fill="var(--zone-i5p)"
                          fillOpacity="0.16"
                          stroke="var(--zone-i5p)"
                          strokeWidth="1.5"
                        />
                        <line
                          x1={targetShotGeometry.driftPoint.x - 3.5}
                          y1={targetShotGeometry.driftPoint.y}
                          x2={targetShotGeometry.driftPoint.x + 3.5}
                          y2={targetShotGeometry.driftPoint.y}
                          stroke="var(--zone-i5p)"
                          strokeWidth="1.3"
                        />
                        <line
                          x1={targetShotGeometry.driftPoint.x}
                          y1={targetShotGeometry.driftPoint.y - 3.5}
                          x2={targetShotGeometry.driftPoint.x}
                          y2={targetShotGeometry.driftPoint.y + 3.5}
                          stroke="var(--zone-i5p)"
                          strokeWidth="1.3"
                        />
                      </g>
                    )}

                    {/* Čísla hodin 1–12 kolem obvodu */}
                    {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((hour) => {
                      const deg = (hour % 12) * 30 - 90;
                      const pos = polarPoint(160, 160, 134, deg);
                      const count = activeClockCounts[hour] || 0;
                      const isHovered = hoveredHour === hour;
                      const isCardinal = hour % 3 === 0;

                      return (
                        <text
                          key={`num-${hour}`}
                          x={pos.x}
                          y={pos.y + 4}
                          textAnchor="middle"
                          fill={
                            isHovered
                              ? 'var(--accent)'
                              : count > 0
                              ? 'var(--text-primary)'
                              : isCardinal
                              ? 'var(--text-secondary)'
                              : 'var(--text-muted)'
                          }
                          className={`font-mono pointer-events-none ${
                            isHovered
                              ? 'font-semibold text-[13px]'
                              : count > 0
                              ? 'font-semibold text-[12px]'
                              : isCardinal
                              ? 'font-medium text-[11px]'
                              : 'font-normal text-[10px]'
                          }`}
                        >
                          {hour}
                        </text>
                      );
                    })}

                    {/* Interaktivní neviditelné výseče pro pohodlný hover na všech 12 hodin */}
                    {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((hour) => {
                      const centerDeg = (hour % 12) * 30 - 90;
                      return (
                        <path
                          key={`hit-sector-${hour}`}
                          d={describeRingSector(
                            160,
                            160,
                            30,
                            142,
                            centerDeg - 15,
                            centerDeg + 15
                          )}
                          fill="transparent"
                          onMouseEnter={() => setHoveredHour(hour)}
                          onMouseLeave={() => setHoveredHour(null)}
                          className="cursor-pointer"
                        />
                      );
                    })}
                  </svg>
                </div>

                {/* 4 jednoduché směry */}
                <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-[var(--border-subtle)]">
                  {filteredSummary.directions.map((dir) => (
                    <div
                      key={dir.id}
                      className="rounded-[10px] bg-[var(--bg-panel)] px-3 py-2 border border-[var(--border-subtle)]"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-[var(--text-secondary)]">
                          {dir.label}{' '}
                          <span className="font-mono text-[var(--text-muted)]">
                            {dir.hoursLabel}
                          </span>
                        </span>
                        <span className="font-mono font-medium text-[var(--text-primary)]">
                          {dir.count}× ({dir.pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent)] transition-all"
                          style={{ width: `${dir.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Lidský tip / závěr */}
              <div className="mt-3 rounded-[10px] bg-[var(--bg-panel)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)] border border-[var(--border-subtle)] leading-relaxed">
                <span className="font-medium text-[var(--text-primary)] mr-1.5">
                  Shrnutí:
                </span>
                {filteredSummary.humanTip}
              </div>
            </div>

            {/* GRAFY: VÝSLEDKY POLOŽEK + VÝVOJ ČASU 1. RÁNY */}
            <div className="lg:col-span-7 bento-card p-5 flex flex-col justify-between gap-5">
              {/* Hlavička grafu + přepínač Po položkách / Po dnech */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                    Vývoj střelby — chyby &amp; časy (1. / posl. rána)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Nahoře výsledek a hodiny položek, dole průběh času 1. a poslední rány
                  </p>
                </div>

                <div className="inline-flex items-center gap-0.5 bg-[var(--bg-input)] p-1 rounded-full border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setChartMode('bouts')}
                    className={`px-3 py-1 rounded-full text-xs ${
                      chartMode === 'bouts'
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Po položkách
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('days')}
                    className={`px-3 py-1 rounded-full text-xs ${
                      chartMode === 'days'
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Po dnech
                  </button>
                </div>
              </div>

              {/* Hover info pruh */}
              <div className="min-h-[30px] flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-xs">
                {hoveredBoutIdx !== null && timeSeries[hoveredBoutIdx] ? (
                  <>
                    <span className="font-medium text-[var(--text-primary)]">
                      {timeSeries[hoveredBoutIdx].tooltipTitle}
                    </span>
                    <span className="font-mono text-[var(--text-secondary)]">
                      {timeSeries[hoveredBoutIdx].tooltipDetail}
                      {timeSeries[hoveredBoutIdx].firstSec !== null ||
                      timeSeries[hoveredBoutIdx].lastSec !== null
                        ? ` · ${formatShotTimePair(
                            timeSeries[hoveredBoutIdx].firstSec,
                            timeSeries[hoveredBoutIdx].lastSec
                          )}`
                        : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-[var(--text-muted)]">
                      Najeď myší na položku pro detailní výpis
                    </span>
                    <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[var(--zone-i1)]" />
                        Čistá (0)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[var(--zone-i3)]" />
                        Ležka
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[var(--zone-i4)]" />
                        Stojka
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* GRAF 1: SLOUPCE ÚSPĚŠNOSTI / CHYB */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="trend-section-label">
                    {chartMode === 'bouts'
                      ? 'Výsledek položek (trefené z 5 · nad sloupcem chyby & hodiny)'
                      : 'Denní úspěšnost střelby (%)'}
                  </span>
                </div>
                <div className="w-full overflow-x-auto">
                  <div className="min-w-[420px]">
                    <div className="h-[155px] flex items-end gap-2 pt-8 pb-1.5 px-2.5 rounded-[12px] bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
                      {timeSeries.map((pt, idx) => {
                        const isClean = chartMode === 'bouts' ? pt.misses === 0 : pt.accuracyPct === 100;
                        const heightPct =
                          chartMode === 'bouts'
                            ? Math.max(16, pt.accuracyPct)
                            : Math.max(14, pt.accuracyPct);
                        const barColor = isClean
                          ? 'var(--zone-i1)'
                          : pt.position === 'L'
                          ? 'var(--zone-i3)'
                          : pt.position === 'S'
                          ? 'var(--zone-i4)'
                          : 'var(--accent)';
                        const isHovered = hoveredBoutIdx === idx;

                        return (
                          <div
                            key={pt.key}
                            onMouseEnter={() => setHoveredBoutIdx(idx)}
                            onMouseLeave={() => setHoveredBoutIdx(null)}
                            className={`flex-1 min-w-[34px] h-full flex flex-col items-center justify-end cursor-pointer transition-opacity ${
                              hoveredBoutIdx === null
                                ? 'opacity-90 hover:opacity-100'
                                : isHovered
                                ? 'opacity-100'
                                : 'opacity-45'
                            }`}
                          >
                            {/* Nad sloupcem: hodiny + počet chyb */}
                            <div className="flex flex-col items-center mb-1 leading-tight">
                              {chartMode === 'bouts' && pt.clockText && (
                                <span className="text-[10px] font-mono text-[var(--text-muted)]">
                                  {pt.clockText}h
                                </span>
                              )}
                              <span
                                className={`text-xs font-mono font-medium ${
                                  isClean
                                    ? 'text-[var(--zone-i1)]'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {chartMode === 'bouts'
                                  ? `${pt.misses}`
                                  : `${Math.round(pt.accuracyPct)}%`}
                              </span>
                            </div>

                            {/* Sloupec */}
                            <div className="w-full max-w-[34px] h-[82px] flex items-end justify-center">
                              <div
                                className="w-full rounded-t-[6px] transition-all"
                                style={{
                                  height: `${heightPct}%`,
                                  backgroundColor: barColor,
                                  opacity: isHovered ? 0.98 : 0.78,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Popisky pod sloupci */}
                    <div className="flex items-start gap-2 px-2.5 pt-2">
                      {timeSeries.map((pt, idx) => {
                        const intMeta = pt.intensity
                          ? getShootingIntensityMeta(pt.intensity)
                          : null;
                        return (
                          <div
                            key={`x-${pt.key}`}
                            onMouseEnter={() => setHoveredBoutIdx(idx)}
                            onMouseLeave={() => setHoveredBoutIdx(null)}
                            className="flex-1 min-w-[34px] flex flex-col items-center gap-1 text-center"
                          >
                            {pt.position ? (
                              <>
                                <span
                                  className={`text-[10px] font-mono font-medium px-1.5 py-0.5 rounded-full ${
                                    pt.position === 'L'
                                      ? 'zone-pill-I3'
                                      : 'zone-pill-I4'
                                  }`}
                                >
                                  {pt.position}
                                  {pt.order}
                                </span>
                                {intMeta && (
                                  <span
                                    className={`text-[9px] font-mono font-medium px-1.5 py-0 rounded-full ${intMeta.badgeClass}`}
                                  >
                                    {intMeta.label}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-[10px] font-mono text-[var(--text-secondary)] truncate max-w-full">
                                {pt.label}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* GRAF 2: KŘIVKY ČASU 1. RÁNY A POSLEDNÍ RÁNY (SVG) */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-3">
                    <span className="trend-section-label">
                      Čas 1. / poslední rány (s)
                    </span>
                    <div className="flex items-center gap-2.5 text-[11px] text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                        1. rána
                      </span>
                      {validLastValues.length > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-[var(--zone-i5p)]" />
                          Posl. rána
                        </span>
                      )}
                    </div>
                  </div>
                  {(avgFirstChart !== null || avgLastChart !== null) && (
                    <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                      Průměr:{' '}
                      <strong className="font-semibold text-[var(--text-primary)]">
                        {formatShotTimePair(avgFirstChart, avgLastChart)}
                      </strong>
                    </span>
                  )}
                </div>

                {allValidTimeValues.length === 0 ? (
                  <div className="h-[115px] rounded-[12px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] flex items-center justify-center text-xs text-[var(--text-muted)]">
                    Zatím není vyplněný čas položek (formát např. 12/34).
                  </div>
                ) : (
                  <div className="rounded-[12px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2">
                    {(() => {
                      const svgW = 620;
                      const svgH = 148;
                      const padL = 34;
                      const padR = 24;
                      const padT = 22;
                      const padB = 22;
                      const innerW = svgW - padL - padR;
                      const innerH = svgH - padT - padB;

                      const yForSec = (sec: number) =>
                        padT + innerH - ((sec - minTimeChart) / timeRangeSpan) * innerH;

                      const xForIdx = (idx: number) =>
                        timeSeries.length === 1
                          ? padL + innerW / 2
                          : padL + (idx / (timeSeries.length - 1)) * innerW;

                      const plottedFirst = timeSeries
                        .map((pt, idx) =>
                          pt.firstSec !== null
                            ? { ...pt, idx, x: xForIdx(idx), y: yForSec(pt.firstSec) }
                            : null
                        )
                        .filter((p): p is NonNullable<typeof p> => p !== null);

                      const plottedLast = timeSeries
                        .map((pt, idx) =>
                          pt.lastSec !== null
                            ? { ...pt, idx, x: xForIdx(idx), y: yForSec(pt.lastSec) }
                            : null
                        )
                        .filter((p): p is NonNullable<typeof p> => p !== null);

                      const firstPolyline = plottedFirst
                        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                        .join(' ');
                      const lastPolyline = plottedLast
                        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                        .join(' ');

                      const avgFirstY = avgFirstChart !== null ? yForSec(avgFirstChart) : null;
                      const avgLastY = avgLastChart !== null ? yForSec(avgLastChart) : null;

                      return (
                        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-[152px] overflow-visible">
                          {/* Vodící linky Y */}
                          {[minTimeChart, Math.round((minTimeChart + maxTimeChart) / 2), maxTimeChart].map(
                            (tick) => {
                              const y = yForSec(tick);
                              return (
                                <g key={tick}>
                                  <line
                                    x1={padL}
                                    y1={y}
                                    x2={svgW - padR}
                                    y2={y}
                                    stroke="var(--border-subtle)"
                                    strokeWidth="1"
                                  />
                                  <text
                                    x={padL - 6}
                                    y={y + 3}
                                    textAnchor="end"
                                    fill="var(--text-muted)"
                                    className="font-mono text-[10px]"
                                  >
                                    {tick}s
                                  </text>
                                </g>
                              );
                            }
                          )}

                          {/* Průměrové čárkované čáry */}
                          {avgFirstY !== null && (
                            <line
                              x1={padL}
                              y1={avgFirstY}
                              x2={svgW - padR}
                              y2={avgFirstY}
                              stroke="var(--accent)"
                              strokeWidth="1"
                              strokeDasharray="4 4"
                              opacity="0.45"
                            />
                          )}
                          {avgLastY !== null && (
                            <line
                              x1={padL}
                              y1={avgLastY}
                              x2={svgW - padR}
                              y2={avgLastY}
                              stroke="var(--zone-i5p)"
                              strokeWidth="1"
                              strokeDasharray="4 4"
                              opacity="0.4"
                            />
                          )}

                          {/* Svislé úsečky propojující 1. ránu a poslední ránu v každé položce */}
                          {timeSeries.map((pt, idx) => {
                            if (pt.firstSec === null || pt.lastSec === null) return null;
                            const x = xForIdx(idx);
                            const y1 = yForSec(pt.firstSec);
                            const y2 = yForSec(pt.lastSec);
                            const isHovered = hoveredBoutIdx === idx;
                            return (
                              <line
                                key={`span-${pt.key}`}
                                x1={x}
                                y1={y1}
                                x2={x}
                                y2={y2}
                                stroke={isHovered ? 'var(--accent)' : 'var(--border-strong)'}
                                strokeWidth={isHovered ? '2' : '1.25'}
                                opacity={isHovered ? 0.85 : 0.6}
                              />
                            );
                          })}

                          {/* Spojnice bodů: poslední rána */}
                          {plottedLast.length > 1 && (
                            <polyline
                              fill="none"
                              stroke="var(--zone-i5p)"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={lastPolyline}
                            />
                          )}

                          {/* Spojnice bodů: 1. rána */}
                          {plottedFirst.length > 1 && (
                            <polyline
                              fill="none"
                              stroke="var(--accent)"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={firstPolyline}
                            />
                          )}

                          {/* Body poslední rány */}
                          {plottedLast.map((p) => {
                            const isHovered = hoveredBoutIdx === p.idx;
                            return (
                              <g
                                key={`tlast-${p.key}`}
                                onMouseEnter={() => setHoveredBoutIdx(p.idx)}
                                onMouseLeave={() => setHoveredBoutIdx(null)}
                                className="cursor-pointer"
                              >
                                <circle
                                  cx={p.x}
                                  cy={p.y}
                                  r={isHovered ? 5.5 : 4}
                                  fill="var(--zone-i5p)"
                                  stroke="var(--bg-card)"
                                  strokeWidth="1.6"
                                />
                                {(plottedLast.length <= 12 || isHovered) && (
                                  <text
                                    x={p.x}
                                    y={p.y - 8}
                                    textAnchor="middle"
                                    fill="var(--zone-i5p)"
                                    className="font-mono text-[10px] font-medium"
                                  >
                                    {p.lastSec}s
                                  </text>
                                )}
                              </g>
                            );
                          })}

                          {/* Body 1. rány */}
                          {plottedFirst.map((p) => {
                            const dotFill =
                              p.position === 'L'
                                ? 'var(--zone-i3)'
                                : p.position === 'S'
                                ? 'var(--zone-i4)'
                                : 'var(--accent)';
                            const isHovered = hoveredBoutIdx === p.idx;
                            const hasLastToo = p.lastSec !== null;
                            return (
                              <g
                                key={`tpt-${p.key}`}
                                onMouseEnter={() => setHoveredBoutIdx(p.idx)}
                                onMouseLeave={() => setHoveredBoutIdx(null)}
                                className="cursor-pointer"
                              >
                                <circle
                                  cx={p.x}
                                  cy={p.y}
                                  r={isHovered ? 5.8 : 4.2}
                                  fill={dotFill}
                                  stroke="var(--bg-card)"
                                  strokeWidth="1.6"
                                />
                                {(plottedFirst.length <= 12 || isHovered) && (
                                  <text
                                    x={p.x}
                                    y={hasLastToo ? p.y + 14 : p.y - 8}
                                    textAnchor="middle"
                                    fill="var(--text-primary)"
                                    className="font-mono text-[10px] font-medium"
                                  >
                                    {p.firstSec}s
                                  </text>
                                )}
                              </g>
                            );
                          })}
                        </svg>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4. SPODNÍ ŘÁDEK: SROVNÁNÍ LEŽKA VS STOJKA + PŘEHLED ZÁZNAMŮ */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* SROVNÁNÍ LEŽKA VS STOJKA + PODLE INTENZITY */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bento-card p-5 space-y-4">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                    Ležka vs. Stojka
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Jednoduché srovnání obou poloh za vybrané období
                  </p>
                </div>

                {(
                  [
                    {
                      title: 'Ležka (L)',
                      stats: periodSummary.prone,
                      badgeClass: 'zone-pill-I3',
                      barColor: 'var(--zone-i3)',
                    },
                    {
                      title: 'Stojka (S)',
                      stats: periodSummary.standing,
                      badgeClass: 'zone-pill-I4',
                      barColor: 'var(--zone-i4)',
                    },
                  ] as const
                ).map((row) => (
                  <div
                    key={row.title}
                    className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${row.badgeClass}`}
                      >
                        {row.title}
                      </span>
                      <span className="font-mono text-base font-semibold text-[var(--text-primary)]">
                        {row.stats.accuracyPct !== null ? `${row.stats.accuracyPct} %` : '–'}
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${row.stats.accuracyPct ?? 0}%`,
                          backgroundColor: row.barColor,
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                      <div className="rounded-[8px] bg-[var(--bg-card)] py-1.5 px-2 border border-[var(--border-subtle)]">
                        <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                          Čisté
                        </div>
                        <div className="font-mono text-xs font-medium text-[var(--text-primary)] mt-0.5">
                          {row.stats.cleanBouts} / {row.stats.bouts}
                        </div>
                      </div>
                      <div className="rounded-[8px] bg-[var(--bg-card)] py-1.5 px-2 border border-[var(--border-subtle)]">
                        <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                          Ø 1./posl.
                        </div>
                        <div className="font-mono text-xs font-medium text-[var(--text-primary)] mt-0.5">
                          {formatShotTimePair(
                            row.stats.avgFirstShotSec,
                            row.stats.avgLastShotSec
                          )}
                        </div>
                      </div>
                      <div className="rounded-[8px] bg-[var(--bg-card)] py-1.5 px-2 border border-[var(--border-subtle)]">
                        <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                          Nejčastěji
                        </div>
                        <div className="font-mono text-xs font-medium text-[var(--text-primary)] mt-0.5">
                          {row.stats.topClockHour ? `${row.stats.topClockHour.hour} h` : '–'}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* STŘELBA PODLE INTENZITY ZATÍŽENÍ (DOHROMADY + VŠECHNY INTENZITY) */}
              <div className="bento-card p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                      Podle intenzity zatížení
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Celková úspěšnost, Ležka, Stojka i časy ve všech intenzitách a dohromady
                    </p>
                  </div>
                  {intensityFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setIntensityFilter('all')}
                      className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                    >
                      Zrušit filtr ✕
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {/* Řádek: DOHROMADY (VŠECHNY INTENZITY) */}
                  <button
                    type="button"
                    onClick={() => setIntensityFilter('all')}
                    className={`w-full text-left rounded-[12px] border p-3.5 ${
                      intensityFilter === 'all'
                        ? 'border-[var(--accent-border)] bg-[var(--accent-column)] shadow-[var(--glow-active)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--border-default)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-[var(--accent-soft)] text-[var(--accent)]">
                          Dohromady
                        </span>
                        <span className="text-xs font-medium text-[var(--text-primary)]">
                          Všechny intenzity
                        </span>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                        {periodSummary.total.accuracyPct !== null
                          ? `${periodSummary.total.accuracyPct} %`
                          : '–'}
                      </span>
                    </div>

                    <div className="mt-2.5 h-1.5 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all"
                        style={{
                          width: `${periodSummary.total.accuracyPct ?? 0}%`,
                        }}
                      />
                    </div>

                    <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                      <div className="rounded-[8px] bg-[var(--bg-card)] px-2 py-1 border border-[var(--border-subtle)]">
                        <span className="text-[var(--zone-i3)] font-medium">L: </span>
                        <span className="font-medium text-[var(--text-primary)]">
                          {periodSummary.prone.accuracyPct !== null
                            ? `${periodSummary.prone.accuracyPct}%`
                            : '–'}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)] ml-1">
                          ({periodSummary.prone.bouts}p)
                        </span>
                      </div>
                      <div className="rounded-[8px] bg-[var(--bg-card)] px-2 py-1 border border-[var(--border-subtle)]">
                        <span className="text-[var(--zone-i4)] font-medium">S: </span>
                        <span className="font-medium text-[var(--text-primary)]">
                          {periodSummary.standing.accuracyPct !== null
                            ? `${periodSummary.standing.accuracyPct}%`
                            : '–'}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)] ml-1">
                          ({periodSummary.standing.bouts}p)
                        </span>
                      </div>
                      <div className="rounded-[8px] bg-[var(--bg-card)] px-2 py-1 border border-[var(--border-subtle)] text-right">
                        <span className="text-[var(--text-muted)]">Ø </span>
                        <span className="font-medium text-[var(--text-primary)]">
                          {formatShotTimePair(
                            periodSummary.total.avgFirstShotSec,
                            periodSummary.total.avgLastShotSec,
                            false
                          )}
                        </span>
                      </div>
                    </div>
                  </button>

                  {periodSummary.allIntensities.map((row) => {
                    const active = intensityFilter === row.intensity;
                    return (
                      <button
                        key={row.intensity}
                        type="button"
                        onClick={() =>
                          setIntensityFilter(active ? 'all' : row.intensity)
                        }
                        className={`w-full text-left rounded-[12px] border p-3.5 ${
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-column)] shadow-[var(--glow-active)]'
                            : row.bouts > 0
                            ? 'border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-[var(--border-default)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] opacity-65 hover:opacity-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-medium ${row.badgeClass}`}
                            >
                              {row.label}
                            </span>
                            <span className="text-xs font-medium text-[var(--text-primary)]">
                              {row.shortDesc}
                            </span>
                            <span className="text-[11px] font-mono text-[var(--text-muted)]">
                              {row.bouts} pol. · {row.cleanBouts}× čistá
                            </span>
                          </div>
                          <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                            {row.accuracyPct !== null ? `${row.accuracyPct} %` : '–'}
                          </span>
                        </div>

                        <div className="mt-2.5 h-1.5 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${row.accuracyPct ?? 0}%`,
                              backgroundColor: row.barColor,
                            }}
                          />
                        </div>

                        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                          <div className="rounded-[8px] bg-[var(--bg-card)] px-2 py-1 border border-[var(--border-subtle)]">
                            <span className="text-[var(--zone-i3)] font-medium">L: </span>
                            <span className="font-medium text-[var(--text-primary)]">
                              {row.prone.accuracyPct !== null ? `${row.prone.accuracyPct}%` : '–'}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)] ml-1">
                              ({row.prone.bouts}p)
                            </span>
                          </div>
                          <div className="rounded-[8px] bg-[var(--bg-card)] px-2 py-1 border border-[var(--border-subtle)]">
                            <span className="text-[var(--zone-i4)] font-medium">S: </span>
                            <span className="font-medium text-[var(--text-primary)]">
                              {row.standing.accuracyPct !== null
                                ? `${row.standing.accuracyPct}%`
                                : '–'}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)] ml-1">
                              ({row.standing.bouts}p)
                            </span>
                          </div>
                          <div className="rounded-[8px] bg-[var(--bg-card)] px-2 py-1 border border-[var(--border-subtle)] text-right">
                            <span className="text-[var(--text-muted)]">Ø </span>
                            <span className="font-medium text-[var(--text-primary)]">
                              {formatShotTimePair(
                                row.avgFirstShotSec,
                                row.avgLastShotSec,
                                false
                              )}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* PŘEHLED ZAPSANÝCH DNŮ A POLOŽEK */}
            <div className="lg:col-span-7 bento-card p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                    Zapsané tréninkové střelby
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Kliknutím na den se přesuneš přímo k úpravě v deníku
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {[...dayAggregates].reverse().map((dayAgg) => (
                  <div
                    key={dayAgg.dateIso}
                    className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onJumpToDay(dayAgg.dateIso)}
                        className="flex items-baseline gap-2 group text-left"
                      >
                        <span className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                          {dayAgg.dayName} {dayAgg.dateShort}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--text-muted)] group-hover:text-[var(--accent)]">
                          Upravit →
                        </span>
                      </button>

                      <div className="flex items-center gap-3 text-xs font-mono text-[var(--text-secondary)]">
                        <span>{dayAgg.bouts.length} pol.</span>
                        <span className="text-[var(--text-primary)] font-semibold">
                          {dayAgg.accuracyPct} %
                        </span>
                        {(dayAgg.avgFirstShotSec !== null ||
                          dayAgg.avgLastShotSec !== null) && (
                          <span>
                            Ø{' '}
                            {formatShotTimePair(
                              dayAgg.avgFirstShotSec,
                              dayAgg.avgLastShotSec
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Kompaktní kartičky položek ve stejném stylu jako v levém sloupci */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {dayAgg.bouts.map((b, bIdx) => {
                        const missesNum = b.misses === '' ? null : Number(b.misses);
                        const hoursParsed = parseClockHours(b.clockPositions);
                        return (
                          <div
                            key={`${dayAgg.dateIso}-${b.id}-${bIdx}`}
                            className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 py-2 flex items-center justify-between gap-2"
                          >
                            {/* Vlevo: nad výsledkem hodiny, pod nimi výsledek */}
                            <div className="flex flex-col items-center min-w-[34px]">
                              <span className="text-[10px] font-mono text-[var(--text-muted)] leading-tight min-h-[14px]">
                                {hoursParsed.length > 0
                                  ? `${hoursParsed.join(',')}h`
                                  : missesNum === 0
                                  ? '·'
                                  : '–'}
                              </span>
                              <span
                                className={`text-base font-mono font-semibold leading-tight ${
                                  missesNum === 0
                                    ? 'text-[var(--zone-i1)]'
                                    : missesNum !== null && missesNum >= 3
                                    ? 'text-[var(--zone-i5p)]'
                                    : missesNum === 2
                                    ? 'text-[var(--zone-i4)]'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {missesNum === null ? '–' : missesNum}
                              </span>
                            </div>

                            {/* Vpravo: poloha (L/S) + intenzita + vedle výsledku čas 1. rány */}
                            <div className="flex flex-col items-end justify-between pl-2 border-l border-[var(--border-subtle)] flex-1">
                              <div className="flex items-center gap-1">
                                <span
                                  className={`text-[10px] font-mono font-medium px-1.5 py-0.2 rounded-full ${
                                    b.position === 'L'
                                      ? 'zone-pill-I3'
                                      : 'zone-pill-I4'
                                  }`}
                                >
                                  {b.position}
                                </span>
                                {(() => {
                                  const intMeta = getShootingIntensityMeta(b.intensity);
                                  if (!intMeta) return null;
                                  return (
                                    <span
                                      className={`text-[9px] font-mono font-medium px-1.5 py-0.2 rounded-full ${intMeta.badgeClass}`}
                                    >
                                      {intMeta.label}
                                    </span>
                                  );
                                })()}
                              </div>
                              <span className="text-[11px] font-mono text-[var(--text-secondary)] mt-0.5">
                                {b.firstShotTime ? `${b.firstShotTime}s` : '–'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
            </>
          )}
        </>
      )}
    </div>
  );
};
