import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  HeartPulse,
  Printer,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { HeartRateZonesConfig, UserProfile } from '../../types/auth';
import { PHASE_COLOR_STYLES } from '../../types/terminovka';
import { DayRecord, SportConfig } from '../../types/training';
import {
  formatMinutesToHours,
  INTENSITY_ZONES,
} from '../../config/trainingConfig';
import { getSeasonStartYear } from '../../data/defaultTerminovka';
import { getZoneHrLabel } from '../../utils/authStorage';
import {
  buildDemoSeasonData,
  computeSeasonAnalytics,
  CZECH_MONTH_SHORT,
  exportSeasonAnalyticsCsv,
  getAvailableSeasonYears,
  HeatmapDayCell,
} from '../../utils/seasonAnalyticsUtils';
import { formatShotTimePair } from '../../utils/shootingUtils';
import { formatDateRangeCz } from '../../utils/terminovkaUtils';

interface SeasonAnalyticsViewProps {
  daysMap: Record<string, DayRecord>;
  sports: SportConfig[];
  userProfile: UserProfile;
  hrZones?: HeartRateZonesConfig;
  onJumpToDay: (isoDate: string) => void;
  onOpenShootingTab: () => void;
  onOpenTerminovkaTab: () => void;
}

type ScopeMode = 'season' | 'all';
type BarGranularity = 'monthly' | 'weekly';
type StackMode = 'zones' | 'sports';
type WellnessMetric = 'hr' | 'rpe' | 'sleep' | 'readiness';

function formatHoursDecimal(minutes: number): string {
  if (!minutes || minutes <= 0) return '0 h';
  const hrs = Math.round((minutes / 60) * 10) / 10;
  return `${hrs} h`;
}

function getHeatmapCellStyle(cell: HeatmapDayCell): React.CSSProperties {
  if (!cell.inSeason) {
    return { backgroundColor: 'transparent', opacity: 0 };
  }
  if (cell.sick && cell.totalMinutes === 0) {
    return {
      backgroundColor: 'var(--zone-i4-bg)',
      border: '1px solid var(--zone-i4)',
    };
  }
  if (cell.totalMinutes <= 0) {
    return { backgroundColor: 'var(--bg-input)' };
  }
  // Intenzita barvy podle minut tréninku za den
  if (cell.totalMinutes < 45) {
    return { backgroundColor: 'rgba(124, 109, 242, 0.24)' };
  }
  if (cell.totalMinutes < 90) {
    return { backgroundColor: 'rgba(124, 109, 242, 0.48)' };
  }
  if (cell.totalMinutes < 140) {
    return { backgroundColor: 'rgba(124, 109, 242, 0.74)' };
  }
  return { backgroundColor: 'var(--accent)' };
}

