import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Download,
  ExternalLink,
  Printer,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  formatMinutesToHours,
  INTENSITY_ZONES,
} from '../../config/trainingConfig';
import { getSeasonStartYear } from '../../data/defaultTerminovka';
import { HeartRateZonesConfig, UserProfile } from '../../types/auth';
import {
  PhaseGoalStatus,
  RtcPhaseEvaluation,
  RtcPlanTargets,
  RtcPresetKey,
  RtcSeasonEvaluation,
} from '../../types/rtc';
import { PHASE_COLOR_STYLES } from '../../types/terminovka';
import { DayRecord, IntensityZoneId, SportConfig } from '../../types/training';
import { getZoneHrLabel } from '../../utils/authStorage';
import {
  applyPresetToEvaluation,
  buildDemoRtcEvaluation,
  createEmptyPhaseEvaluation,
  createEmptySeasonEvaluation,
  exportRtcEvaluationCsv,
  loadRtcEvaluationForSeason,
  PHASE_GOAL_STATUS_LABELS,
  RTC_PLAN_PRESETS,
  RTC_RATING_LABELS,
  saveRtcEvaluationForSeason,
} from '../../utils/rtcStorage';
import {
  buildDemoSeasonData,
  computeSeasonAnalytics,
  getAvailableSeasonYears,
} from '../../utils/seasonAnalyticsUtils';
import { formatDateRangeCz, getTodayIso } from '../../utils/terminovkaUtils';

interface RtcEvaluationViewProps {
  ownerEmail: string | null;
  daysMap: Record<string, DayRecord>;
  sports: SportConfig[];
  userProfile: UserProfile;
  hrZones?: HeartRateZonesConfig;
  onJumpToDay: (isoDate: string) => void;
  onOpenTerminovkaTab: () => void;
  onOpenAnalyticsTab: () => void;
}

