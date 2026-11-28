import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  DayRecord,
  IntensityZoneId,
  ShootingBout,
  ShootingIntensity,
  ShootingPosition,
  SleepRecord,
  SportConfig,
  SportId,
} from '../../types/training';
import {
  formatMinutesToHours,
  getDayTotalLoadMinutes,
} from '../../config/trainingConfig';
import {
  formatShotTimePair,
  getShootingIntensityMeta,
  isBoutFilled,
  normalizeShootingBouts,
  parseBoutTimes,
  SHOOTING_INTENSITY_OPTIONS,
} from '../../utils/shootingUtils';
import {
  analyzeShootingSheetPhoto,
  MissingApiKeyError,
  prepareImageDataUrlForAi,
} from '../../utils/shootingAi';

interface DayCardProps {
  day: DayRecord;
  sports: SportConfig[];
  isSelected: boolean;
  onSelectDay: (date: string) => void;
  onUpdatePhase: (
    date: string,
    phase: 'morning' | 'forenoon' | 'afternoon',
    value: string
  ) => void;
  onUpdateHrMorning: (date: string, value: number | '') => void;
  onUpdateSleep: (date: string, partialSleep: Partial<SleepRecord>) => void;
  onUpdateTrainingRpe: (date: string, value: number | '') => void;
  onUpdateShootingBouts: (date: string, bouts: ShootingBout[]) => void;
  onUpdateIndicator: (
    date: string,
    field: 'dz' | 'jz' | 'sick' | 'race',
    value: boolean | number
  ) => void;
  onUpdateRegeneration: (
    date: string,
    field: 'activeMinutes' | 'passiveMinutes',
    value: number
  ) => void;
  onUpdateSportZone: (
    date: string,
    sportId: SportId,
    zoneId: IntensityZoneId,
    minutes: number
  ) => void;
  onSimulateImportActivity: (date: string) => void;
  onOpenShootingTab?: () => void;
}

const SLEEP_QUALITY_LABELS: Record<number, string> = {
  1: '1 · Velmi špatný',
  2: '2 · Horší',
  3: '3 · Průměrný',
  4: '4 · Dobrý',
  5: '5 · Výborný',
};

const READINESS_LABELS: Record<number, string> = {
  1: '1 · Vyčerpaný',
  2: '2 · Unavený',
  3: '3 · Normální',
  4: '4 · Odpočatý',
  5: '5 · Plný síly',
};

function getRpeLabel(val: number | ''): string {
  const n = Number(val);
  if (!n) return '';
  if (n <= 2) return 'Velmi lehký';
  if (n <= 4) return 'Lehký';
  if (n <= 6) return 'Středně těžký';
  if (n <= 8) return 'Těžký';
  return 'Maximální úsilí';
}

function getRpeButtonActiveClass(num: number): string {
  if (num <= 3) return 'bg-emerald-600 text-white border-emerald-600';
  if (num <= 6) return 'bg-amber-500 text-white border-amber-500';
  if (num <= 8) return 'bg-orange-600 text-white border-orange-600';
  return 'bg-rose-600 text-white border-rose-600';
}