export const SeasonAnalyticsView: React.FC<SeasonAnalyticsViewProps> = ({
  daysMap,
  sports,
  userProfile,
  hrZones,
  onJumpToDay,
  onOpenShootingTab,
  onOpenTerminovkaTab,
}) => {
  const defaultSeasonYear = useMemo(() => getSeasonStartYear(new Date()), []);
  const availableYears = useMemo(
    () => getAvailableSeasonYears(daysMap),
    [daysMap]
  );

  const [seasonStartYear, setSeasonStartYear] = useState<number>(defaultSeasonYear);
  const [scope, setScope] = useState<ScopeMode>('season');
  const [sportFilterId, setSportFilterId] = useState<string>('all');
  const [granularity, setGranularity] = useState<BarGranularity>('monthly');
  const [stackMode, setStackMode] = useState<StackMode>('zones');
  const [wellnessMetric, setWellnessMetric] = useState<WellnessMetric>('hr');
  const [demoPreview, setDemoPreview] = useState<boolean>(false);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);
  const [hoveredSportId, setHoveredSportId] = useState<string | null>(null);
  const [hoveredHeatCell, setHoveredHeatCell] = useState<HeatmapDayCell | null>(
    null
  );

  const demoBundle = useMemo(
    () => (demoPreview ? buildDemoSeasonData(seasonStartYear) : null),
    [demoPreview, seasonStartYear]
  );

  const activeDaysMap = demoBundle ? demoBundle.daysMap : daysMap;
  const activeSports = demoBundle ? demoBundle.sports : sports;

  // Pokud vybraný sport po přepnutí demo/real neexistuje, fallback na 'all'
  const effectiveSportFilter =
    sportFilterId === 'all' || activeSports.some((s) => s.id === sportFilterId)
      ? sportFilterId
      : 'all';

  const analytics = useMemo(
    () =>
      computeSeasonAnalytics({
        daysMap: activeDaysMap,
        sports: activeSports,
        seasonStartYear,
        scope,
        sportFilterId: effectiveSportFilter,
      }),
    [activeDaysMap, activeSports, seasonStartYear, scope, effectiveSportFilter]
  );

  // Zjistíme, zda má uživatel vůbec nějaká data v jiných sezónách
  const hasAnyRealDataAnywhere = useMemo(() => {
    return Object.keys(daysMap).length > 0;
  }, [daysMap]);

  const weeklyTargetHours =
    typeof userProfile.weeklyTargetHours === 'number' &&
    userProfile.weeklyTargetHours > 0
      ? userProfile.weeklyTargetHours
      : null;

  const hasData =
    analytics.totalLoadMinutes > 0 ||
    analytics.recordedDaysCount > 0 ||
    analytics.shooting.shots > 0;

  // Data pro hlavní sloupcový graf (měsíční nebo týdenní)
  const chartBars = useMemo(() => {
    if (granularity === 'weekly') {
      return analytics.weekly.map((w) => ({
        key: w.mondayIso,
        label: w.label,
        fullLabel: `Týden ${w.weekNumber} (${w.rangeLabel})`,
        totalMinutes: w.totalMinutes,
        zoneMinutes: w.zoneMinutes,
        sportMinutes: w.sportMinutes,
        dzDays: w.dzDays,
        jzUnits: w.jzUnits,
        raceDays: w.raceDays,
        sickDays: w.sickDays,
        shootingShots: w.shootingShots,
        shootingAccuracyPct: w.shootingAccuracyPct,
        jumpDate: w.mondayIso,
      }));
    }
    return analytics.monthly.map((m) => ({
      key: m.key,
      label: m.shortLabel,
      fullLabel: m.fullLabel,
      totalMinutes: m.totalMinutes,
      zoneMinutes: m.zoneMinutes,
      sportMinutes: m.sportMinutes,
      dzDays: m.dzDays,
      jzUnits: m.jzUnits,
      raceDays: m.raceDays,
      sickDays: m.sickDays,
      shootingShots: m.shootingShots,
      shootingAccuracyPct: m.shootingAccuracyPct,
      jumpDate: `${m.key}-01`,
    }));
  }, [analytics.monthly, analytics.weekly, granularity]);

  const maxBarMinutes = useMemo(() => {
    const maxData = Math.max(60, ...chartBars.map((b) => b.totalMinutes));
    const targetMin =
      granularity === 'weekly' && weeklyTargetHours ? weeklyTargetHours * 60 : 0;
    const rawMax = Math.max(maxData, targetMin);
    // Zaokrouhlíme na celé hodiny pro čistou osu Y
    const hoursCeil = Math.ceil(rawMax / 60);
    const step = hoursCeil <= 10 ? 2 : hoursCeil <= 25 ? 5 : hoursCeil <= 60 ? 10 : 20;
    return Math.ceil(hoursCeil / step) * step * 60;
  }, [chartBars, granularity, weeklyTargetHours]);

  const activeHoveredBar =
    hoveredBarIdx !== null && chartBars[hoveredBarIdx]
      ? chartBars[hoveredBarIdx]
      : null;

  // Výpočet segmentů pro Donut graf sportů
  const donutSegments = useMemo(() => {
    const total = analytics.sportStats.reduce((s, x) => s + x.totalMinutes, 0);
    if (total <= 0) return [];
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return analytics.sportStats
      .filter((s) => s.totalMinutes > 0)
      .map((item) => {
        const fraction = item.totalMinutes / total;
        const dash = fraction * circumference;
        const seg = {
          ...item,
          dash,
          gap: circumference - dash,
          offset,
          circumference,
          radius,
        };
        offset += dash;
        return seg;
      });
  }, [analytics.sportStats]);

  // Měsíční popisky pro heatmapu
  const heatmapMonthLabels = useMemo(() => {
    const labels: Array<{ colIdx: number; label: string }> = [];
    let lastMonth = -1;
    analytics.heatmapWeeks.forEach((col, colIdx) => {
      const firstInSeason = col.find((c) => c.inSeason);
      if (firstInSeason && firstInSeason.monthIndex !== lastMonth) {
        labels.push({
          colIdx,
          label: CZECH_MONTH_SHORT[firstInSeason.monthIndex],
        });
        lastMonth = firstInSeason.monthIndex;
      }
    });
    return labels;
  }, [analytics.heatmapWeeks]);

  // Wellness datová řada
  const wellnessSeries = useMemo(() => {
    return analytics.monthly.map((m) => {
      let value: number | null = null;
      if (wellnessMetric === 'hr') value = m.avgMorningHr;
      else if (wellnessMetric === 'rpe') value = m.avgRpe;
      else if (wellnessMetric === 'sleep') value = m.avgSleepHours;
      else value = m.avgReadiness;
      return {
        key: m.key,
        label: m.shortLabel,
        fullLabel: m.fullLabel,
        value,
      };
    });
  }, [analytics.monthly, wellnessMetric]);

  const wellnessConfig: Record<
    WellnessMetric,
    { label: string; unit: string; color: string; minFloor?: number; maxCeil?: number }
  > = {
    hr: { label: 'Ranní TF', unit: 'bpm', color: 'var(--zone-i5p)' },
    rpe: { label: 'RPE zátěž', unit: '/ 10', color: 'var(--zone-i4)', minFloor: 0, maxCeil: 10 },
    sleep: { label: 'Spánek', unit: 'h', color: 'var(--zone-i3)', minFloor: 4, maxCeil: 11 },
    readiness: {
      label: 'Připravenost',
      unit: '/ 5',
      color: 'var(--zone-i1)',
      minFloor: 1,
      maxCeil: 5,
    },
  };

  const activeWellnessMeta = wellnessConfig[wellnessMetric];
  const validWellnessVals = wellnessSeries
    .map((p) => p.value)
    .filter((v): v is number => v !== null);
  const wMin =
    activeWellnessMeta.minFloor !== undefined
      ? activeWellnessMeta.minFloor
      : validWellnessVals.length > 0
      ? Math.max(30, Math.floor(Math.min(...validWellnessVals) - 4))
      : 40;
  const wMax =
    activeWellnessMeta.maxCeil !== undefined
      ? activeWellnessMeta.maxCeil
      : validWellnessVals.length > 0
      ? Math.ceil(Math.max(...validWellnessVals) + 4)
      : 75;
  const wSpan = Math.max(1, wMax - wMin);

  const totalRegenMinutes =
    analytics.activeRegenMinutes + analytics.passiveRegenMinutes;
  const activeRegenShare =
    totalRegenMinutes > 0
      ? Math.round((analytics.activeRegenMinutes / totalRegenMinutes) * 100)
      : 0;

  return (
    <div className="space-y-5 pb-12">
      {/* 1. HORNÍ LIŠTA S VÝBĚREM SEZÓNY, FILTRY A EXPORTEM */}
      <section className="bento-panel p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Analytika sezóny
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
              {scope === 'all' ? 'Všechna data' : `Sezóna ${analytics.bounds.label}`}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-input)] border border-[var(--border-subtle)]">
              {analytics.activeTrainingDays} trén. dnů
            </span>
            {demoPreview && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium zone-pill-I4 border border-[var(--zone-i4)]/30">
                <Sparkles className="w-3 h-3" />
                Ukázkový náhled (bez uložení)
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {scope === 'all'
              ? 'Souhrnný přehled všech zapsaných tréninků, intenzitních pásem, střelby a regenerace napříč všemi sezónami.'
              : `Kompletní vyhodnocení biatlonové sezóny (${analytics.bounds.rangeText}) propojené s deníkem Skutečnost, Střelbou a fázemi z Termínovky.`}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {/* Přepínač sezóny */}
          <div className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1">
            <button
              type="button"
              onClick={() => {
                setScope('season');
                setSeasonStartYear((y) => y - 1);
              }}
              title="Předchozí sezóna"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              aria-label="Výběr sezóny"
              value={seasonStartYear}
              onChange={(e) => {
                setScope('season');
                setSeasonStartYear(Number(e.target.value));
              }}
              className="px-2 py-1 text-xs font-mono font-medium rounded-full bg-transparent text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              {Array.from(
                new Set([
                  ...availableYears,
                  defaultSeasonYear - 1,
                  defaultSeasonYear,
                  defaultSeasonYear + 1,
                  seasonStartYear,
                ])
              )
                .sort((a, b) => b - a)
                .map((yr) => (
                  <option
                    key={yr}
                    value={yr}
                    className="bg-[var(--bg-card)] text-[var(--text-primary)]"
                  >
                    {yr}/{String(yr + 1).slice(-2)}
                  </option>
                ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setScope('season');
                setSeasonStartYear((y) => y + 1);
              }}
              title="Další sezóna"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Rozsah: Sezóna / Vše */}
          <div className="inline-flex items-center gap-0.5 bg-[var(--bg-input)] p-1 rounded-full border border-[var(--border-subtle)]">
            {(
              [
                { id: 'season', label: 'Celá sezóna' },
                { id: 'all', label: 'Vše' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={`px-3 py-1 rounded-full text-xs ${
                  scope === opt.id
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-normal'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Přepínač ukázkových dat (pouze v paměti) */}
          <button
            type="button"
            onClick={() => setDemoPreview((prev) => !prev)}
            title="Zobrazí ukázkovou biatlonovou sezónu pro prezentaci bez přepsání tvých skutečných dat"
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border ${
              demoPreview
                ? 'zone-pill-I4 border-[var(--zone-i4)]/40'
                : 'border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {demoPreview ? 'Ukončit ukázku' : 'Ukázka sezóny'}
          </button>

          <button
            type="button"
            onClick={() => exportSeasonAnalyticsCsv(analytics)}
            disabled={!hasData}
            title="Exportovat sezónní přehled do CSV"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-45"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            title="Tisk / Export do PDF"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF
          </button>
        </div>
      </section>

      {/* FILTR SPORTŮ (pokud je k dispozici více sportů) */}
      {activeSports.length > 1 && hasData && (
        <div className="no-print bento-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="trend-section-label">Filtr sportu:</span>
            <span className="text-xs font-medium text-[var(--text-primary)]">
              {effectiveSportFilter === 'all'
                ? 'Všechny sporty dohromady'
                : activeSports.find((s) => s.id === effectiveSportFilter)?.name}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSportFilterId('all')}
              className={`px-3 py-1 rounded-full text-xs border ${
                effectiveSportFilter === 'all'
                  ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)] shadow-[var(--glow-active)] font-medium'
                  : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              Všechny sporty
            </button>
            {activeSports.map((sport) => {
              const active = effectiveSportFilter === sport.id;
              return (
                <button
                  key={sport.id}
                  type="button"
                  onClick={() => setSportFilterId(active ? 'all' : sport.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs border ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)] shadow-[var(--glow-active)] font-medium'
                      : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: sport.accentColor }}
                  />
                  {sport.shortName}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* PRÁZDNÝ STAV */}
      {!hasData ? (
        <section className="bento-card p-10 text-center space-y-3.5">
          <div className="w-12 h-12 mx-auto rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent)]">
            <BarChart3 className="w-5 h-5" />
          </div>
          <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            V sezóně {analytics.bounds.label} zatím nejsou žádné tréninkové záznamy
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
            Jakmile zapíšeš minuty v intenzitních zónách, regeneraci, ranní TF, spánek nebo střelbu v záložce{' '}
            <strong className="font-medium text-[var(--text-primary)]">Skutečnost</strong>, zde se automaticky spočítá celá sezóna po měsících, týdnech i tréninkových fázích.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onJumpToDay(new Date().toISOString().slice(0, 10))}
              className="px-4 py-2 rounded-full text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] shadow-[var(--glow-active)]"
            >
              Zapsat trénink ve Skutečnosti
            </button>
            <button
              type="button"
              onClick={() => setDemoPreview(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--zone-i4)]" />
              Zobrazit ukázkovou sezónu (náhled)
            </button>
            {scope === 'season' && hasAnyRealDataAnywhere && (
              <button
                type="button"
                onClick={() => setScope('all')}
                className="px-4 py-2 rounded-full text-xs font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]"
              >
                Zobrazit všechna data
              </button>
            )}
          </div>
        </section>
      ) : (
        <>
          {/* 2. ŠEST HLAVNÍCH KPI KARET SEZÓNY */}
          <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
            {/* KPI 1: Celkový objem */}
            <div className="bento-card p-4">
              <div className="flex items-center justify-between gap-1.5">
                <span className="trend-section-label">Celkový objem</span>
                <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
              </div>
              <div className="mt-2 text-2xl font-mono font-semibold tracking-tight text-[var(--text-primary)]">
                {formatMinutesToHours(analytics.totalLoadMinutes)}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                Ø {formatMinutesToHours(analytics.avgWeeklyMinutes)} / týd
                {weeklyTargetHours ? ` · cíl ${weeklyTargetHours} h` : ''}
              </div>
            </div>

            {/* KPI 2: DZ / JZ */}
            <div className="bento-card p-4">
              <div className="flex items-center justify-between gap-1.5">
                <span className="trend-section-label">Dny / Jednotky</span>
                <Activity className="w-3.5 h-3.5 text-[var(--zone-i3)]" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-mono font-semibold tracking-tight text-[var(--text-primary)]">
                  {analytics.dzDays}
                </span>
                <span className="text-xs font-mono text-[var(--text-muted)]">DZ</span>
                <span className="text-[var(--text-muted)]">·</span>
                <span className="text-lg font-mono font-semibold text-[var(--text-secondary)]">
                  {analytics.jzUnits}
                </span>
                <span className="text-xs font-mono text-[var(--text-muted)]">JZ</span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                {analytics.activeWeeksCount} akt. týdnů · Ø {analytics.avgSessionMinutes} min/JZ
              </div>
            </div>

            {/* KPI 3: Polarizace */}
            <div className="bento-card p-4">
              <div className="flex items-center justify-between gap-1.5">
                <span className="trend-section-label">Aerobní / Intenz.</span>
                <Flame className="w-3.5 h-3.5 text-[var(--zone-i5)]" />
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-mono font-semibold tracking-tight text-[var(--zone-i1)]">
                  {Math.round(analytics.lowIntensityPct)}%
                </span>
                <span className="text-xs text-[var(--text-muted)]">/</span>
                <span className="text-lg font-mono font-semibold text-[var(--zone-i5)]">
                  {Math.round(analytics.midIntensityPct + analytics.highIntensityPct)}%
                </span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                VOL–I2 vs I3–I6 ({formatHoursDecimal(analytics.midIntensityMinutes + analytics.highIntensityMinutes)})
              </div>
            </div>

            {/* KPI 4: Závody & Nemoc */}
            <div className="bento-card p-4">
              <div className="flex items-center justify-between gap-1.5">
                <span className="trend-section-label">Závody & Nemoc</span>
                <Trophy className="w-3.5 h-3.5 text-[var(--zone-i5p)]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="inline-flex items-baseline gap-1">
                  <span className="text-2xl font-mono font-semibold tracking-tight text-[var(--zone-i5p)]">
                    {analytics.raceDays}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">záv.</span>
                </span>
                <span className="text-[var(--border-strong)]">|</span>
                <span className="inline-flex items-baseline gap-1">
                  <span className="text-xl font-mono font-semibold text-[var(--zone-i4)]">
                    {analytics.sickDays}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">nem.</span>
                </span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                {analytics.highlights.longestStreakDays > 0
                  ? `Max série: ${analytics.highlights.longestStreakDays} dnů`
                  : 'Evidence startů a výpadků'}
              </div>
            </div>

            {/* KPI 5: Střelba sezóny */}
            <button
              type="button"
              onClick={onOpenShootingTab}
              className="bento-card p-4 text-left hover:border-[var(--accent-border)] group"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="trend-section-label group-hover:text-[var(--accent)]">
                  Střelba sezóny
                </span>
                <Target className="w-3.5 h-3.5 text-[var(--zone-i3)]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-mono font-semibold tracking-tight text-[var(--text-primary)]">
                  {analytics.shooting.accuracyPct !== null
                    ? `${analytics.shooting.accuracyPct}%`
                    : '—'}
                </span>
                {analytics.shooting.shots > 0 && (
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    {analytics.shooting.shots} ran
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                L {analytics.shooting.proneAccuracyPct !== null ? `${analytics.shooting.proneAccuracyPct}%` : '–'} · S{' '}
                {analytics.shooting.standingAccuracyPct !== null ? `${analytics.shooting.standingAccuracyPct}%` : '–'}
              </div>
            </button>

            {/* KPI 6: Regenerace & Spánek */}
            <div className="bento-card p-4">
              <div className="flex items-center justify-between gap-1.5">
                <span className="trend-section-label">Regen & Spánek</span>
                <HeartPulse className="w-3.5 h-3.5 text-[var(--zone-vol)]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-mono font-semibold tracking-tight text-[var(--text-primary)]">
                  {formatMinutesToHours(totalRegenMinutes)}
                </span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                {analytics.avgSleepHours !== null
                  ? `Ø spánek ${analytics.avgSleepHours} h`
                  : 'Spánek nevyplněn'}
                {analytics.avgMorningHr !== null ? ` · TF ${analytics.avgMorningHr}` : ''}
              </div>
            </div>
          </section>

          {/* 3. HLAVNÍ GRAF: MĚSÍČNÍ / TÝDENNÍ VÝVOJ OBJEMU PODLE ZÓN NEBO SPORTŮ */}
          <section className="bento-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                    Vývoj tréninkového objemu v sezóně
                  </h2>
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    ({granularity === 'monthly' ? `${chartBars.length} měsíců` : `${chartBars.length} týdnů`})
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {activeHoveredBar ? (
                    <span className="font-mono text-[var(--text-primary)]">
                      {activeHoveredBar.fullLabel}:{' '}
                      <strong>{formatMinutesToHours(activeHoveredBar.totalMinutes)}</strong>
                      {' · '}
                      {activeHoveredBar.dzDays} DZ / {activeHoveredBar.jzUnits} JZ
                      {activeHoveredBar.raceDays > 0
                        ? ` · ${activeHoveredBar.raceDays}× závod`
                        : ''}
                      {activeHoveredBar.sickDays > 0
                        ? ` · ${activeHoveredBar.sickDays}× nemoc`
                        : ''}
                      {activeHoveredBar.shootingAccuracyPct !== null
                        ? ` · střelba ${activeHoveredBar.shootingAccuracyPct}% (${activeHoveredBar.shootingShots} ran)`
                        : ''}
                    </span>
                  ) : (
                    'Najeď na sloupec pro přesný rozpad hodin a kliknutím přejdi přímo do vybraného období ve Skutečnosti.'
                  )}
                </p>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-0.5 bg-[var(--bg-input)] p-1 rounded-full border border-[var(--border-subtle)]">
                  {(
                    [
                      { id: 'monthly', label: 'Po měsících' },
                      { id: 'weekly', label: 'Po týdnech' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setGranularity(opt.id);
                        setHoveredBarIdx(null);
                      }}
                      className={`px-3 py-1 rounded-full text-xs ${
                        granularity === opt.id
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center gap-0.5 bg-[var(--bg-input)] p-1 rounded-full border border-[var(--border-subtle)]">
                  {(
                    [
                      { id: 'zones', label: 'Zóny (VOL–I6)' },
                      { id: 'sports', label: 'Sporty' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStackMode(opt.id)}
                      className={`px-3 py-1 rounded-full text-xs ${
                        stackMode === opt.id
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* SVG Stacked Bar Chart */}
            <div className="w-full overflow-x-auto">
              {(() => {
                const svgH = 260;
                const padTop = 20;
                const padBottom = 34;
                const padLeft = 44;
                const padRight = 16;
                const count = Math.max(1, chartBars.length);
                const svgW = Math.max(760, padLeft + padRight + count * (granularity === 'weekly' ? 28 : 62));
                const plotW = svgW - padLeft - padRight;
                const plotH = svgH - padTop - padBottom;
                const slotW = plotW / count;
                const barW = Math.max(
                  8,
                  Math.min(granularity === 'monthly' ? 38 : 18, slotW * 0.64)
                );

                const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
                  y: padTop + plotH * (1 - frac),
                  label: `${Math.round((maxBarMinutes * frac) / 60)}h`,
                }));

                const targetLineY =
                  granularity === 'weekly' && weeklyTargetHours
                    ? padTop + plotH * (1 - (weeklyTargetHours * 60) / maxBarMinutes)
                    : null;

                return (
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="w-full h-[250px] sm:h-[270px] select-none"
                    preserveAspectRatio="none"
                  >
                    {/* Horizontální mřížka */}
                    {yTicks.map((t, i) => (
                      <g key={i}>
                        <line
                          x1={padLeft}
                          y1={t.y}
                          x2={svgW - padRight}
                          y2={t.y}
                          stroke="var(--border-subtle)"
                          strokeDasharray={i === 0 ? undefined : '3 4'}
                        />
                        <text
                          x={padLeft - 8}
                          y={t.y + 3.5}
                          textAnchor="end"
                          fill="var(--text-muted)"
                          fontSize="10"
                          fontFamily="var(--font-mono)"
                        >
                          {t.label}
                        </text>
                      </g>
                    ))}

                    {/* Cílový týdenní objem */}
                    {targetLineY !== null && targetLineY >= padTop && targetLineY <= padTop + plotH && (
                      <g>
                        <line
                          x1={padLeft}
                          y1={targetLineY}
                          x2={svgW - padRight}
                          y2={targetLineY}
                          stroke="var(--accent)"
                          strokeWidth="1.2"
                          strokeDasharray="5 4"
                          opacity={0.75}
                        />
                        <text
                          x={svgW - padRight - 4}
                          y={targetLineY - 5}
                          textAnchor="end"
                          fill="var(--accent)"
                          fontSize="10"
                          fontFamily="var(--font-mono)"
                        >
                          Cíl {weeklyTargetHours} h/týd
                        </text>
                      </g>
                    )}

                    {/* Sloupce */}
                    {chartBars.map((bar, idx) => {
                      const cx = padLeft + slotW * idx + slotW / 2;
                      const x = cx - barW / 2;
                      const isHovered = hoveredBarIdx === idx;
                      let currentY = padTop + plotH;

                      const segments =
                        stackMode === 'zones'
                          ? INTENSITY_ZONES.map((z) => ({
                              id: z.id,
                              minutes: bar.zoneMinutes[z.id] || 0,
                              color: z.barColor,
                            })).filter((s) => s.minutes > 0)
                          : activeSports
                              .map((s) => ({
                                id: s.id,
                                minutes: bar.sportMinutes[s.id] || 0,
                                color: s.accentColor,
                              }))
                              .filter((s) => s.minutes > 0);

                      const totalH = (bar.totalMinutes / maxBarMinutes) * plotH;
                      const showLabel =
                        granularity === 'monthly' ||
                        count <= 20 ||
                        idx % Math.ceil(count / 18) === 0 ||
                        isHovered;

                      return (
                        <g
                          key={bar.key}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredBarIdx(idx)}
                          onMouseLeave={() => setHoveredBarIdx(null)}
                          onClick={() => onJumpToDay(bar.jumpDate)}
                        >
                          {/* Neviditelná klikací zóna */}
                          <rect
                            x={padLeft + slotW * idx}
                            y={padTop}
                            width={slotW}
                            height={plotH + padBottom}
                            fill={isHovered ? 'var(--bg-hover)' : 'transparent'}
                            rx={6}
                          />

                          {/* Segmenty sloupce */}
                          {segments.map((seg, segIdx) => {
                            const segH = Math.max(
                              1.5,
                              (seg.minutes / maxBarMinutes) * plotH
                            );
                            currentY -= segH;
                            const isTop = segIdx === segments.length - 1;
                            return (
                              <rect
                                key={seg.id}
                                x={x}
                                y={Math.max(padTop, currentY)}
                                width={barW}
                                height={segH}
                                rx={isTop ? 3 : 0}
                                fill={seg.color}
                                opacity={
                                  hoveredBarIdx === null || isHovered ? 0.92 : 0.45
                                }
                              />
                            );
                          })}

                          {/* Hodnota nad sloupcem */}
                          {bar.totalMinutes > 0 &&
                            (granularity === 'monthly' || isHovered) && (
                              <text
                                x={cx}
                                y={Math.max(12, padTop + plotH - totalH - 6)}
                                textAnchor="middle"
                                fill={
                                  isHovered
                                    ? 'var(--text-primary)'
                                    : 'var(--text-secondary)'
                                }
                                fontSize="10"
                                fontWeight={isHovered ? 600 : 400}
                                fontFamily="var(--font-mono)"
                              >
                                {Math.round((bar.totalMinutes / 60) * 10) / 10}h
                              </text>
                            )}

                          {/* Tečka pro závod */}
                          {bar.raceDays > 0 && (
                            <circle
                              cx={cx}
                              cy={padTop + plotH + 8}
                              r={2.5}
                              fill="var(--zone-i5p)"
                            />
                          )}

                          {/* Osa X popisek */}
                          {showLabel && (
                            <text
                              x={cx}
                              y={svgH - 8}
                              textAnchor="middle"
                              fill={
                                isHovered
                                  ? 'var(--text-primary)'
                                  : 'var(--text-muted)'
                              }
                              fontSize="10.5"
                              fontWeight={isHovered ? 600 : 400}
                              fontFamily="var(--font-mono)"
                            >
                              {bar.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                );
              })()}
            </div>

            {/* Legenda pod grafem */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-[11px]">
              <div className="flex flex-wrap items-center gap-3">
                {stackMode === 'zones'
                  ? INTENSITY_ZONES.map((z) => (
                      <span
                        key={z.id}
                        className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                          style={{ backgroundColor: z.barColor }}
                        />
                        <span className="font-mono font-medium">{z.label}</span>
                      </span>
                    ))
                  : activeSports.map((s) => (
                      <span
                        key={s.id}
                        className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                          style={{ backgroundColor: s.accentColor }}
                        />
                        <span>{s.shortName}</span>
                      </span>
                    ))}
              </div>
              <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[var(--zone-i5p)]" />
                Závodní období / start
              </span>
            </div>
          </section>

          {/* 4. DVOUSLOUPCOVÝ ROZPAD: INTENZITNÍ ZÓNY (VOL–I6) & SPORTY (DONUT) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* LEVÁ ČÁST: Intenzitní zóny */}
            <div className="bento-card p-4 sm:p-5 lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                    Rozložení intenzitních pásem (VOL – I6)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Celkový čas a procentuální podíl v každé tréninkové zóně za zvolené období.
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-[var(--text-primary)] px-2.5 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)]">
                  {formatMinutesToHours(analytics.totalLoadMinutes)}
                </span>
              </div>

              {/* Celkový skládaný pruh */}
              <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-[var(--bg-input)]">
                {INTENSITY_ZONES.map((z) => {
                  const mins = analytics.zoneMinutes[z.id] || 0;
                  if (mins <= 0 || analytics.totalLoadMinutes <= 0) return null;
                  const pct = (mins / analytics.totalLoadMinutes) * 100;
                  return (
                    <div
                      key={z.id}
                      style={{
                        width: `${pct}%`,
                        backgroundColor: z.barColor,
                      }}
                      title={`${z.label} (${z.shortDesc}): ${formatMinutesToHours(mins)} (${Math.round(pct * 10) / 10} %)`}
                      className="h-full transition-all"
                    />
                  );
                })}
              </div>

              {/* 3 pilíře polarizace */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Aerobní základ (VOL–I2)
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-1">
                    <span className="text-base font-mono font-semibold text-[var(--zone-i1)]">
                      {analytics.lowIntensityPct}%
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                      {formatMinutesToHours(analytics.lowIntensityMinutes)}
                    </span>
                  </div>
                </div>
                <div className="rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Tempová / ANP (I3–I4)
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-1">
                    <span className="text-base font-mono font-semibold text-[var(--zone-i4)]">
                      {analytics.midIntensityPct}%
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                      {formatMinutesToHours(analytics.midIntensityMinutes)}
                    </span>
                  </div>
                </div>
                <div className="rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Závodní / VO2 (I5–I6)
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-1">
                    <span className="text-base font-mono font-semibold text-[var(--zone-i5p)]">
                      {analytics.highIntensityPct}%
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                      {formatMinutesToHours(analytics.highIntensityMinutes)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Detail 8 zón */}
              <div className="space-y-2 pt-1">
                {INTENSITY_ZONES.map((zone) => {
                  const mins = analytics.zoneMinutes[zone.id] || 0;
                  const pct =
                    analytics.totalLoadMinutes > 0
                      ? Math.round((mins / analytics.totalLoadMinutes) * 1000) / 10
                      : 0;
                  const hrLabel = getZoneHrLabel(
                    zone.id,
                    hrZones,
                    zone.hrRangeLabel
                  );
                  return (
                    <div
                      key={zone.id}
                      className="grid grid-cols-[54px_110px_1fr_68px_46px] sm:grid-cols-[54px_140px_1fr_76px_52px] items-center gap-2 text-xs"
                    >
                      <span
                        className={`font-mono font-semibold text-[11px] px-2 py-0.5 rounded-md text-center ${zone.badgeClass}`}
                      >
                        {zone.label}
                      </span>
                      <div className="truncate">
                        <span className="text-[var(--text-primary)] font-medium">
                          {zone.shortDesc}
                        </span>
                        <span className="hidden sm:inline text-[10px] font-mono text-[var(--text-muted)] ml-1.5">
                          {hrLabel}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--bg-input)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, pct)}%`,
                            backgroundColor: zone.barColor,
                          }}
                        />
                      </div>
                      <span className="font-mono text-right text-[var(--text-primary)] font-medium">
                        {mins > 0 ? formatMinutesToHours(mins) : '—'}
                      </span>
                      <span className="font-mono text-right text-[11px] text-[var(--text-muted)]">
                        {pct > 0 ? `${pct}%` : '0%'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* PRAVÁ ČÁST: Sporty (Donut + Tabulka) */}
            <div className="bento-card p-4 sm:p-5 lg:col-span-5 flex flex-col justify-between gap-4">
              <div>
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                  Podíl jednotlivých sportů
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Struktura tréninkových prostředků v průběhu celé sezóny.
                </p>
              </div>

              {donutSegments.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                  Zatím nejsou zapsány žádné minuty u sportů.
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5 my-auto">
                  {/* SVG Donut */}
                  <div className="relative w-40 h-40 shrink-0">
                    <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                      <circle
                        cx={80}
                        cy={80}
                        r={58}
                        fill="none"
                        stroke="var(--bg-input)"
                        strokeWidth={18}
                      />
                      {donutSegments.map((seg) => {
                        const isDimmed =
                          hoveredSportId !== null &&
                          hoveredSportId !== seg.sport.id;
                        return (
                          <circle
                            key={seg.sport.id}
                            cx={80}
                            cy={80}
                            r={seg.radius}
                            fill="none"
                            stroke={seg.sport.accentColor}
                            strokeWidth={
                              hoveredSportId === seg.sport.id ? 21 : 18
                            }
                            strokeDasharray={`${seg.dash} ${seg.gap}`}
                            strokeDashoffset={-seg.offset}
                            opacity={isDimmed ? 0.35 : 0.95}
                            className="cursor-pointer transition-all"
                            onMouseEnter={() => setHoveredSportId(seg.sport.id)}
                            onMouseLeave={() => setHoveredSportId(null)}
                            onClick={() =>
                              setSportFilterId((prev) =>
                                prev === seg.sport.id ? 'all' : seg.sport.id
                              )
                            }
                          />
                        );
                      })}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
                      {hoveredSportId ? (
                        (() => {
                          const found = analytics.sportStats.find(
                            (s) => s.sport.id === hoveredSportId
                          );
                          if (!found) return null;
                          return (
                            <>
                              <span className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)] truncate max-w-[92px]">
                                {found.sport.shortName}
                              </span>
                              <span className="text-base font-mono font-semibold text-[var(--text-primary)]">
                                {found.sharePct}%
                              </span>
                              <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                                {formatMinutesToHours(found.totalMinutes)}
                              </span>
                            </>
                          );
                        })()
                      ) : (
                        <>
                          <span className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                            Celkem
                          </span>
                          <span className="text-base font-mono font-semibold text-[var(--text-primary)]">
                            {formatMinutesToHours(
                              analytics.sportStats.reduce(
                                (s, x) => s + x.totalMinutes,
                                0
                              )
                            )}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-muted)]">
                            {donutSegments.length}{' '}
                            {donutSegments.length === 1
                              ? 'sport'
                              : donutSegments.length <= 4
                              ? 'sporty'
                              : 'sportů'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Seznam sportů */}
                  <div className="w-full space-y-2">
                    {analytics.sportStats.map((item) => {
                      const topZone = item.topZoneId
                        ? INTENSITY_ZONES.find((z) => z.id === item.topZoneId)
                        : null;
                      const isFiltered = effectiveSportFilter === item.sport.id;
                      return (
                        <button
                          key={item.sport.id}
                          type="button"
                          onMouseEnter={() => setHoveredSportId(item.sport.id)}
                          onMouseLeave={() => setHoveredSportId(null)}
                          onClick={() =>
                            setSportFilterId((prev) =>
                              prev === item.sport.id ? 'all' : item.sport.id
                            )
                          }
                          className={`w-full text-left p-2.5 rounded-[10px] border transition-colors ${
                            isFiltered
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                              : 'bg-[var(--bg-panel)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: item.sport.accentColor }}
                              />
                              <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                                {item.sport.name}
                              </span>
                            </div>
                            <span className="text-xs font-mono font-semibold text-[var(--text-primary)] shrink-0">
                              {formatMinutesToHours(item.totalMinutes)}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                            <span>
                              {item.sharePct}% · {item.activeDays} dnů
                            </span>
                            {topZone && (
                              <span
                                className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${topZone.badgeClass}`}
                              >
                                Max {topZone.label}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                Tip: Kliknutím na sport v grafu nebo seznamu vyfiltruješ všechny grafy sezóny pouze pro daný sport.
              </div>
            </div>
          </section>

          {/* 5. ROČNÍ TEPLOTNÍ MAPA TRÉNINKŮ (HEATMAPA SEZÓNY) */}
          <section className="bento-card p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                  Roční konzistence tréninků ({analytics.bounds.label})
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {hoveredHeatCell && hoveredHeatCell.inSeason ? (
                    <span className="font-mono text-[var(--text-primary)]">
                      {hoveredHeatCell.dateShort}:{' '}
                      <strong>
                        {hoveredHeatCell.totalMinutes > 0
                          ? formatMinutesToHours(hoveredHeatCell.totalMinutes)
                          : hoveredHeatCell.sick
                          ? 'Nemoc'
                          : 'Volno'}
                      </strong>
                      {hoveredHeatCell.jz > 0 ? ` · ${hoveredHeatCell.jz} JZ` : ''}
                      {hoveredHeatCell.rpe !== null ? ` · RPE ${hoveredHeatCell.rpe}` : ''}
                      {hoveredHeatCell.race ? ' · Závod' : ''}
                      {hoveredHeatCell.shootingAccuracyPct !== null
                        ? ` · Střelba ${hoveredHeatCell.shootingAccuracyPct}% (${hoveredHeatCell.shootingShots} ran)`
                        : ''}
                    </span>
                  ) : (
                    'Každý čtvereček představuje jeden den sezóny (Duben → Březen). Kliknutím otevřeš daný den ve Skutečnosti.'
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                <span>Méně</span>
                <span className="w-3 h-3 rounded-[3px] bg-[var(--bg-input)] border border-[var(--border-subtle)]" />
                <span
                  className="w-3 h-3 rounded-[3px]"
                  style={{ backgroundColor: 'rgba(124, 109, 242, 0.24)' }}
                />
                <span
                  className="w-3 h-3 rounded-[3px]"
                  style={{ backgroundColor: 'rgba(124, 109, 242, 0.48)' }}
                />
                <span
                  className="w-3 h-3 rounded-[3px]"
                  style={{ backgroundColor: 'rgba(124, 109, 242, 0.74)' }}
                />
                <span className="w-3 h-3 rounded-[3px] bg-[var(--accent)]" />
                <span>Více</span>
                <span className="ml-2 inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--zone-i5p)]" />
                  Závod
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-[2px] border border-[var(--zone-i4)] bg-[var(--zone-i4-bg)]" />
                  Nemoc
                </span>
              </div>
            </div>

            <div className="overflow-x-auto pb-1">
              <div className="min-w-[740px]">
                {/* Popisky měsíců */}
                <div className="relative h-4 ml-7 mb-1">
                  {heatmapMonthLabels.map((m) => (
                    <span
                      key={`${m.colIdx}-${m.label}`}
                      style={{
                        left: `${(m.colIdx / analytics.heatmapWeeks.length) * 100}%`,
                      }}
                      className="absolute text-[10px] font-mono text-[var(--text-muted)]"
                    >
                      {m.label}
                    </span>
                  ))}
                </div>

                {/* Mřížka 7 řádků × ~53 sloupců */}
                <div className="flex items-stretch gap-1.5">
                  <div className="flex flex-col justify-between text-[10px] font-mono text-[var(--text-muted)] pr-1 py-0.5 w-6 shrink-0">
                    <span>Po</span>
                    <span>St</span>
                    <span>Pá</span>
                    <span>Ne</span>
                  </div>
                  <div
                    className="grid flex-1 gap-[3px]"
                    style={{
                      gridTemplateColumns: `repeat(${analytics.heatmapWeeks.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {analytics.heatmapWeeks.map((weekCol, wIdx) => (
                      <div key={wIdx} className="flex flex-col gap-[3px]">
                        {weekCol.map((cell) => (
                          <button
                            key={cell.iso}
                            type="button"
                            disabled={!cell.inSeason}
                            onMouseEnter={() =>
                              cell.inSeason && setHoveredHeatCell(cell)
                            }
                            onMouseLeave={() => setHoveredHeatCell(null)}
                            onClick={() => cell.inSeason && onJumpToDay(cell.iso)}
                            style={getHeatmapCellStyle(cell)}
                            title={
                              cell.inSeason
                                ? `${cell.dateShort}: ${
                                    cell.totalMinutes > 0
                                      ? formatMinutesToHours(cell.totalMinutes)
                                      : cell.sick
                                      ? 'Nemoc'
                                      : 'Volno'
                                  }`
                                : undefined
                            }
                            className={`relative aspect-square w-full rounded-[3px] transition-opacity ${
                              cell.inSeason
                                ? 'cursor-pointer hover:ring-1 hover:ring-[var(--text-primary)]'
                                : 'pointer-events-none'
                            }`}
                          >
                            {cell.inSeason && cell.race && (
                              <span className="absolute inset-0 m-auto w-1.5 h-1.5 rounded-full bg-[var(--zone-i5p)] ring-1 ring-black/30" />
                            )}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 6. PŘEHLED PODLE TRÉNINKOVÝCH FÁZÍ SEZÓNY (PROPOJENO S TERMÍNOVKOU) */}
          <section className="bento-card overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                  Objem a intenzita podle tréninkových fází sezóny
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Automaticky navázáno na roční periodizaci a fáze z Termínovky.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenTerminovkaTab}
                className="no-print px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]"
              >
                Upravit fáze v Termínovce →
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                    <th className="py-2.5 px-4 text-left trend-section-label">
                      Fáze přípravy
                    </th>
                    <th className="py-2.5 px-3 text-left trend-section-label">
                      Období
                    </th>
                    <th className="py-2.5 px-3 text-right trend-section-label">
                      Objem
                    </th>
                    <th className="py-2.5 px-3 text-right trend-section-label">
                      Ø / týden
                    </th>
                    <th className="py-2.5 px-3 text-right trend-section-label">
                      DZ / JZ
                    </th>
                    <th className="py-2.5 px-4 text-left trend-section-label min-w-[160px]">
                      Poměr intenzit (Níz / Stř / Vys)
                    </th>
                    <th className="py-2.5 px-3 text-right trend-section-label">
                      Střelba
                    </th>
                    <th className="py-2.5 px-4 text-right trend-section-label">
                      Záv. / Nem.
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.phases.map((row) => {
                    const colorStyle =
                      PHASE_COLOR_STYLES[row.phase.color] ||
                      PHASE_COLOR_STYLES.slate;
                    return (
                      <tr
                        key={row.phase.id}
                        className="border-b border-[var(--border-table-grid)] last:border-b-0 hover:bg-[var(--bg-hover)]"
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${colorStyle.dot}`}
                            />
                            <span className="font-medium text-[var(--text-primary)] whitespace-nowrap">
                              {row.phase.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                          {formatDateRangeCz(row.phase.startDate, row.phase.endDate)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap">
                          {row.totalMinutes > 0
                            ? formatMinutesToHours(row.totalMinutes)
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[var(--text-secondary)] whitespace-nowrap">
                          {row.avgWeeklyMinutes > 0
                            ? formatMinutesToHours(row.avgWeeklyMinutes)
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[var(--text-secondary)] whitespace-nowrap">
                          {row.dzDays > 0 || row.jzUnits > 0
                            ? `${row.dzDays} / ${row.jzUnits}`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-4">
                          {row.totalMinutes > 0 ? (
                            <div className="space-y-1">
                              <div className="h-2 w-full rounded-full overflow-hidden flex bg-[var(--bg-input)]">
                                <div
                                  style={{
                                    width: `${row.lowPct}%`,
                                    backgroundColor: 'var(--zone-i1)',
                                  }}
                                />
                                <div
                                  style={{
                                    width: `${row.midPct}%`,
                                    backgroundColor: 'var(--zone-i4)',
                                  }}
                                />
                                <div
                                  style={{
                                    width: `${row.highPct}%`,
                                    backgroundColor: 'var(--zone-i5p)',
                                  }}
                                />
                              </div>
                              <div className="flex justify-between font-mono text-[10px] text-[var(--text-muted)]">
                                <span>{row.lowPct}%</span>
                                <span>{row.midPct}%</span>
                                <span>{row.highPct}%</span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[var(--text-muted)] font-mono">
                              —
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                          {row.shootingAccuracyPct !== null ? (
                            <span className="text-[var(--text-primary)] font-medium">
                              {row.shootingAccuracyPct}%
                              <span className="text-[10px] text-[var(--text-muted)] ml-1">
                                ({row.shootingShots})
                              </span>
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono whitespace-nowrap">
                          <span className="text-[var(--zone-i5p)]">
                            {row.raceDays > 0 ? `${row.raceDays}` : '0'}
                          </span>
                          <span className="text-[var(--text-muted)] mx-1">/</span>
                          <span className="text-[var(--zone-i4)]">
                            {row.sickDays > 0 ? `${row.sickDays}` : '0'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 7. DVOUSLOUPCOVÉ TRENDY: FYZIOLOGIE & REGENERACE + STŘELBA V SEZÓNĚ */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* LEVÁ: Fyziologie, spánek a regenerace */}
            <div className="bento-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                    Fyziologie, únava a regenerace
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Měsíční průměry z ranního měření TF, spánku a vnímaného úsilí RPE.
                  </p>
                </div>

                <div className="inline-flex items-center gap-0.5 bg-[var(--bg-input)] p-1 rounded-full border border-[var(--border-subtle)]">
                  {(
                    [
                      { id: 'hr', label: 'TF' },
                      { id: 'rpe', label: 'RPE' },
                      { id: 'sleep', label: 'Spánek' },
                      { id: 'readiness', label: 'Pocit' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setWellnessMetric(opt.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] ${
                        wellnessMetric === opt.id
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* SVG Line Chart */}
              {validWellnessVals.length === 0 ? (
                <div className="h-[170px] rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] flex items-center justify-center text-xs text-[var(--text-muted)] px-4 text-center">
                  Pro metriku „{activeWellnessMeta.label}“ zatím nejsou v tomto období zapsané hodnoty.
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  {(() => {
                    const svgW = 520;
                    const svgH = 185;
                    const padL = 36;
                    const padR = 16;
                    const padT = 18;
                    const padB = 26;
                    const plotW = svgW - padL - padR;
                    const plotH = svgH - padT - padB;
                    const n = Math.max(1, wellnessSeries.length);

                    const pts = wellnessSeries.map((pt, idx) => {
                      const x =
                        n === 1 ? padL + plotW / 2 : padL + (idx / (n - 1)) * plotW;
                      const y =
                        pt.value !== null
                          ? padT + plotH * (1 - (pt.value - wMin) / wSpan)
                          : null;
                      return { ...pt, x, y };
                    });

                    const validPts = pts.filter(
                      (p): p is typeof p & { y: number } => p.y !== null
                    );
                    const pathD = validPts
                      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                      .join(' ');

                    const yGrid = [0, 0.5, 1].map((f) => ({
                      y: padT + plotH * (1 - f),
                      val: Math.round((wMin + wSpan * f) * 10) / 10,
                    }));

                    return (
                      <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-[185px] select-none">
                        {yGrid.map((g, i) => (
                          <g key={i}>
                            <line
                              x1={padL}
                              y1={g.y}
                              x2={svgW - padR}
                              y2={g.y}
                              stroke="var(--border-subtle)"
                              strokeDasharray={i === 0 ? undefined : '3 4'}
                            />
                            <text
                              x={padL - 6}
                              y={g.y + 3.5}
                              textAnchor="end"
                              fill="var(--text-muted)"
                              fontSize="10"
                              fontFamily="var(--font-mono)"
                            >
                              {g.val}
                            </text>
                          </g>
                        ))}

                        {validPts.length >= 2 && (
                          <path
                            d={pathD}
                            fill="none"
                            stroke={activeWellnessMeta.color}
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}

                        {pts.map((p) => (
                          <g key={p.key}>
                            {p.y !== null && (
                              <>
                                <circle
                                  cx={p.x}
                                  cy={p.y}
                                  r={4}
                                  fill="var(--bg-card)"
                                  stroke={activeWellnessMeta.color}
                                  strokeWidth="2"
                                />
                                <text
                                  x={p.x}
                                  y={p.y - 8}
                                  textAnchor="middle"
                                  fill="var(--text-secondary)"
                                  fontSize="9.5"
                                  fontFamily="var(--font-mono)"
                                >
                                  {p.value}
                                </text>
                              </>
                            )}
                            <text
                              x={p.x}
                              y={svgH - 7}
                              textAnchor="middle"
                              fill="var(--text-muted)"
                              fontSize="10"
                              fontFamily="var(--font-mono)"
                            >
                              {p.label}
                            </text>
                          </g>
                        ))}
                      </svg>
                    );
                  })()}
                </div>
              )}

              {/* Souhrn fyziologie + poměr regenerace */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <div className="rounded-[9px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Ø Ranní TF
                  </div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-[var(--text-primary)]">
                    {analytics.avgMorningHr !== null ? `${analytics.avgMorningHr} bpm` : '—'}
                  </div>
                </div>
                <div className="rounded-[9px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Ø RPE
                  </div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-[var(--text-primary)]">
                    {analytics.avgRpe !== null ? `${analytics.avgRpe} / 10` : '—'}
                  </div>
                </div>
                <div className="rounded-[9px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Ø Spánek
                  </div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-[var(--text-primary)]">
                    {analytics.avgSleepHours !== null ? `${analytics.avgSleepHours} h` : '—'}
                  </div>
                </div>
                <div className="rounded-[9px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Ø Pocit
                  </div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-[var(--text-primary)]">
                    {analytics.avgReadiness !== null ? `${analytics.avgReadiness} / 5` : '—'}
                  </div>
                </div>
              </div>

              {/* Pruh regenerace (Aktivní vs Pasivní) */}
              <div className="rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">
                    Regenerace celkem: {formatMinutesToHours(totalRegenMinutes)}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    Aktivní {formatMinutesToHours(analytics.activeRegenMinutes)} · Pasivní{' '}
                    {formatMinutesToHours(analytics.passiveRegenMinutes)}
                  </span>
                </div>
                <div className="h-2 rounded-full overflow-hidden flex bg-[var(--bg-input)]">
                  {totalRegenMinutes > 0 && (
                    <>
                      <div
                        style={{
                          width: `${activeRegenShare}%`,
                          backgroundColor: 'var(--zone-vol)',
                        }}
                      />
                      <div
                        style={{
                          width: `${100 - activeRegenShare}%`,
                          backgroundColor: 'var(--zone-i6)',
                        }}
                      />
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* PRAVÁ: Střelecký vývoj v sezóně */}
            <div className="bento-card p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                    Střelecký vývoj v sezóně
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Měsíční úspěšnost střelby (Ležka L vs Stojka S) a objem vystřelených ran.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenShootingTab}
                  className="no-print px-3 py-1 rounded-full text-xs font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]"
                >
                  Detail střelby →
                </button>
              </div>

              {analytics.shooting.shots === 0 ? (
                <div className="h-[170px] rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] flex items-center justify-center text-xs text-[var(--text-muted)] px-4 text-center">
                  V tomto období zatím nejsou zapsané žádné střelecké položky.
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  {(() => {
                    const svgW = 520;
                    const svgH = 185;
                    const padL = 38;
                    const padR = 16;
                    const padT = 18;
                    const padB = 26;
                    const plotW = svgW - padL - padR;
                    const plotH = svgH - padT - padB;
                    const n = Math.max(1, analytics.monthly.length);
                    const maxShots = Math.max(
                      10,
                      ...analytics.monthly.map((m) => m.shootingShots)
                    );

                    const mapY = (pct: number) =>
                      padT + plotH * (1 - Math.max(0, Math.min(100, pct)) / 100);

                    const buildLine = (
                      getter: (m: (typeof analytics.monthly)[number]) => number | null
                    ) => {
                      const valid = analytics.monthly
                        .map((m, idx) => {
                          const val = getter(m);
                          if (val === null) return null;
                          const x =
                            n === 1
                              ? padL + plotW / 2
                              : padL + (idx / (n - 1)) * plotW;
                          return { x, y: mapY(val), val };
                        })
                        .filter(
                          (p): p is { x: number; y: number; val: number } =>
                            p !== null
                        );
                      const d = valid
                        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                        .join(' ');
                      return { valid, d };
                    };

                    const totalLine = buildLine((m) => m.shootingAccuracyPct);
                    const proneLine = buildLine((m) => m.proneAccuracyPct);
                    const standLine = buildLine((m) => m.standingAccuracyPct);

                    return (
                      <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-[185px] select-none">
                        {[0, 50, 75, 100].map((tick) => {
                          const y = mapY(tick);
                          return (
                            <g key={tick}>
                              <line
                                x1={padL}
                                y1={y}
                                x2={svgW - padR}
                                y2={y}
                                stroke="var(--border-subtle)"
                                strokeDasharray={tick === 0 ? undefined : '3 4'}
                              />
                              <text
                                x={padL - 6}
                                y={y + 3.5}
                                textAnchor="end"
                                fill="var(--text-muted)"
                                fontSize="10"
                                fontFamily="var(--font-mono)"
                              >
                                {tick}%
                              </text>
                            </g>
                          );
                        })}

                        {/* Jemné sloupce počtu ran v pozadí */}
                        {analytics.monthly.map((m, idx) => {
                          if (m.shootingShots <= 0) return null;
                          const cx =
                            n === 1
                              ? padL + plotW / 2
                              : padL + (idx / (n - 1)) * plotW;
                          const h = (m.shootingShots / maxShots) * (plotH * 0.45);
                          return (
                            <rect
                              key={`bar-${m.key}`}
                              x={cx - 8}
                              y={padT + plotH - h}
                              width={16}
                              height={h}
                              rx={2}
                              fill="var(--accent)"
                              opacity={0.14}
                            />
                          );
                        })}

                        {/* Křivky L, S a Celkem */}
                        {proneLine.valid.length >= 2 && (
                          <path
                            d={proneLine.d}
                            fill="none"
                            stroke="var(--zone-i3)"
                            strokeWidth="1.6"
                            strokeDasharray="4 3"
                            opacity={0.85}
                          />
                        )}
                        {standLine.valid.length >= 2 && (
                          <path
                            d={standLine.d}
                            fill="none"
                            stroke="var(--zone-i4)"
                            strokeWidth="1.6"
                            strokeDasharray="4 3"
                            opacity={0.85}
                          />
                        )}
                        {totalLine.valid.length >= 2 && (
                          <path
                            d={totalLine.d}
                            fill="none"
                            stroke="var(--accent)"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}

                        {totalLine.valid.map((p, i) => (
                          <g key={i}>
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r={3.5}
                              fill="var(--bg-card)"
                              stroke="var(--accent)"
                              strokeWidth="2"
                            />
                            <text
                              x={p.x}
                              y={Math.max(11, p.y - 7)}
                              textAnchor="middle"
                              fill="var(--text-secondary)"
                              fontSize="9.5"
                              fontFamily="var(--font-mono)"
                            >
                              {Math.round(p.val)}%
                            </text>
                          </g>
                        ))}

                        {analytics.monthly.map((m, idx) => {
                          const cx =
                            n === 1
                              ? padL + plotW / 2
                              : padL + (idx / (n - 1)) * plotW;
                          return (
                            <text
                              key={`lbl-${m.key}`}
                              x={cx}
                              y={svgH - 7}
                              textAnchor="middle"
                              fill="var(--text-muted)"
                              fontSize="10"
                              fontFamily="var(--font-mono)"
                            >
                              {m.shortLabel}
                            </text>
                          );
                        })}
                      </svg>
                    );
                  })()}
                </div>
              )}

              {/* Legenda a 4 střelecké souhrny */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[var(--accent)]" />
                  Celkem
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[var(--zone-i3)]" />
                  Ležka (L)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[var(--zone-i4)]" />
                  Stojka (S)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--accent)]/25" />
                  Objem ran
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-[9px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Celkem ran
                  </div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-[var(--text-primary)]">
                    {analytics.shooting.shots}
                  </div>
                </div>
                <div className="rounded-[9px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--zone-i3)]">
                    Ležka (L)
                  </div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-[var(--text-primary)]">
                    {analytics.shooting.proneAccuracyPct !== null
                      ? `${analytics.shooting.proneAccuracyPct}%`
                      : '—'}
                  </div>
                </div>
                <div className="rounded-[9px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--zone-i4)]">
                    Stojka (S)
                  </div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-[var(--text-primary)]">
                    {analytics.shooting.standingAccuracyPct !== null
                      ? `${analytics.shooting.standingAccuracyPct}%`
                      : '—'}
                  </div>
                </div>
                <div className="rounded-[9px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Ø Čas (1./posl.)
                  </div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-[var(--text-primary)]">
                    {formatShotTimePair(
                      analytics.shooting.avgFirstShotSec,
                      analytics.shooting.avgLastShotSec
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 8. REKORDY A MILNÍKY SEZÓNY */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              disabled={!analytics.highlights.biggestWeek}
              onClick={() =>
                analytics.highlights.biggestWeek &&
                onJumpToDay(analytics.highlights.biggestWeek.mondayIso)
              }
              className="bento-card p-4 text-left hover:border-[var(--accent-border)] disabled:opacity-65"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="trend-section-label">Nejobjemnější týden</span>
                <Award className="w-3.5 h-3.5 text-[var(--accent)]" />
              </div>
              <div className="mt-2 text-lg font-mono font-semibold text-[var(--text-primary)]">
                {analytics.highlights.biggestWeek
                  ? formatMinutesToHours(analytics.highlights.biggestWeek.totalMinutes)
                  : '—'}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                {analytics.highlights.biggestWeek
                  ? `Týden ${analytics.highlights.biggestWeek.weekNumber} · ${analytics.highlights.biggestWeek.rangeLabel}`
                  : 'Zatím bez záznamu'}
              </div>
            </button>

            <button
              type="button"
              disabled={!analytics.highlights.biggestDay}
              onClick={() =>
                analytics.highlights.biggestDay &&
                onJumpToDay(analytics.highlights.biggestDay.iso)
              }
              className="bento-card p-4 text-left hover:border-[var(--accent-border)] disabled:opacity-65"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="trend-section-label">Nejdelší tréninkový den</span>
                <Flame className="w-3.5 h-3.5 text-[var(--zone-i5)]" />
              </div>
              <div className="mt-2 text-lg font-mono font-semibold text-[var(--text-primary)]">
                {analytics.highlights.biggestDay
                  ? formatMinutesToHours(analytics.highlights.biggestDay.totalMinutes)
                  : '—'}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                {analytics.highlights.biggestDay
                  ? analytics.highlights.biggestDay.dateShort
                  : 'Zatím bez záznamu'}
              </div>
            </button>

            <div className="bento-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="trend-section-label">Nejdelší série tréninků</span>
                <Activity className="w-3.5 h-3.5 text-[var(--zone-i1)]" />
              </div>
              <div className="mt-2 text-lg font-mono font-semibold text-[var(--text-primary)]">
                {analytics.highlights.longestStreakDays > 0
                  ? `${analytics.highlights.longestStreakDays} dnů v řadě`
                  : '—'}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                Nepřerušená tréninková šňůra
              </div>
            </div>

            <button
              type="button"
              disabled={!analytics.highlights.bestShootingDay}
              onClick={() =>
                analytics.highlights.bestShootingDay &&
                onJumpToDay(analytics.highlights.bestShootingDay.iso)
              }
              className="bento-card p-4 text-left hover:border-[var(--accent-border)] disabled:opacity-65"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="trend-section-label">Nejlepší střelecký den</span>
                <Target className="w-3.5 h-3.5 text-[var(--zone-i3)]" />
              </div>
              <div className="mt-2 text-lg font-mono font-semibold text-[var(--text-primary)]">
                {analytics.highlights.bestShootingDay
                  ? `${analytics.highlights.bestShootingDay.accuracyPct} %`
                  : '—'}
              </div>
              <div className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                {analytics.highlights.bestShootingDay
                  ? `${analytics.highlights.bestShootingDay.dateShort} · ${analytics.highlights.bestShootingDay.bouts} pol. (${analytics.highlights.bestShootingDay.shots} ran)`
                  : 'Min. 2 zapsané položky v dni'}
              </div>
            </button>
          </section>
        </>
      )}
    </div>
  );
};