type PhaseFilter = 'all' | 'rated' | 'unrated';

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function formatNumberCz(val: number, decimals = 1): string {
  return val.toLocaleString('cs-CZ', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

function parseInputNum(raw: string, decimals = 1, max = 100000): number | '' {
  if (raw.trim() === '') return '';
  const n = Number(raw.replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return '';
  const clamped = Math.min(max, n);
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

function getFulfillmentPct(
  actual: number | null,
  planned: number | ''
): number | null {
  if (actual === null || planned === '' || Number(planned) <= 0) return null;
  return Math.round((actual / Number(planned)) * 100);
}

function getFulfillmentColor(pct: number | null): string {
  if (pct === null) return 'var(--text-muted)';
  if (pct >= 90) return 'var(--zone-i1)';
  if (pct >= 70) return 'var(--zone-i4)';
  return 'var(--zone-i5p)';
}

function getFulfillmentPillClass(pct: number | null): string {
  if (pct === null) {
    return 'bg-[var(--bg-input)] text-[var(--text-muted)]';
  }
  if (pct >= 90) return 'zone-pill-I1';
  if (pct >= 70) return 'zone-pill-I4';
  return 'zone-pill-I5plus';
}

function getRatingColor(rating: number): string {
  if (rating >= 4) return 'var(--zone-i1)';
  if (rating === 3) return 'var(--zone-i4)';
  if (rating >= 1) return 'var(--zone-i5p)';
  return 'var(--text-muted)';
}

function getRatingPillClass(rating: number): string {
  if (rating >= 4) return 'zone-pill-I1';
  if (rating === 3) return 'zone-pill-I4';
  if (rating >= 1) return 'zone-pill-I5plus';
  return 'bg-[var(--bg-input)] text-[var(--text-muted)]';
}

function getGoalStatusPillClass(status: PhaseGoalStatus): string {
  if (status === 'achieved') return 'zone-pill-I1';
  if (status === 'partial') return 'zone-pill-I4';
  if (status === 'missed') return 'zone-pill-I5plus';
  return 'bg-[var(--bg-input)] text-[var(--text-muted)]';
}

function getPhaseTimelineStatus(
  startDate: string,
  endDate: string,
  todayIso: string
): { label: string; className: string } {
  if (todayIso >= startDate && todayIso <= endDate) {
    return {
      label: 'Probíhá',
      className: 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]',
    };
  }
  if (todayIso > endDate) {
    return {
      label: 'Dokončeno',
      className: 'zone-pill-I1',
    };
  }
  return {
    label: 'Plánováno',
    className: 'bg-[var(--bg-input)] text-[var(--text-muted)]',
  };
}

export const RtcEvaluationView: React.FC<RtcEvaluationViewProps> = ({
  ownerEmail,
  daysMap,
  sports,
  userProfile,
  hrZones,
  onJumpToDay,
  onOpenTerminovkaTab,
  onOpenAnalyticsTab,
}) => {
  const todayIso = getTodayIso();
  const defaultSeasonYear = useMemo(() => getSeasonStartYear(new Date()), []);
  const availableYears = useMemo(
    () => getAvailableSeasonYears(daysMap),
    [daysMap]
  );

  const [seasonStartYear, setSeasonStartYear] = useState<number>(defaultSeasonYear);
  const [demoPreview, setDemoPreview] = useState<boolean>(false);
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('all');
  const [collapsedPhases, setCollapsedPhases] = useState<Record<string, boolean>>({});
  const [showPresetMenu, setShowPresetMenu] = useState<boolean>(false);

  // Uložené reálné hodnocení RTC pro aktuálního vlastníka a sezónu
  const [savedEvalState, setSavedEvalState] = useState<{
    ownerEmail: string | null;
    seasonStartYear: number;
    data: RtcSeasonEvaluation;
  }>(() => ({
    ownerEmail,
    seasonStartYear: defaultSeasonYear,
    data: loadRtcEvaluationForSeason(ownerEmail, defaultSeasonYear),
  }));

  // Dočasný stav v režimu Ukázková sezóna (neukládá se do localStorage)
  const [demoEvalOverride, setDemoEvalOverride] =
    useState<RtcSeasonEvaluation | null>(null);

  // Načtení při změně vlastníka nebo sezóny
  useEffect(() => {
    if (
      savedEvalState.ownerEmail !== ownerEmail ||
      savedEvalState.seasonStartYear !== seasonStartYear
    ) {
      setSavedEvalState({
        ownerEmail,
        seasonStartYear,
        data: loadRtcEvaluationForSeason(ownerEmail, seasonStartYear),
      });
    }
  }, [ownerEmail, seasonStartYear, savedEvalState.ownerEmail, savedEvalState.seasonStartYear]);

  // Uložení reálných dat při změně
  useEffect(() => {
    if (
      savedEvalState.ownerEmail === ownerEmail &&
      savedEvalState.seasonStartYear === seasonStartYear
    ) {
      saveRtcEvaluationForSeason(ownerEmail, savedEvalState.data);
    }
  }, [savedEvalState, ownerEmail, seasonStartYear]);

  const demoBundle = useMemo(
    () => (demoPreview ? buildDemoSeasonData(seasonStartYear) : null),
    [demoPreview, seasonStartYear]
  );

  const activeDaysMap = demoBundle ? demoBundle.daysMap : daysMap;
  const activeSports = demoBundle ? demoBundle.sports : sports;

  const analytics = useMemo(
    () =>
      computeSeasonAnalytics({
        daysMap: activeDaysMap,
        sports: activeSports,
        seasonStartYear,
        scope: 'season',
        sportFilterId: 'all',
      }),
    [activeDaysMap, activeSports, seasonStartYear]
  );

  // Reset demo override při přepnutí sezóny nebo vypnutí demo náhledu
  useEffect(() => {
    if (!demoPreview) {
      setDemoEvalOverride(null);
    } else {
      setDemoEvalOverride(
        buildDemoRtcEvaluation(
          seasonStartYear,
          analytics.phases.map((p) => p.phase)
        )
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoPreview, seasonStartYear]);

  const activeEvaluation: RtcSeasonEvaluation =
    demoPreview && demoEvalOverride ? demoEvalOverride : savedEvalState.data;

  const updateEvaluation = (
    updater: (prev: RtcSeasonEvaluation) => RtcSeasonEvaluation
  ) => {
    if (demoPreview) {
      setDemoEvalOverride((prev) => {
        const base =
          prev ||
          buildDemoRtcEvaluation(
            seasonStartYear,
            analytics.phases.map((p) => p.phase)
          );
        return updater(base);
      });
      return;
    }

    setSavedEvalState((prev) => ({
      ...prev,
      data: updater(prev.data),
    }));
  };

  const updatePlanField = <K extends keyof Omit<RtcPlanTargets, 'zoneHours'>>(
    field: K,
    value: number | ''
  ) => {
    updateEvaluation((prev) => ({
      ...prev,
      plan: {
        ...prev.plan,
        [field]: value,
      },
    }));
  };

  const updateZonePlan = (zoneId: IntensityZoneId, value: number | '') => {
    updateEvaluation((prev) => ({
      ...prev,
      plan: {
        ...prev.plan,
        zoneHours: {
          ...prev.plan.zoneHours,
          [zoneId]: value,
        },
      },
    }));
  };

  const updatePhaseEval = (
    phaseId: string,
    patch: Partial<RtcPhaseEvaluation>
  ) => {
    updateEvaluation((prev) => {
      const existing =
        prev.phaseEvaluations[phaseId] || createEmptyPhaseEvaluation(phaseId);
      return {
        ...prev,
        phaseEvaluations: {
          ...prev.phaseEvaluations,
          [phaseId]: {
            ...existing,
            ...patch,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  };

  const handleApplyPreset = (presetKey: RtcPresetKey) => {
    updateEvaluation((prev) =>
      applyPresetToEvaluation(
        prev,
        presetKey,
        analytics.phases.map((p) => p.phase)
      )
    );
    setShowPresetMenu(false);
  };

  const handleResetPlan = () => {
    updateEvaluation((prev) => ({
      ...createEmptySeasonEvaluation(seasonStartYear),
      phaseEvaluations: Object.fromEntries(
        Object.entries(prev.phaseEvaluations).map(([id, ev]) => [
          id,
          { ...ev, plannedHours: '', plannedDz: '', plannedShots: '' },
        ])
      ),
      overallNote: prev.overallNote,
    }));
  };

  // Výpočty skutečnosti z deníku
  const actualTotalHours = round1(analytics.totalLoadMinutes / 60);
  const actualRegenHours = round1(
    (analytics.activeRegenMinutes + analytics.passiveRegenMinutes) / 60
  );

  const plan = activeEvaluation.plan;
  const totalVolumePct = getFulfillmentPct(actualTotalHours, plan.totalHours);
  const dzPct = getFulfillmentPct(analytics.dzDays, plan.dzDays);
  const jzPct = getFulfillmentPct(analytics.jzUnits, plan.jzUnits);
  const shotsPct = getFulfillmentPct(analytics.shooting.shots, plan.shootingShots);

  // Součet plánovaných hodin po intenzitních zónách + plánovaná polarizace
  const zonePlanSummary = useMemo(() => {
    let sumAll = 0;
    let low = 0;
    let mid = 0;
    let high = 0;
    for (const z of INTENSITY_ZONES) {
      const val = Number(plan.zoneHours[z.id]) || 0;
      sumAll += val;
      if (z.id === 'VOLNA' || z.id === 'I1' || z.id === 'I2') low += val;
      else if (z.id === 'I3' || z.id === 'I4') mid += val;
      else high += val;
    }
    return {
      sumAll: round1(sumAll),
      lowPct: sumAll > 0 ? round1((low / sumAll) * 100) : null,
      midPct: sumAll > 0 ? round1((mid / sumAll) * 100) : null,
      highPct: sumAll > 0 ? round1((high / sumAll) * 100) : null,
    };
  }, [plan.zoneHours]);

  // Souhrn hodnocení po fázích RTC
  const phaseSummary = useMemo(() => {
    let ratedCount = 0;
    let ratingSum = 0;
    let achievedCount = 0;
    let partialCount = 0;
    let missedCount = 0;
    let plannedHoursSum = 0;

    for (const row of analytics.phases) {
      const ev = activeEvaluation.phaseEvaluations[row.phase.id];
      if (!ev) continue;
      if (ev.rating >= 1 && ev.rating <= 5) {
        ratedCount += 1;
        ratingSum += ev.rating;
      }
      if (ev.goalStatus === 'achieved') achievedCount += 1;
      else if (ev.goalStatus === 'partial') partialCount += 1;
      else if (ev.goalStatus === 'missed') missedCount += 1;
      if (ev.plannedHours !== '') {
        plannedHoursSum += Number(ev.plannedHours) || 0;
      }
    }

    return {
      totalPhases: analytics.phases.length,
      ratedCount,
      avgRating: ratedCount > 0 ? round1(ratingSum / ratedCount) : null,
      achievedCount,
      partialCount,
      missedCount,
      plannedHoursSum: round1(plannedHoursSum),
    };
  }, [analytics.phases, activeEvaluation.phaseEvaluations]);

  const filteredPhases = useMemo(() => {
    return analytics.phases.filter((row) => {
      const ev = activeEvaluation.phaseEvaluations[row.phase.id];
      const isRated = Boolean(ev && ev.rating > 0);
      if (phaseFilter === 'rated') return isRated;
      if (phaseFilter === 'unrated') return !isRated;
      return true;
    });
  }, [analytics.phases, activeEvaluation.phaseEvaluations, phaseFilter]);

  const allCollapsed =
    analytics.phases.length > 0 &&
    analytics.phases.every((p) => collapsedPhases[p.phase.id]);

  const toggleAllPhases = () => {
    if (allCollapsed) {
      setCollapsedPhases({});
    } else {
      const next: Record<string, boolean> = {};
      analytics.phases.forEach((p) => {
        next[p.phase.id] = true;
      });
      setCollapsedPhases(next);
    }
  };

  const scrollToPhase = (phaseId: string) => {
    setPhaseFilter('all');
    setCollapsedPhases((prev) => ({ ...prev, [phaseId]: false }));
    setTimeout(() => {
      const el = document.getElementById(`rtc-phase-${phaseId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const weeklyTargetBasedHours =
    typeof userProfile.weeklyTargetHours === 'number' &&
    userProfile.weeklyTargetHours > 0
      ? Math.round(userProfile.weeklyTargetHours * 46)
      : null;

  // Řádky hlavní tabulky Plán vs. Skutečnost
  const coreMetricRows: Array<{
    key: keyof Omit<RtcPlanTargets, 'zoneHours'>;
    label: string;
    subtitle: string;
    unit: string;
    decimals: number;
    max: number;
    actual: number | null;
    isPercentMetric?: boolean;
  }> = [
    {
      key: 'totalHours',
      label: 'Celkový objem zatížení',
      subtitle: 'Součet všech zapsaných zón VOL–I6',
      unit: 'h',
      decimals: 1,
      max: 5000,
      actual: actualTotalHours,
    },
    {
      key: 'dzDays',
      label: 'Tréninkové dny (DZ)',
      subtitle: 'Dny se zatížením nebo označeným DZ',
      unit: 'dnů',
      decimals: 0,
      max: 366,
      actual: analytics.dzDays,
    },
    {
      key: 'jzUnits',
      label: 'Tréninkové jednotky (JZ)',
      subtitle: 'Celkový počet odtrénovaných fází',
      unit: 'JZ',
      decimals: 0,
      max: 1000,
      actual: analytics.jzUnits,
    },
    {
      key: 'raceDays',
      label: 'Závodní dny',
      subtitle: 'Počet startů / závodních dnů v RTC',
      unit: 'dnů',
      decimals: 0,
      max: 150,
      actual: analytics.raceDays,
    },
    {
      key: 'regenHours',
      label: 'Regenerace celkem',
      subtitle: 'Aktivní + pasivní regenerace z deníku',
      unit: 'h',
      decimals: 1,
      max: 2000,
      actual: actualRegenHours,
    },
    {
      key: 'shootingShots',
      label: 'Objem střelby',
      subtitle: 'Celkový počet vystřelených ran',
      unit: 'ran',
      decimals: 0,
      max: 50000,
      actual: analytics.shooting.shots,
    },
    {
      key: 'shootingAccuracyPct',
      label: 'Úspěšnost střelby celkem',
      subtitle: 'Průměr ze všech zapsaných položek',
      unit: '%',
      decimals: 1,
      max: 100,
      actual: analytics.shooting.accuracyPct,
      isPercentMetric: true,
    },
    {
      key: 'proneAccuracyPct',
      label: 'Úspěšnost vleže (L)',
      subtitle: `${analytics.shooting.proneBouts} položek vleže`,
      unit: '%',
      decimals: 1,
      max: 100,
      actual: analytics.shooting.proneAccuracyPct,
      isPercentMetric: true,
    },
    {
      key: 'standingAccuracyPct',
      label: 'Úspěšnost vstoje (S)',
      subtitle: `${analytics.shooting.standingBouts} položek vstoje`,
      unit: '%',
      decimals: 1,
      max: 100,
      actual: analytics.shooting.standingAccuracyPct,
      isPercentMetric: true,
    },
  ];

  // Maximální hodnota hodin pro škálování sloupců intenzitních zón
  const maxZoneHours = useMemo(() => {
    let maxVal = 10;
    for (const z of INTENSITY_ZONES) {
      const pH = Number(plan.zoneHours[z.id]) || 0;
      const aH = analytics.zoneMinutes[z.id] / 60;
      maxVal = Math.max(maxVal, pH, aH);
    }
    return maxVal;
  }, [plan.zoneHours, analytics.zoneMinutes]);

  return (
    <div className="space-y-5 pb-12">
      {/* 1. HORNÍ LIŠTA HODNOCENÍ RTC */}
      <section className="bento-panel p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Hodnocení RTC
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
              Sezóna {analytics.bounds.label}
            </span>
            {totalVolumePct !== null && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium ${getFulfillmentPillClass(
                  totalVolumePct
                )}`}
              >
                Plnění objemu {totalVolumePct} %
              </span>
            )}
            {phaseSummary.avgRating !== null && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium ${getRatingPillClass(
                  Math.round(phaseSummary.avgRating)
                )}`}
              >
                <Star className="w-3 h-3 fill-current" />
                Ø {formatNumberCz(phaseSummary.avgRating, 1)} / 5
              </span>
            )}
            {demoPreview && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium zone-pill-I4 border border-[var(--zone-i4)]/30">
                <Sparkles className="w-3 h-3" />
                Ukázkový náhled (bez uložení)
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Vyhodnocení ročního tréninkového cyklu ({analytics.bounds.rangeText}) – porovnání
            plánu se skutečností z deníku a hodnocení jednotlivých období z Termínovky.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {/* Přepínač sezóny */}
          <div className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1">
            <button
              type="button"
              onClick={() => setSeasonStartYear((y) => y - 1)}
              title="Předchozí sezóna"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              aria-label="Výběr sezóny RTC"
              value={seasonStartYear}
              onChange={(e) => setSeasonStartYear(Number(e.target.value))}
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
              onClick={() => setSeasonStartYear((y) => y + 1)}
              title="Další sezóna"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Šablona plánu RTC */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowPresetMenu((prev) => !prev)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Šablona plánu</span>
              <ChevronDown className="w-3 h-3 text-[var(--text-muted)]" />
            </button>

            {showPresetMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowPresetMenu(false)}
                />
                <div className="absolute right-0 mt-1.5 w-64 z-40 bento-card p-1.5 shadow-xl animate-trend-popover">
                  <div className="px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Předvyplnit orientační plán RTC
                  </div>
                  {(Object.keys(RTC_PLAN_PRESETS) as RtcPresetKey[]).map((key) => {
                    const preset = RTC_PLAN_PRESETS[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleApplyPreset(key)}
                        className="w-full text-left px-2.5 py-2 rounded-[10px] hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <div className="text-xs font-medium text-[var(--text-primary)]">
                          {preset.label}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {preset.subtitle}
                        </div>
                      </button>
                    );
                  })}
                  <div className="my-1 border-t border-[var(--border-subtle)]" />
                  <button
                    type="button"
                    onClick={() => {
                      handleResetPlan();
                      setShowPresetMenu(false);
                    }}
                    className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-xs text-[var(--text-secondary)] hover:text-[var(--zone-i5p)] hover:bg-[var(--bg-hover)]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Vymazat plánované hodnoty</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Ukázková sezóna */}
          <button
            type="button"
            onClick={() => setDemoPreview((prev) => !prev)}
            title="Zobrazí ukázkovou biatlonovou sezónu včetně hodnocení RTC bez přepsání tvých dat"
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border ${
              demoPreview
                ? 'zone-pill-I4 border-[var(--zone-i4)]/40'
                : 'bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-subtle)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{demoPreview ? 'Ukončit ukázku' : 'Ukázková sezóna'}</span>
          </button>

          {/* Export CSV */}
          <button
            type="button"
            onClick={() =>
              exportRtcEvaluationCsv({
                evaluation: activeEvaluation,
                analytics,
              })
            }
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">CSV</span>
          </button>

          {/* Tisk */}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tisk</span>
          </button>
        </div>
      </section>

      {/* 2. SOUHRNNÉ KPI KARTY (4 BENTO KARTY) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Celkový objem */}
        <div className="bento-card p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="trend-section-label">Objem zatížení RTC</span>
            <TrendingUp className="w-4 h-4 text-[var(--accent)]" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-mono font-semibold text-[var(--text-primary)]">
                {formatNumberCz(actualTotalHours, 1)} h
              </span>
              <span className="text-xs font-mono text-[var(--text-muted)]">
                / {plan.totalHours !== '' ? `${formatNumberCz(Number(plan.totalHours), 1)} h` : 'plán nezadán'}
              </span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-[var(--bg-input)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, totalVolumePct ?? 0)}%`,
                  backgroundColor: getFulfillmentColor(totalVolumePct),
                }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--text-secondary)] font-mono">
              {formatMinutesToHours(analytics.totalLoadMinutes)} celkem
            </span>
            {totalVolumePct !== null ? (
              <span
                className="font-mono font-medium"
                style={{ color: getFulfillmentColor(totalVolumePct) }}
              >
                {totalVolumePct} % plánu
              </span>
            ) : (
              <span className="text-[var(--text-muted)]">Nastav plán níže</span>
            )}
          </div>
        </div>

        {/* KPI 2: DZ / JZ */}
        <div className="bento-card p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="trend-section-label">Dny &amp; jednotky (DZ / JZ)</span>
            <CalendarRange className="w-4 h-4 text-[var(--zone-i3)]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">DZ (dnů)</div>
              <div className="text-xl font-mono font-semibold text-[var(--text-primary)]">
                {analytics.dzDays}
                {plan.dzDays !== '' && (
                  <span className="text-xs font-normal text-[var(--text-muted)]">
                    {' '}
                    / {plan.dzDays}
                  </span>
                )}
              </div>
              {dzPct !== null && (
                <div
                  className="text-[11px] font-mono mt-0.5"
                  style={{ color: getFulfillmentColor(dzPct) }}
                >
                  {dzPct} %
                </div>
              )}
            </div>
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">JZ (jednotek)</div>
              <div className="text-xl font-mono font-semibold text-[var(--text-primary)]">
                {analytics.jzUnits}
                {plan.jzUnits !== '' && (
                  <span className="text-xs font-normal text-[var(--text-muted)]">
                    {' '}
                    / {plan.jzUnits}
                  </span>
                )}
              </div>
              {jzPct !== null && (
                <div
                  className="text-[11px] font-mono mt-0.5"
                  style={{ color: getFulfillmentColor(jzPct) }}
                >
                  {jzPct} %
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-input)] font-mono">
              Závody: {analytics.raceDays}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-input)] font-mono">
              Nemoc: {analytics.sickDays} d
            </span>
          </div>
        </div>

        {/* KPI 3: Střelba */}
        <div className="bento-card p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="trend-section-label">Střelba v RTC</span>
            <Target className="w-4 h-4 text-[var(--zone-i4)]" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-mono font-semibold text-[var(--text-primary)]">
                {analytics.shooting.accuracyPct !== null
                  ? `${analytics.shooting.accuracyPct} %`
                  : '—'}
              </span>
              {plan.shootingAccuracyPct !== '' && (
                <span className="text-xs font-mono text-[var(--text-muted)]">
                  cíl {plan.shootingAccuracyPct} %
                </span>
              )}
            </div>
            <div className="text-xs font-mono text-[var(--text-secondary)] mt-1">
              {analytics.shooting.shots.toLocaleString('cs-CZ')} ran
              {plan.shootingShots !== '' && (
                <span className="text-[var(--text-muted)]">
                  {' '}
                  / {Number(plan.shootingShots).toLocaleString('cs-CZ')} ({shotsPct ?? 0} %)
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
            <span>
              Ležka:{' '}
              <strong className="text-[var(--text-primary)]">
                {analytics.shooting.proneAccuracyPct !== null
                  ? `${analytics.shooting.proneAccuracyPct} %`
                  : '—'}
              </strong>
            </span>
            <span>
              Stojka:{' '}
              <strong className="text-[var(--text-primary)]">
                {analytics.shooting.standingAccuracyPct !== null
                  ? `${analytics.shooting.standingAccuracyPct} %`
                  : '—'}
              </strong>
            </span>
          </div>
        </div>

        {/* KPI 4: Průměrné hodnocení fází */}
        <div className="bento-card p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="trend-section-label">Hodnocení období RTC</span>
            <Award className="w-4 h-4 text-[var(--zone-i1)]" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-mono font-semibold text-[var(--text-primary)]">
                {phaseSummary.avgRating !== null
                  ? `${formatNumberCz(phaseSummary.avgRating, 1)} / 5`
                  : '—'}
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                ({phaseSummary.ratedCount}/{phaseSummary.totalPhases} fází)
              </span>
            </div>
            <div className="flex items-center gap-1 mt-2">
              {[1, 2, 3, 4, 5].map((num) => {
                const filled =
                  phaseSummary.avgRating !== null &&
                  phaseSummary.avgRating >= num - 0.25;
                return (
                  <Star
                    key={num}
                    className={`w-4 h-4 ${
                      filled
                        ? 'text-[var(--zone-i4)] fill-[var(--zone-i4)]'
                        : 'text-[var(--border-strong)]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--text-secondary)]">
              Splněno:{' '}
              <strong className="font-mono text-[var(--zone-i1)]">
                {phaseSummary.achievedCount}
              </strong>
              {phaseSummary.partialCount > 0 && (
                <>
                  {' · '}Částečně:{' '}
                  <strong className="font-mono text-[var(--zone-i4)]">
                    {phaseSummary.partialCount}
                  </strong>
                </>
              )}
            </span>
            <button
              type="button"
              onClick={onOpenAnalyticsTab}
              className="no-print text-[var(--accent)] hover:underline inline-flex items-center gap-1"
            >
              <span>Analytika</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>
      </section>

      {/* 3. PLÁN VS. SKUTEČNOST (HLAVNÍ UKAZATELE + INTENZITNÍ PÁSMA) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* 3A: Hlavní ukazatele RTC */}
        <div className="bento-panel p-4 sm:p-5 xl:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Plán vs. skutečnost — klíčové ukazatele
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Zadej roční cíle RTC. Skutečnost se počítá automaticky ze záznamů v deníku.
              </p>
            </div>
            {weeklyTargetBasedHours && plan.totalHours === '' && (
              <button
                type="button"
                onClick={() => updatePlanField('totalHours', weeklyTargetBasedHours)}
                className="no-print text-[11px] px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] hover:opacity-90"
              >
                Použít cíl z profilu ({weeklyTargetBasedHours} h)
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2 pr-3 font-medium">Ukazatel</th>
                  <th className="py-2 px-2 font-medium text-right w-28">Plán RTC</th>
                  <th className="py-2 px-2 font-medium text-right w-24">Skutečnost</th>
                  <th className="py-2 px-2 font-medium text-right w-20">Rozdíl</th>
                  <th className="py-2 pl-2 font-medium text-right w-28">Plnění</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {coreMetricRows.map((row) => {
                  const planned = plan[row.key];
                  const pNum = planned === '' ? null : Number(planned);
                  const diff =
                    pNum !== null && row.actual !== null
                      ? round1(row.actual - pNum)
                      : null;
                  const pct = getFulfillmentPct(row.actual, planned);

                  return (
                    <tr
                      key={row.key}
                      className="hover:bg-[var(--bg-hover)] transition-colors"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-[var(--text-primary)]">
                          {row.label}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {row.subtitle}
                        </div>
                      </td>

                      <td className="py-2.5 px-2 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <input
                            type="number"
                            inputMode="decimal"
                            step={row.decimals > 0 ? '0.5' : '1'}
                            min={0}
                            max={row.max}
                            placeholder="—"
                            aria-label={`Plán: ${row.label}`}
                            value={planned}
                            onChange={(e) =>
                              updatePlanField(
                                row.key,
                                parseInputNum(e.target.value, row.decimals, row.max)
                              )
                            }
                            className="trend-input w-20 px-2 py-1 text-right font-mono text-xs"
                          />
                          <span className="text-[11px] text-[var(--text-muted)] w-6 text-left">
                            {row.unit}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-2 text-right font-mono font-medium text-[var(--text-primary)] whitespace-nowrap">
                        {row.actual !== null
                          ? `${formatNumberCz(row.actual, row.decimals)} ${row.unit}`
                          : '—'}
                      </td>

                      <td className="py-2.5 px-2 text-right font-mono whitespace-nowrap">
                        {diff !== null ? (
                          <span
                            style={{
                              color:
                                diff >= 0 ? 'var(--zone-i1)' : 'var(--zone-i5p)',
                            }}
                          >
                            {diff > 0 ? '+' : ''}
                            {formatNumberCz(diff, row.decimals)}
                            {row.isPercentMetric ? ' p.b.' : ''}
                          </span>
                        ) : (
                          <span className="text-[var(--text-zero)]">—</span>
                        )}
                      </td>

                      <td className="py-2.5 pl-2 text-right">
                        {pct !== null ? (
                          <div className="flex flex-col items-end gap-1">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-medium ${getFulfillmentPillClass(
                                pct
                              )}`}
                            >
                              {pct} %
                            </span>
                            <div className="w-20 h-1 rounded-full bg-[var(--bg-input)] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(100, pct)}%`,
                                  backgroundColor: getFulfillmentColor(pct),
                                }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-[var(--text-zero)] font-mono">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* 3B: Intenzitní pásma (VOL, I1–I6) — Plán vs. Skutečnost */}
        <div className="bento-panel p-4 sm:p-5 xl:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Intenzitní pásma (VOL, I1–I6) — plán vs. skutečnost
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Srovnání rozložení ročního objemu do pásem intenzity a polarizace.
              </p>
            </div>
            {zonePlanSummary.sumAll > 0 &&
              plan.totalHours !== zonePlanSummary.sumAll && (
                <button
                  type="button"
                  onClick={() => updatePlanField('totalHours', zonePlanSummary.sumAll)}
                  className="no-print text-[11px] px-2.5 py-1 rounded-full bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]"
                  title="Nastaví celkový plán hodin podle součtu zadaných zón"
                >
                  Převzít součet zón ({formatNumberCz(zonePlanSummary.sumAll, 1)} h)
                </button>
              )}
          </div>

          <div className="space-y-2.5">
            {INTENSITY_ZONES.map((zone) => {
              const plannedH = plan.zoneHours[zone.id];
              const pNum = plannedH === '' ? null : Number(plannedH);
              const actualH = round1(analytics.zoneMinutes[zone.id] / 60);
              const pct = getFulfillmentPct(actualH, plannedH);
              const actualShare =
                analytics.totalLoadMinutes > 0
                  ? round1(
                      (analytics.zoneMinutes[zone.id] / analytics.totalLoadMinutes) *
                        100
                    )
                  : 0;
              const plannedShare =
                pNum !== null && zonePlanSummary.sumAll > 0
                  ? round1((pNum / zonePlanSummary.sumAll) * 100)
                  : null;

              const planBarW =
                pNum !== null ? Math.min(100, (pNum / maxZoneHours) * 100) : 0;
              const actualBarW = Math.min(100, (actualH / maxZoneHours) * 100);
              const hrLabel = getZoneHrLabel(zone.id, hrZones, zone.hrRangeLabel);

              return (
                <div
                  key={zone.id}
                  className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-2.5 sm:px-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-[140px]">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold ${zone.badgeClass}`}
                      >
                        {zone.label}
                      </span>
                      <div>
                        <div className="text-xs font-medium text-[var(--text-primary)] leading-tight">
                          {zone.shortDesc}
                        </div>
                        <div className="text-[10px] font-mono text-[var(--text-muted)]">
                          {hrLabel}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 ml-auto">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[var(--text-muted)] hidden sm:inline">
                          Plán
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.5"
                          min={0}
                          max={5000}
                          placeholder="—"
                          aria-label={`Plán ${zone.label} v hodinách`}
                          value={plannedH}
                          onChange={(e) =>
                            updateZonePlan(
                              zone.id,
                              parseInputNum(e.target.value, 1, 5000)
                            )
                          }
                          className="trend-input w-16 px-2 py-1 text-right font-mono text-xs"
                        />
                        <span className="text-[11px] text-[var(--text-muted)]">h</span>
                      </div>

                      <div className="text-right min-w-[68px]">
                        <div className="text-xs font-mono font-semibold text-[var(--text-primary)]">
                          {formatNumberCz(actualH, 1)} h
                        </div>
                        <div className="text-[10px] font-mono text-[var(--text-muted)]">
                          {actualShare} %
                          {plannedShare !== null ? ` / ${plannedShare} %` : ''}
                        </div>
                      </div>

                      <div className="w-14 text-right">
                        {pct !== null ? (
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-mono font-medium ${getFulfillmentPillClass(
                              pct
                            )}`}
                          >
                            {pct} %
                          </span>
                        ) : (
                          <span className="text-xs font-mono text-[var(--text-zero)]">
                            —
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Vizuální porovnávací pruhy: horní tenký = Plán, spodní barevný = Skutečnost */}
                  <div className="mt-2 space-y-1">
                    <div className="h-1.5 rounded-full bg-[var(--bg-input)] overflow-hidden relative">
                      {pNum !== null && pNum > 0 && (
                        <div
                          className="absolute inset-y-0 left-0 rounded-full opacity-35"
                          style={{
                            width: `${planBarW}%`,
                            backgroundColor: zone.barColor,
                          }}
                          title={`Plán: ${pNum} h`}
                        />
                      )}
                      <div
                        className="absolute inset-y-0 left-0 rounded-full"
                        style={{
                          width: `${actualBarW}%`,
                          backgroundColor: zone.barColor,
                        }}
                        title={`Skutečnost: ${actualH} h`}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Polarizace: Plán vs. Skutečnost */}
          <div className="mt-4 pt-3.5 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="trend-section-label">
                Polarizace intenzity (Skutečnost vs. Plán)
              </span>
              <span className="text-[11px] font-mono text-[var(--text-muted)]">
                Součet zón: {formatNumberCz(actualTotalHours, 1)} h / plán{' '}
                {zonePlanSummary.sumAll > 0
                  ? `${formatNumberCz(zonePlanSummary.sumAll, 1)} h`
                  : '—'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-3 py-2">
                <div className="text-[10px] text-[var(--text-muted)]">
                  Nízká (VOL–I2)
                </div>
                <div className="text-sm font-mono font-semibold text-[var(--zone-i1)] mt-0.5">
                  {analytics.lowIntensityPct} %
                </div>
                <div className="text-[10px] font-mono text-[var(--text-muted)]">
                  Plán: {zonePlanSummary.lowPct !== null ? `${zonePlanSummary.lowPct} %` : '—'}
                </div>
              </div>

              <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-3 py-2">
                <div className="text-[10px] text-[var(--text-muted)]">
                  Střední (I3–I4)
                </div>
                <div className="text-sm font-mono font-semibold text-[var(--zone-i3)] mt-0.5">
                  {analytics.midIntensityPct} %
                </div>
                <div className="text-[10px] font-mono text-[var(--text-muted)]">
                  Plán: {zonePlanSummary.midPct !== null ? `${zonePlanSummary.midPct} %` : '—'}
                </div>
              </div>

              <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-3 py-2">
                <div className="text-[10px] text-[var(--text-muted)]">
                  Vysoká (I5–I6)
                </div>
                <div className="text-sm font-mono font-semibold text-[var(--zone-i5p)] mt-0.5">
                  {analytics.highIntensityPct} %
                </div>
                <div className="text-[10px] font-mono text-[var(--text-muted)]">
                  Plán: {zonePlanSummary.highPct !== null ? `${zonePlanSummary.highPct} %` : '—'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. HODNOCENÍ PO OBDOBÍCH / FÁZÍCH RTC (PROPOJENO S TERMÍNOVKOU) */}
      <section className="bento-panel p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Hodnocení po obdobích / fázích RTC
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-[var(--bg-input)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                {analytics.phases.length} fází z Termínovky
              </span>
              {phaseSummary.plannedHoursSum > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-[var(--bg-input)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                  Součet plánů fází: {formatNumberCz(phaseSummary.plannedHoursSum, 1)} h
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Jednotlivá období přebírá aplikace automaticky z Termínovky. Každé období můžeš
              oznámkovat na škále 1–5, porovnat s plánem a doplnit slovní hodnocení.
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {/* Filtr fází */}
            <div className="inline-flex items-center gap-0.5 bg-[var(--bg-input)] p-1 rounded-full border border-[var(--border-subtle)]">
              {(
                [
                  { id: 'all', label: 'Vše' },
                  { id: 'rated', label: 'Hodnocené' },
                  { id: 'unrated', label: 'Nehodnocené' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPhaseFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-full text-xs ${
                    phaseFilter === opt.id
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium shadow-[var(--glow-active)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleAllPhases}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-full text-xs font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]"
            >
              {allCollapsed ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Rozbalit vše</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Sbalit vše</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenTerminovkaTab}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-strong)] text-[var(--accent)] border border-[var(--accent-border)]"
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>Upravit fáze v Termínovce</span>
            </button>
          </div>
        </div>

        {/* Rychlý přehledový pás všech fází RTC */}
        {analytics.phases.length > 0 && (
          <div className="no-print grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2">
            {analytics.phases.map((row) => {
              const style =
                PHASE_COLOR_STYLES[row.phase.color] || PHASE_COLOR_STYLES.slate;
              const ev =
                activeEvaluation.phaseEvaluations[row.phase.id] ||
                createEmptyPhaseEvaluation(row.phase.id);
              const actualH = round1(row.totalMinutes / 60);
              const pct = getFulfillmentPct(actualH, ev.plannedHours);

              return (
                <button
                  key={row.phase.id}
                  type="button"
                  onClick={() => scrollToPhase(row.phase.id)}
                  className="text-left rounded-[12px] bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] p-2.5 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} />
                      <span className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                        {row.phase.name}
                      </span>
                    </div>
                    {ev.rating > 0 && (
                      <span
                        className={`shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold ${getRatingPillClass(
                          ev.rating
                        )}`}
                      >
                        {ev.rating}/5
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="flex items-baseline justify-between text-[11px] font-mono">
                      <span className="text-[var(--text-primary)] font-medium">
                        {formatNumberCz(actualH, 1)} h
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {ev.plannedHours !== ''
                          ? `/ ${formatNumberCz(Number(ev.plannedHours), 0)} h`
                          : 'bez plánu'}
                      </span>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-[var(--bg-input)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, pct ?? (actualH > 0 ? 100 : 0))}%`,
                          backgroundColor:
                            pct !== null
                              ? getFulfillmentColor(pct)
                              : 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Karty jednotlivých období / fází RTC */}
        {filteredPhases.length === 0 ? (
          <div className="bento-card p-8 text-center text-xs text-[var(--text-muted)]">
            Pro vybraný filtr nejsou k dispozici žádné fáze RTC.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredPhases.map((row) => {
              const style =
                PHASE_COLOR_STYLES[row.phase.color] || PHASE_COLOR_STYLES.slate;
              const ev =
                activeEvaluation.phaseEvaluations[row.phase.id] ||
                createEmptyPhaseEvaluation(row.phase.id);
              const isCollapsed = Boolean(collapsedPhases[row.phase.id]);
              const actualH = round1(row.totalMinutes / 60);
              const hoursPct = getFulfillmentPct(actualH, ev.plannedHours);
              const phaseDzPct = getFulfillmentPct(row.dzDays, ev.plannedDz);
              const phaseShotsPct = getFulfillmentPct(
                row.shootingShots,
                ev.plannedShots
              );
              const statusBadge = getPhaseTimelineStatus(
                row.phase.startDate,
                row.phase.endDate,
                todayIso
              );

              return (
                <article
                  key={row.phase.id}
                  id={`rtc-phase-${row.phase.id}`}
                  className={`bento-card overflow-hidden border-l-[3px] ${style.border}`}
                >
                  {/* Hlavička fáze */}
                  <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dot}`} />
                        <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                          {row.phase.name}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                        <span className="text-xs font-mono text-[var(--text-muted)]">
                          {formatDateRangeCz(row.phase.startDate, row.phase.endDate)} ·{' '}
                          {formatNumberCz(row.weeksCount, 1)} týd.
                        </span>
                        {ev.goalStatus !== 'not-set' && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${getGoalStatusPillClass(
                              ev.goalStatus
                            )}`}
                          >
                            {PHASE_GOAL_STATUS_LABELS[ev.goalStatus]}
                          </span>
                        )}
                      </div>
                      {row.phase.description && (
                        <p className="text-xs text-[var(--text-secondary)] mt-1">
                          {row.phase.description}
                        </p>
                      )}
                    </div>

                    {/* Rychlé hodnocení 1–5 + sbalení */}
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <div className="flex items-center gap-1 bg-[var(--bg-input)] p-1 rounded-full border border-[var(--border-subtle)]">
                        <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] px-1.5">
                          Hodnocení
                        </span>
                        {[1, 2, 3, 4, 5].map((score) => {
                          const active = ev.rating === score;
                          return (
                            <button
                              key={score}
                              type="button"
                              title={`${score} – ${RTC_RATING_LABELS[score]}`}
                              onClick={() =>
                                updatePhaseEval(row.phase.id, {
                                  rating: active ? 0 : score,
                                })
                              }
                              className={`w-7 h-7 rounded-full text-xs font-mono font-semibold transition-all ${
                                active
                                  ? 'text-white shadow-sm'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                              }`}
                              style={
                                active
                                  ? { backgroundColor: getRatingColor(score) }
                                  : undefined
                              }
                            >
                              {score}
                            </button>
                          );
                        })}
                      </div>

                      <span
                        className="text-xs font-medium min-w-[110px] text-right hidden sm:inline"
                        style={{ color: getRatingColor(ev.rating) }}
                      >
                        {RTC_RATING_LABELS[ev.rating]}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedPhases((prev) => ({
                            ...prev,
                            [row.phase.id]: !prev[row.phase.id],
                          }))
                        }
                        aria-label={isCollapsed ? 'Rozbalit fázi' : 'Sbalit fázi'}
                        className="no-print w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        {isCollapsed ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronUp className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Detail fáze: metriky Plán vs. Skutečnost + poznámky */}
                  {!isCollapsed && (
                    <div className="px-4 pb-4 pt-3 border-t border-[var(--border-subtle)] space-y-4 animate-collapse-in">
                      {/* Řádek metrik Plán vs. Skutečnost */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {/* Objem fáze */}
                        <div className="rounded-[12px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-3">
                          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                            <span>Objem hodin</span>
                            {hoursPct !== null && (
                              <span
                                className="font-mono font-medium"
                                style={{ color: getFulfillmentColor(hoursPct) }}
                              >
                                {hoursPct} %
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <span className="text-base font-mono font-semibold text-[var(--text-primary)]">
                              {formatNumberCz(actualH, 1)} h
                            </span>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-[var(--text-muted)]">
                                Plán
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                step="1"
                                min={0}
                                max={2000}
                                placeholder="—"
                                aria-label={`Plán hodin pro ${row.phase.name}`}
                                value={ev.plannedHours}
                                onChange={(e) =>
                                  updatePhaseEval(row.phase.id, {
                                    plannedHours: parseInputNum(
                                      e.target.value,
                                      1,
                                      2000
                                    ),
                                  })
                                }
                                className="trend-input w-16 px-2 py-0.5 text-right font-mono text-xs"
                              />
                              <span className="text-[11px] text-[var(--text-muted)]">
                                h
                              </span>
                            </div>
                          </div>
                          <div className="mt-2 h-1.5 rounded-full bg-[var(--bg-input)] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, hoursPct ?? 0)}%`,
                                backgroundColor: getFulfillmentColor(hoursPct),
                              }}
                            />
                          </div>
                          <div className="mt-1.5 text-[10px] font-mono text-[var(--text-muted)]">
                            Ø {formatMinutesToHours(row.avgWeeklyMinutes)} / aktivní týden
                          </div>
                        </div>

                        {/* DZ / JZ fáze */}
                        <div className="rounded-[12px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-3">
                          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                            <span>Tréninkové dny (DZ)</span>
                            {phaseDzPct !== null && (
                              <span
                                className="font-mono font-medium"
                                style={{ color: getFulfillmentColor(phaseDzPct) }}
                              >
                                {phaseDzPct} %
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <span className="text-base font-mono font-semibold text-[var(--text-primary)]">
                              {row.dzDays} d
                            </span>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-[var(--text-muted)]">
                                Plán
                              </span>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                max={366}
                                placeholder="—"
                                aria-label={`Plán DZ pro ${row.phase.name}`}
                                value={ev.plannedDz}
                                onChange={(e) =>
                                  updatePhaseEval(row.phase.id, {
                                    plannedDz: parseInputNum(e.target.value, 0, 366),
                                  })
                                }
                                className="trend-input w-14 px-2 py-0.5 text-right font-mono text-xs"
                              />
                              <span className="text-[11px] text-[var(--text-muted)]">
                                d
                              </span>
                            </div>
                          </div>
                          <div className="mt-2 flex items-center gap-2 text-[11px] font-mono text-[var(--text-secondary)]">
                            <span>JZ: {row.jzUnits}</span>
                            <span>·</span>
                            <span>Závody: {row.raceDays}</span>
                            <span>·</span>
                            <span>Nemoc: {row.sickDays}</span>
                          </div>
                        </div>

                        {/* Střelba fáze */}
                        <div className="rounded-[12px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-3">
                          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                            <span>Střelba v období</span>
                            {phaseShotsPct !== null && (
                              <span
                                className="font-mono font-medium"
                                style={{ color: getFulfillmentColor(phaseShotsPct) }}
                              >
                                {phaseShotsPct} %
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <span className="text-base font-mono font-semibold text-[var(--text-primary)]">
                              {row.shootingShots.toLocaleString('cs-CZ')} ran
                            </span>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-[var(--text-muted)]">
                                Plán
                              </span>
                              <input
                                type="number"
                                inputMode="numeric"
                                step="50"
                                min={0}
                                max={20000}
                                placeholder="—"
                                aria-label={`Plán ran pro ${row.phase.name}`}
                                value={ev.plannedShots}
                                onChange={(e) =>
                                  updatePhaseEval(row.phase.id, {
                                    plannedShots: parseInputNum(
                                      e.target.value,
                                      0,
                                      20000
                                    ),
                                  })
                                }
                                className="trend-input w-16 px-2 py-0.5 text-right font-mono text-xs"
                              />
                            </div>
                          </div>
                          <div className="mt-2 text-[11px] font-mono text-[var(--text-secondary)]">
                            Úspěšnost:{' '}
                            <strong className="text-[var(--text-primary)]">
                              {row.shootingAccuracyPct !== null
                                ? `${row.shootingAccuracyPct} %`
                                : '—'}
                            </strong>
                          </div>
                        </div>

                        {/* Polarizace intenzity v období */}
                        <div className="rounded-[12px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-3 flex flex-col justify-between">
                          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                            <span>Intenzita (N / S / V)</span>
                            <button
                              type="button"
                              onClick={() => onJumpToDay(row.phase.startDate)}
                              className="no-print text-[var(--accent)] hover:underline inline-flex items-center gap-0.5"
                              title="Přejít na začátek období v deníku Skutečnost"
                            >
                              <span>Deník</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          </div>

                          <div className="mt-2 h-2 rounded-full bg-[var(--bg-input)] overflow-hidden flex">
                            {row.totalMinutes > 0 && (
                              <>
                                <div
                                  style={{
                                    width: `${row.lowPct}%`,
                                    backgroundColor: 'var(--zone-i1)',
                                  }}
                                  title={`Nízká (VOL–I2): ${row.lowPct} %`}
                                />
                                <div
                                  style={{
                                    width: `${row.midPct}%`,
                                    backgroundColor: 'var(--zone-i3)',
                                  }}
                                  title={`Střední (I3–I4): ${row.midPct} %`}
                                />
                                <div
                                  style={{
                                    width: `${row.highPct}%`,
                                    backgroundColor: 'var(--zone-i5p)',
                                  }}
                                  title={`Vysoká (I5–I6): ${row.highPct} %`}
                                />
                              </>
                            )}
                          </div>

                          <div className="mt-2 flex items-center justify-between text-[11px] font-mono">
                            <span className="text-[var(--zone-i1)]">
                              N {row.lowPct}%
                            </span>
                            <span className="text-[var(--zone-i3)]">
                              S {row.midPct}%
                            </span>
                            <span className="text-[var(--zone-i5p)]">
                              V {row.highPct}%
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Splnění cílů + textové poznámky */}
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-medium text-[var(--text-muted)]">
                            Splnění cílů období:
                          </span>
                          {(
                            [
                              { id: 'achieved', label: 'Splněno' },
                              { id: 'partial', label: 'Částečně' },
                              { id: 'missed', label: 'Nesplněno' },
                            ] as const
                          ).map((opt) => {
                            const active = ev.goalStatus === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  updatePhaseEval(row.phase.id, {
                                    goalStatus: active ? 'not-set' : opt.id,
                                  })
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                                  active
                                    ? `${getGoalStatusPillClass(opt.id)} border-current/30`
                                    : 'bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-transparent'
                                }`}
                              >
                                {active && <CheckCircle2 className="w-3 h-3" />}
                                <span>{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                              Zhodnocení období
                            </label>
                            <textarea
                              rows={2}
                              value={ev.note}
                              onChange={(e) =>
                                updatePhaseEval(row.phase.id, {
                                  note: e.target.value,
                                })
                              }
                              placeholder="Co se povedlo, zdravotní výpadky, změny oproti plánu, reakce na zatížení…"
                              className="trend-input w-full px-3 py-2 text-xs leading-relaxed resize-y"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                              Doporučení / zaměření pro další období
                            </label>
                            <textarea
                              rows={2}
                              value={ev.nextFocus}
                              onChange={(e) =>
                                updatePhaseEval(row.phase.id, {
                                  nextFocus: e.target.value,
                                })
                              }
                              placeholder="Na co navázat v dalším bloku nebo upravit pro příští RTC…"
                              className="trend-input w-full px-3 py-2 text-xs leading-relaxed resize-y"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. CELKOVÉ SHRNUTÍ RTC */}
      <section className="bento-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Celkový závěr ročního tréninkového cyklu ({analytics.bounds.label})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Souhrnné zhodnocení sezóny pro tisk, archivaci nebo konzultaci s trenérem.
            </p>
          </div>
          {activeEvaluation.updatedAt && !demoPreview && (
            <span className="text-[11px] font-mono text-[var(--text-muted)]">
              Uloženo{' '}
              {new Date(activeEvaluation.updatedAt).toLocaleString('cs-CZ', {
                day: 'numeric',
                month: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
        </div>
        <textarea
          rows={3}
          value={activeEvaluation.overallNote}
          onChange={(e) =>
            updateEvaluation((prev) => ({
              ...prev,
              overallNote: e.target.value,
            }))
          }
          placeholder="Celkové zhodnocení splnění sezónního plánu, posun ve vytrvalosti a střelbě, hlavní ponaučení pro další RTC…"
          className="trend-input w-full px-3 py-2.5 text-xs leading-relaxed resize-y"
        />
      </section>
    </div>
  );
};