function AutoResizeTextarea({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  className: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.max(34, el.scrollHeight + 2)}px`;
  };

  useLayoutEffect(() => {
    adjustHeight();
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      style={{ resize: 'none', overflow: 'hidden' }}
      onChange={(e) => onChange(e.target.value)}
      onInput={adjustHeight}
      className={className}
    />
  );
}

export const DayCard: React.FC<DayCardProps> = ({
  day,
  sports,
  isSelected,
  onSelectDay,
  onUpdatePhase,
  onUpdateHrMorning,
  onUpdateSleep,
  onUpdateTrainingRpe,
  onUpdateShootingBouts,
  onUpdateIndicator,
  onOpenShootingTab,
}) => {
  const [showSleepForm, setShowSleepForm] = useState(false);
  const [showShootingAi, setShowShootingAi] = useState(false);
  const [showBulkIntensity, setShowBulkIntensity] = useState(false);
  const [aiAthleteName, setAiAthleteName] = useState(() => {
    try {
      return localStorage.getItem('trend_shooting_ai_name') || 'Matěj';
    } catch {
      return 'Matěj';
    }
  });
  const [aiPhotoDataUrl, setAiPhotoDataUrl] = useState('');
  const [aiPhotoName, setAiPhotoName] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStatusMsg, setAiStatusMsg] = useState('');
  const [aiStatusType, setAiStatusType] = useState<'success' | 'warning' | 'error' | ''>('');
  const [aiAvailableNames, setAiAvailableNames] = useState<string[]>([]);
  const [aiReplaceExisting, setAiReplaceExisting] = useState(true);
  const [showApiKeyInput, setShowApiKeyInput] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState(() => {
    try {
      return localStorage.getItem('trend_gemini_api_key') || '';
    } catch {
      return '';
    }
  });

  const shootingBouts = normalizeShootingBouts(day.shootingBouts);
  const validBouts = shootingBouts.filter((b) => b.misses !== '');
  const totalShots = validBouts.length * 5;
  const totalMisses = validBouts.reduce(
    (sum, b) => sum + (Number(b.misses) || 0),
    0
  );
  const accuracyPct =
    totalShots > 0 ? Math.round(((totalShots - totalMisses) / totalShots) * 100) : null;
  const proneCount = shootingBouts.filter((b) => b.position === 'L').length;
  const standingCount = shootingBouts.filter((b) => b.position === 'S').length;
  const parsedShotTimes = shootingBouts.map((b) => parseBoutTimes(b.firstShotTime));
  const firstShotTimes = parsedShotTimes
    .map((t) => t.firstShotSec)
    .filter((t): t is number => t !== null);
  const lastShotTimes = parsedShotTimes
    .map((t) => t.lastShotSec)
    .filter((t): t is number => t !== null);
  const avgFirstShotSec =
    firstShotTimes.length > 0
      ? Math.round(
          (firstShotTimes.reduce((sum, t) => sum + t, 0) / firstShotTimes.length) * 10
        ) / 10
      : null;
  const avgLastShotSec =
    lastShotTimes.length > 0
      ? Math.round(
          (lastShotTimes.reduce((sum, t) => sum + t, 0) / lastShotTimes.length) * 10
        ) / 10
      : null;

  const handleAddBout = (position: ShootingPosition) => {
    const nextId =
      shootingBouts.reduce((max, b) => Math.max(max, b.id), 0) + 1;
    const lastIntensity =
      shootingBouts.length > 0
        ? shootingBouts[shootingBouts.length - 1].intensity || 'KLID'
        : 'KLID';
    const newBout: ShootingBout = {
      id: nextId,
      position,
      intensity: lastIntensity,
      misses: 0,
      clockPositions: '',
      firstShotTime: '',
    };
    onUpdateShootingBouts(day.date, [...shootingBouts, newBout]);
  };

  const handleUpdateBout = (
    idx: number,
    patch: Partial<ShootingBout>
  ) => {
    const next = shootingBouts.map((b, i) => {
      if (i !== idx) return b;
      return { ...b, ...patch };
    });
    onUpdateShootingBouts(day.date, next);
  };

  const handleRemoveBout = (idx: number) => {
    const next = shootingBouts.filter((_, i) => i !== idx);
    onUpdateShootingBouts(day.date, next);
  };

  const handleApplyIntensityToAll = (intensity: ShootingIntensity) => {
    const next = shootingBouts.map((b) => ({ ...b, intensity }));
    onUpdateShootingBouts(day.date, next);
    setShowBulkIntensity(false);
  };

  const uniqueIntensities = Array.from(
    new Set(shootingBouts.map((b) => b.intensity || '').filter(Boolean))
  );
  const commonIntensity: ShootingIntensity | '' =
    shootingBouts.length > 0 &&
    uniqueIntensities.length === 1 &&
    shootingBouts.every((b) => b.intensity === uniqueIntensities[0])
      ? (uniqueIntensities[0] as ShootingIntensity)
      : '';
  const commonIntensityMeta = getShootingIntensityMeta(commonIntensity);

  const handlePhotoFileSelect = async (file?: File) => {
    if (!file) return;
    setAiPhotoName(file.name || 'fotka-strelby.jpg');
    setAiStatusMsg('');
    setAiStatusType('');
    setAiAvailableNames([]);
    try {
      const prepared = await prepareImageDataUrlForAi(file);
      setAiPhotoDataUrl(prepared);
    } catch {
      setAiStatusMsg('Nepodařilo se načíst vybranou fotku.');
      setAiStatusType('error');
    }
  };

  const handleRunShootingAi = async (overrideName?: string) => {
    const targetName = (overrideName ?? aiAthleteName).trim();
    if (overrideName !== undefined) {
      setAiAthleteName(overrideName);
    }
    if (!aiPhotoDataUrl) {
      setAiStatusMsg('Nejprve prosím vlož fotku střeleckého listu.');
      setAiStatusType('warning');
      return;
    }
    if (!targetName) {
      setAiStatusMsg('Zadej prosím jméno závodníka, kterého má AI zapsat.');
      setAiStatusType('warning');
      return;
    }
    setAiLoading(true);
    setAiStatusMsg('');
    setAiStatusType('');
    setAiAvailableNames([]);
    try {
      localStorage.setItem('trend_shooting_ai_name', targetName);
      if (geminiApiKey.trim()) {
        localStorage.setItem('trend_gemini_api_key', geminiApiKey.trim());
      }
    } catch {}

    try {
      const res = await analyzeShootingSheetPhoto({
        imageDataUrl: aiPhotoDataUrl,
        athleteName: targetName,
        browserApiKey: geminiApiKey,
      });

      if (res.availableNames.length > 0) {
        setAiAvailableNames(res.availableNames);
      }

      if (!res.found || res.bouts.length === 0) {
        setAiStatusType('warning');
        setAiStatusMsg(
          res.availableNames.length > 0
            ? `Jméno „${targetName}“ jsem na fotce nenašel. Vyber níže jméno z listu:`
            : `Pro jméno „${targetName}“ jsem na fotce nenašel žádné zapsané položky.`
        );
        return;
      }

      if (aiReplaceExisting) {
        onUpdateShootingBouts(day.date, res.bouts);
      } else {
        const existingFilled = shootingBouts.filter(isBoutFilled);
        const baseId = existingFilled.reduce((m, b) => Math.max(m, b.id), 0);
        const appended = res.bouts.map((b, i) => ({
          ...b,
          id: baseId + i + 1,
        }));
        onUpdateShootingBouts(day.date, [...existingFilled, ...appended]);
      }

      const intMeta = getShootingIntensityMeta(res.sheetIntensity);
      const hasTimes = res.bouts.some((b) => b.firstShotTime.trim() !== '');
      setAiStatusType('success');
      setAiStatusMsg(
        `✓ Zapsáno ${res.bouts.length} položek pro „${res.athleteFound}“` +
          (intMeta ? ` · intenzita ${intMeta.label}` : '') +
          (hasTimes ? ' · vč. časů' : ' · bez časů')
      );
    } catch (err: unknown) {
      if (err instanceof MissingApiKeyError) {
        setShowApiKeyInput(true);
        setAiStatusType('warning');
        setAiStatusMsg(err.message);
      } else {
        const message =
          err instanceof Error
            ? err.message
            : 'Nepodařilo se rozpoznat střelbu z fotky.';
        setAiStatusType('error');
        setAiStatusMsg(message);
      }
    } finally {
      setAiLoading(false);
    }
  };

  const totalLoadMin = getDayTotalLoadMinutes(day, sports);
  const totalRegenMin =
    day.regeneration.activeMinutes + day.regeneration.passiveMinutes;

  const sleep: SleepRecord = day.sleep || {
    hours: '',
    quality: 0,
    readiness: 0,
    soreness: '',
    note: '',
  };

  const hasSleepData =
    sleep.hours !== '' ||
    sleep.quality > 0 ||
    sleep.readiness > 0 ||
    sleep.soreness !== '';

  const currentRpe: number | '' =
    day.rpe.training !== undefined
      ? day.rpe.training
      : day.rpe.afternoon || day.rpe.forenoon || '';

  const parseNumOrEmpty = (raw: string, maxVal: number): number | '' => {
    if (raw.trim() === '') return '';
    const num = Math.max(0, Math.min(maxVal, Number(raw)));
    return Number.isNaN(num) ? '' : num;
  };

  const rpeNumber = currentRpe === '' ? 0 : Number(currentRpe);
  const rpeVisualColor =
    rpeNumber === 0
      ? 'var(--text-muted)'
      : rpeNumber <= 3
      ? 'var(--zone-i1)'
      : rpeNumber <= 6
      ? 'var(--zone-i4)'
      : rpeNumber <= 8
      ? 'var(--zone-i5)'
      : 'var(--zone-i5p)';

  return (
    <article
      id={`day-card-${day.date}`}
      onClick={() => onSelectDay(day.date)}
      className={
        isSelected
          ? 'bento-card-active overflow-hidden'
          : 'bento-card hover:border-[var(--border-default)] overflow-hidden'
      }
    >
      {/* Hlavička dne (bez DZ a JZ) */}
      <div
        className={`px-4 py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 ${
          isSelected ? 'bg-[var(--accent-column)]' : ''
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            {isSelected && (
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
            )}
            <div className="flex items-baseline gap-2">
              <h3 className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] leading-tight">
                {day.dayName}
              </h3>
              <span className="text-xs font-mono text-[var(--text-muted)]">
                {day.dateShort}
              </span>
            </div>
          </div>

          <div className="h-3.5 w-px bg-[var(--border-subtle)]" />

          <div className="flex items-center gap-2 text-xs font-mono">
            <span
              className={
                totalLoadMin > 0
                  ? 'font-medium text-[var(--text-primary)]'
                  : 'text-[var(--text-zero)]'
              }
            >
              {formatMinutesToHours(totalLoadMin)}
            </span>
            {totalRegenMin > 0 && (
              <span className="text-[11px] text-[var(--text-muted)]">
                Reg {totalRegenMin}m
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 text-xs">
          <button
            type="button"
            onClick={() => onUpdateIndicator(day.date, 'race', !day.indicators.race)}
            className={`px-2.5 py-1 rounded-full border ${
              day.indicators.race
                ? 'zone-pill-I5plus border-[var(--zone-i5p)]/30 font-medium'
                : 'bg-transparent border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] font-normal'
            }`}
          >
            Závod
          </button>

          <button
            type="button"
            onClick={() => onUpdateIndicator(day.date, 'sick', !day.indicators.sick)}
            className={`px-2.5 py-1 rounded-full border ${
              day.indicators.sick
                ? 'zone-pill-I4 border-[var(--zone-i4)]/30 font-medium'
                : 'bg-transparent border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] font-normal'
            }`}
          >
            Nemoc
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3.5">
        {/* 1. Tepová frekvence ráno + malé "+" pro dotazník spánku sportovce */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-2">
              <label className="trend-section-label">
                Tepová frekvence ráno
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={220}
                  placeholder="–"
                  value={day.hr.morning}
                  onChange={(e) =>
                    onUpdateHrMorning(
                      day.date,
                      parseNumOrEmpty(e.target.value, 220)
                    )
                  }
                  className="trend-input w-14 py-1 text-center font-mono text-xs font-medium"
                />
                <span className="text-[11px] font-mono text-[var(--text-muted)]">
                  bpm
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowSleepForm((prev) => !prev)}
                title="Dotazník: Jak jsem se vyspal"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border ${
                  showSleepForm || hasSleepData
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)] font-medium'
                    : 'bg-transparent border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] font-normal'
                }`}
              >
                <span className="text-xs leading-none">+</span>
                <span>Spánek</span>
              </button>
            </div>

            {hasSleepData && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[var(--text-secondary)]">
                {sleep.hours !== '' && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-input)]">
                    {sleep.hours} h
                  </span>
                )}
                {sleep.quality > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-input)]">
                    Spánek {sleep.quality}/5
                  </span>
                )}
                {sleep.readiness > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-input)]">
                    Pocit {sleep.readiness}/5
                  </span>
                )}
                {sleep.soreness && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-input)] font-sans">
                    Svaly: {sleep.soreness}
                  </span>
                )}
              </div>
            )}
          </div>

          {showSleepForm && (
            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 space-y-3 animate-collapse-in">
              <div className="flex items-center justify-between">
                <span className="trend-section-label">
                  Ranní dotazník sportovce — Jak jsem se vyspal
                </span>
                <button
                  type="button"
                  onClick={() => setShowSleepForm(false)}
                  className="px-2.5 py-0.5 rounded-full text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  Hotovo ✕
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Délka spánku (hodiny)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={16}
                    placeholder="–"
                    value={sleep.hours}
                    onChange={(e) =>
                      onUpdateSleep(day.date, {
                        hours: e.target.value === '' ? '' : Number(e.target.value),
                      })
                    }
                    className="trend-input w-28 px-3 py-1.5 text-sm font-mono font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Svalová únava / bolest
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {['Žádná', 'Mírná', 'Střední', 'Velká'].map((lvl) => {
                      const active = sleep.soreness === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() =>
                            onUpdateSleep(day.date, {
                              soreness: active ? '' : lvl,
                            })
                          }
                          className={`px-2.5 py-1 rounded-full text-xs border ${
                            active
                              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)] font-medium'
                              : 'bg-[var(--bg-input)] border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-[var(--text-secondary)]">
                    Kvalita spánku (1 = špatný, 5 = výborný)
                  </label>
                  {sleep.quality > 0 && (
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      {SLEEP_QUALITY_LABELS[sleep.quality]}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const active = sleep.quality === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          onUpdateSleep(day.date, {
                            quality: active ? 0 : n,
                          })
                        }
                        className={`py-1.5 rounded-[8px] font-mono text-xs border ${
                          active
                            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)] font-medium'
                            : 'bg-[var(--bg-input)] border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-[var(--text-secondary)]">
                    Ranní pocit a připravenost na trénink (1 = vyčerpaný, 5 = plný síly)
                  </label>
                  {sleep.readiness > 0 && (
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      {READINESS_LABELS[sleep.readiness]}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const active = sleep.readiness === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          onUpdateSleep(day.date, {
                            readiness: active ? 0 : n,
                          })
                        }
                        className={`py-1.5 rounded-[8px] font-mono text-xs border ${
                          active
                            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)] font-medium'
                            : 'bg-[var(--bg-input)] border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 2. Fáze dne: Ráno, Dopoledne, Odpoledne */}
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-[96px_1fr] items-start gap-2">
            <label className="text-[13px] font-medium text-[var(--text-secondary)] pt-1.5">
              Ráno
            </label>
            <AutoResizeTextarea
              value={day.phases.morning}
              onChange={(val) => onUpdatePhase(day.date, 'morning', val)}
              className="trend-input block w-full px-3 py-1.5 text-[13px] font-normal leading-snug resize-none overflow-hidden"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[96px_1fr] items-start gap-2">
            <label className="text-[13px] font-medium text-[var(--text-secondary)] pt-1.5">
              Dopoledne
            </label>
            <AutoResizeTextarea
              value={day.phases.forenoon}
              onChange={(val) => onUpdatePhase(day.date, 'forenoon', val)}
              className="trend-input block w-full px-3 py-1.5 text-[13px] font-normal leading-snug resize-none overflow-hidden"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[96px_1fr] items-start gap-2">
            <label className="text-[13px] font-medium text-[var(--text-secondary)] pt-1.5">
              Odpoledne
            </label>
            <AutoResizeTextarea
              value={day.phases.afternoon}
              onChange={(val) => onUpdatePhase(day.date, 'afternoon', val)}
              className="trend-input block w-full px-3 py-1.5 text-[13px] font-normal leading-snug resize-none overflow-hidden"
            />
          </div>
        </div>

        {/* 3. Kolonka RPE (1–10) s jemnou vizuální indikací zátěže */}
        <div className="grid grid-cols-1 sm:grid-cols-[96px_1fr] items-center gap-2">
          <label className="text-[13px] font-medium text-[var(--text-secondary)]">
            RPE (1–10)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="number"
              min={1}
              max={10}
              placeholder="–"
              value={currentRpe}
              onChange={(e) =>
                onUpdateTrainingRpe(
                  day.date,
                  parseNumOrEmpty(e.target.value, 10)
                )
              }
              style={
                rpeNumber > 0
                  ? { color: rpeVisualColor }
                  : undefined
              }
              className="trend-input w-16 px-2.5 py-1.5 text-[13px] font-mono font-medium text-center"
            />

            {/* Jemný 10dílný vizuální indikátor zátěže (pouze vizuálně) */}
            <div
              aria-hidden="true"
              className="flex items-center gap-1"
            >
              {Array.from({ length: 10 }, (_, i) => {
                const seg = i + 1;
                const active = rpeNumber >= seg;
                const segColor =
                  seg <= 3
                    ? 'var(--zone-i1)'
                    : seg <= 6
                    ? 'var(--zone-i4)'
                    : seg <= 8
                    ? 'var(--zone-i5)'
                    : 'var(--zone-i5p)';
                return (
                  <span
                    key={seg}
                    style={{
                      backgroundColor: active ? segColor : 'var(--bg-input-hover)',
                      opacity: active ? 0.9 : 0.45,
                    }}
                    className="w-1.5 h-2.5 rounded-[2px] transition-colors"
                  />
                );
              })}
            </div>

            {currentRpe !== '' && (
              <span
                style={{ color: rpeVisualColor }}
                className="text-xs font-medium"
              >
                {getRpeLabel(currentRpe)}
              </span>
            )}
          </div>
        </div>

        {/* 4. Tréninková střelba — nad výsledkem hodiny (1–12), vedle čas 1. rány + Ležka/Stojka + AI Foto */}
        <div className="space-y-2 pt-2.5 border-t border-[var(--border-subtle)]">
          <div className="grid grid-cols-1 sm:grid-cols-[96px_1fr] items-start gap-2">
            <div className="flex sm:flex-col items-center sm:items-start justify-between gap-1 pt-1">
              <div className="flex items-center gap-1.5">
                <label className="text-[13px] font-medium text-[var(--text-secondary)]">
                  Střelba
                </label>
                <button
                  type="button"
                  onClick={() => setShowShootingAi((prev) => !prev)}
                  title="Vložit fotku se střelbami – AI rozpozná položky, polohu, hodiny i čas 1. rány"
                  className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-xs ${
                    showShootingAi
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  +
                </button>
              </div>
              {shootingBouts.length > 0 && (
                <span className="text-[11px] font-mono text-[var(--text-muted)]">
                  {proneCount}L · {standingCount}S
                </span>
              )}
            </div>

            <div className="space-y-2">
              {shootingBouts.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {shootingBouts.map((bout, idx) => {
                    const missesNum =
                      bout.misses === '' ? null : Number(bout.misses);
                    const missColorClass =
                      missesNum === null
                        ? 'text-[var(--text-muted)]'
                        : 'text-[var(--text-primary)]';

                    return (
                      <div
                        key={`bout-${bout.id}-${idx}`}
                        className="group relative rounded-[10px] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] px-2 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => handleRemoveBout(idx)}
                          title="Odebrat položku"
                          className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-default)] text-[var(--text-muted)] hover:bg-[var(--zone-i5p)] hover:border-[var(--zone-i5p)] hover:text-white text-[10px] leading-none flex items-center justify-center opacity-0 group-hover:opacity-100"
                        >
                          ×
                        </button>

                        <div className="grid grid-cols-[1fr_auto] items-stretch gap-1.5">
                          <div className="flex flex-col items-center justify-center min-w-[38px]">
                            <input
                              type="text"
                              value={bout.clockPositions}
                              placeholder={missesNum === 0 ? '·' : 'hod.'}
                              title="Kde byly chyby na hodinách (1–12), např. 10 nebo 3, 11"
                              onChange={(e) =>
                                handleUpdateBout(idx, {
                                  clockPositions: e.target.value,
                                })
                              }
                              className="w-full text-center font-mono text-[10px] text-[var(--text-muted)] bg-transparent focus:bg-[var(--bg-card)] rounded-[4px] px-0.5 py-0 focus:outline-none placeholder:text-[var(--text-placeholder)]"
                            />
                            <input
                              type="number"
                              min={0}
                              max={5}
                              value={bout.misses}
                              placeholder="0"
                              title="Výsledek položky (počet chyb 0–5)"
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw === '') {
                                  handleUpdateBout(idx, { misses: '' });
                                } else {
                                  const n = Math.max(0, Math.min(5, Number(raw)));
                                  handleUpdateBout(idx, {
                                    misses: Number.isNaN(n) ? '' : n,
                                  });
                                }
                              }}
                              className={`w-full text-center font-mono text-[15px] font-semibold leading-tight bg-transparent focus:bg-[var(--bg-card)] rounded-[4px] focus:outline-none ${missColorClass}`}
                            />
                          </div>

                          <div className="flex flex-col items-end justify-between pl-1.5 border-l border-[var(--border-subtle)] min-w-[58px]">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateBout(idx, {
                                    position: bout.position === 'L' ? 'S' : 'L',
                                  })
                                }
                                title={
                                  bout.position === 'L'
                                    ? 'Ležka (kliknutím přepneš na Stojku)'
                                    : 'Stojka (kliknutím přepneš na Ležku)'
                                }
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium leading-none ${
                                  bout.position === 'L'
                                    ? 'zone-pill-I3'
                                    : 'zone-pill-I4'
                                }`}
                              >
                                {bout.position}
                              </button>

                              {(() => {
                                const intMeta = getShootingIntensityMeta(
                                  bout.intensity
                                );
                                return (
                                  <select
                                    value={bout.intensity || ''}
                                    onChange={(e) =>
                                      handleUpdateBout(idx, {
                                        intensity: e.target.value as
                                          | ShootingIntensity
                                          | '',
                                      })
                                    }
                                    title={
                                      intMeta
                                        ? `Intenzita: ${intMeta.label} (${intMeta.shortDesc})`
                                        : 'Vybrat intenzitu zatížení (Klid, I1–I6)'
                                    }
                                    className={`appearance-none cursor-pointer px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium leading-none text-center focus:outline-none ${
                                      intMeta
                                        ? intMeta.badgeClass
                                        : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                                    }`}
                                  >
                                    <option
                                      value=""
                                      className="bg-[var(--bg-card)] text-[var(--text-secondary)]"
                                    >
                                      Int.
                                    </option>
                                    {SHOOTING_INTENSITY_OPTIONS.map((opt) => (
                                      <option
                                        key={opt.id}
                                        value={opt.id}
                                        className="bg-[var(--bg-card)] text-[var(--text-primary)]"
                                      >
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                );
                              })()}
                            </div>

                            <div
                              className="flex items-baseline justify-end gap-0.5 mt-0.5"
                              title="Čas: první rána / poslední rána v sekundách (např. 12/34)"
                            >
                              <input
                                type="text"
                                value={bout.firstShotTime}
                                placeholder="–"
                                onChange={(e) =>
                                  handleUpdateBout(idx, {
                                    firstShotTime: e.target.value,
                                  })
                                }
                                className="w-[48px] text-right font-mono text-[11px] font-medium text-[var(--text-secondary)] bg-transparent focus:bg-[var(--bg-card)] rounded-[4px] px-0.5 focus:outline-none placeholder:text-[var(--text-placeholder)]"
                              />
                              <span className="text-[10px] font-mono text-[var(--text-muted)]">
                                s
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {/* Spodní lišta: ghost pill tlačítka s drobnou barevnou tečkou */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleAddBout('L')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-normal text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--zone-i3)]" />
                    <span>+ Ležka</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddBout('S')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-normal text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--zone-i4)]" />
                    <span>+ Stojka</span>
                  </button>
                  {shootingBouts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowBulkIntensity((prev) => !prev)}
                      title="Nastavit stejnou intenzitu všem položkám najednou"
                      className={`px-2.5 py-1 rounded-full text-xs ${
                        showBulkIntensity
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                          : commonIntensityMeta
                          ? commonIntensityMeta.badgeClass
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] font-normal'
                      }`}
                    >
                      {commonIntensityMeta
                        ? `Všem: ${commonIntensityMeta.label}`
                        : 'Intenzita všem'}
                    </button>
                  )}
                  {shootingBouts.length === 0 && (
                    <span className="text-[11px] text-[var(--text-muted)] ml-1">
                      hodiny nad výsledkem · čas 1./posl. rána (12/34)
                    </span>
                  )}
                </div>

                {shootingBouts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono text-[var(--text-secondary)]">
                    {accuracyPct !== null && (
                      <span>
                        <strong className="font-medium text-[var(--text-primary)]">
                          {accuracyPct} %
                        </strong>{' '}
                        ({totalMisses} ch.)
                      </span>
                    )}
                    {(avgFirstShotSec !== null || avgLastShotSec !== null) && (
                      <span>
                        Ø{' '}
                        <strong className="font-medium text-[var(--text-primary)]">
                          {formatShotTimePair(avgFirstShotSec, avgLastShotSec, false)}s
                        </strong>
                      </span>
                    )}
                    {onOpenShootingTab && (
                      <button
                        type="button"
                        onClick={onOpenShootingTab}
                        className="font-sans text-xs font-medium text-[var(--accent)] hover:underline px-1 py-0.5 rounded-[4px]"
                      >
                        Grafy →
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Jednokliková volba intenzity pro všechny položky najednou */}
              {showBulkIntensity && shootingBouts.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1">
                  <span className="trend-section-label mr-1">
                    Nastavit všem:
                  </span>
                  {SHOOTING_INTENSITY_OPTIONS.map((opt) => (
                    <button
                      key={`bulk-${opt.id}`}
                      type="button"
                      onClick={() => handleApplyIntensityToAll(opt.id)}
                      title={`${opt.label} — ${opt.shortDesc}`}
                      className={`px-2 py-0.5 rounded-[6px] text-[11px] font-mono font-medium border ${
                        commonIntensity === opt.id
                          ? 'ring-1 ring-[var(--accent)] ' + opt.badgeClass
                          : opt.badgeClass
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {showShootingAi && (
            <div
              onPaste={(e) => {
                const items = e.clipboardData?.items;
                if (!items) return;
                for (let i = 0; i < items.length; i++) {
                  if (items[i].type.indexOf('image') !== -1) {
                    const file = items[i].getAsFile();
                    if (file) handlePhotoFileSelect(file);
                  }
                }
              }}
              className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-medium uppercase tracking-[0.06em]">
                    AI Střelba
                  </span>
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    Rozpoznání položek, časů a minut z fotky
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowApiKeyInput((prev) => !prev)}
                    className="px-2 py-0.5 rounded-[4px] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    {showApiKeyInput ? 'Skrýt API klíč' : 'API klíč'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowShootingAi(false)}
                    className="w-6 h-6 rounded-[4px] text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-center"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {showApiKeyInput && (
                <div className="space-y-1.5 bg-[var(--bg-card)] p-2.5 rounded-[8px] border border-[var(--border-subtle)]">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <label className="text-[11px] text-[var(--text-secondary)] shrink-0">
                      Gemini API klíč:
                    </label>
                    <input
                      type="password"
                      placeholder="AIzaSy... (vlož jednou, uloží se automaticky)"
                      value={geminiApiKey}
                      onChange={(e) => {
                        const val = e.target.value;
                        setGeminiApiKey(val);
                        try {
                          if (val.trim()) {
                            localStorage.setItem('trend_gemini_api_key', val.trim());
                          } else {
                            localStorage.removeItem('trend_gemini_api_key');
                          }
                        } catch {}
                      }}
                      className="trend-input flex-1 px-2.5 py-1 text-xs font-mono"
                    />
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Klíč získáš zdarma na{' '}
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[var(--accent)] underline"
                    >
                      aistudio.google.com/apikey
                    </a>{' '}
                    (nebo ho přidej do souboru <code className="font-mono">.env</code> jako{' '}
                    <code className="font-mono">GEMINI_API_KEY=...</code>).
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr_auto] gap-2.5 items-end">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Jméno střelce na fotce
                  </label>
                  <input
                    type="text"
                    placeholder="např. Luky, Štěpán…"
                    value={aiAthleteName}
                    onChange={(e) => setAiAthleteName(e.target.value)}
                    className="trend-input w-full px-2.5 py-1.5 text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Fotka střeleckého listu (nebo Ctrl+V)
                  </label>
                  <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-[8px] bg-[var(--bg-input)] border border-dashed border-[var(--border-default)] hover:border-[var(--border-strong)] cursor-pointer text-xs text-[var(--text-secondary)]">
                    <span className="truncate">
                      {aiPhotoName
                        ? `📷 ${aiPhotoName}`
                        : '+ Vybrat fotku se střelbami...'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        handlePhotoFileSelect(e.target.files?.[0])
                      }
                      className="hidden"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => handleRunShootingAi()}
                  className="px-3.5 py-1.5 rounded-[8px] text-xs font-medium bg-[var(--accent-soft-strong)] text-[var(--accent)] border border-[var(--accent-border)] hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                >
                  {aiLoading ? 'AI čte fotku...' : 'Rozpoznat a zapsat'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text-secondary)] select-none">
                  <input
                    type="checkbox"
                    checked={aiReplaceExisting}
                    onChange={(e) => setAiReplaceExisting(e.target.checked)}
                    className="rounded accent-[var(--accent)]"
                  />
                  <span>Nahradit stávající položky v tomto dni</span>
                </label>
                <span className="text-[10px] text-[var(--text-muted)]">
                  Čte L/S, výsledek, hodiny nahoře i časy (12/34 jen pokud jsou na listu)
                </span>
              </div>

              {(aiPhotoDataUrl || aiStatusMsg || aiAvailableNames.length > 0) && (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {aiPhotoDataUrl && (
                      <div className="flex items-center gap-2">
                        <img
                          src={aiPhotoDataUrl}
                          alt="Náhled střelby"
                          className="h-10 w-16 object-cover rounded-[6px] border border-[var(--border-default)]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setAiPhotoDataUrl('');
                            setAiPhotoName('');
                            setAiStatusMsg('');
                            setAiStatusType('');
                            setAiAvailableNames([]);
                          }}
                          className="text-[11px] text-[var(--text-muted)] hover:text-[#c46874]"
                        >
                          Odebrat fotku
                        </button>
                      </div>
                    )}
                    {aiStatusMsg && (
                      <span
                        className={`text-xs font-medium ${
                          aiStatusType === 'error'
                            ? 'text-[#c46874]'
                            : aiStatusType === 'warning'
                            ? 'text-[#c89f58]'
                            : 'text-[#68ab83]'
                        }`}
                      >
                        {aiStatusMsg}
                      </span>
                    )}
                  </div>

                  {aiAvailableNames.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
                      <span className="trend-section-label">
                        Jména na fotce:
                      </span>
                      {aiAvailableNames.map((name) => (
                        <button
                          key={`detected-${name}`}
                          type="button"
                          disabled={aiLoading}
                          onClick={() => handleRunShootingAi(name)}
                          className={`px-2 py-0.5 rounded-[6px] text-[11px] border ${
                            name.toLowerCase() === aiAthleteName.trim().toLowerCase()
                              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)] font-medium'
                              : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
