import { INTENSITY_ZONES } from '../config/trainingConfig';
import {
  PhaseGoalStatus,
  RtcPhaseEvaluation,
  RtcPlanTargets,
  RtcPresetKey,
  RtcSeasonEvaluation,
  RtcZonePlanMap,
} from '../types/rtc';
import { TrainingPhase } from '../types/terminovka';
import { normalizeEmail } from './authStorage';
import { SeasonAnalyticsData } from './seasonAnalyticsUtils';

const STORAGE_KEY_RTC_BASE = 'trend_rtc_evaluation_v1';

export const RTC_RATING_LABELS: Record<number, string> = {
  0: 'Nehodnoceno',
  1: 'Výrazné rezervy',
  2: 'Pod očekáváním',
  3: 'Splněno s výhradami',
  4: 'Velmi dobré',
  5: 'Výborné',
};

export const PHASE_GOAL_STATUS_LABELS: Record<PhaseGoalStatus, string> = {
  'not-set': 'Nehodnoceno',
  achieved: 'Splněno',
  partial: 'Částečně',
  missed: 'Nesplněno',
};

export function createEmptyZonePlan(): RtcZonePlanMap {
  return {
    VOLNA: '',
    I1: '',
    I2: '',
    I3: '',
    I4: '',
    I5: '',
    'I5+': '',
    I6: '',
  };
}

export function createEmptyRtcPlan(): RtcPlanTargets {
  return {
    totalHours: '',
    dzDays: '',
    jzUnits: '',
    raceDays: '',
    regenHours: '',
    shootingShots: '',
    shootingAccuracyPct: '',
    proneAccuracyPct: '',
    standingAccuracyPct: '',
    zoneHours: createEmptyZonePlan(),
  };
}

export function createEmptyPhaseEvaluation(phaseId: string): RtcPhaseEvaluation {
  return {
    phaseId,
    plannedHours: '',
    plannedDz: '',
    plannedShots: '',
    rating: 0,
    goalStatus: 'not-set',
    note: '',
    nextFocus: '',
  };
}

export function createEmptySeasonEvaluation(
  seasonStartYear: number
): RtcSeasonEvaluation {
  return {
    seasonStartYear,
    plan: createEmptyRtcPlan(),
    phaseEvaluations: {},
    overallNote: '',
  };
}

function sanitizeOptionalNumber(
  val: unknown,
  decimals = 1,
  max = 100000
): number | '' {
  if (val === '' || val === null || val === undefined) return '';
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return '';
  const clamped = Math.min(max, n);
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

function normalizeGoalStatus(raw: unknown): PhaseGoalStatus {
  if (raw === 'achieved' || raw === 'partial' || raw === 'missed') return raw;
  return 'not-set';
}

export function normalizeSeasonEvaluation(
  seasonStartYear: number,
  raw?: Partial<RtcSeasonEvaluation> | null
): RtcSeasonEvaluation {
  const base = createEmptySeasonEvaluation(seasonStartYear);
  if (!raw || typeof raw !== 'object') return base;

  const rawPlan = raw.plan || ({} as Partial<RtcPlanTargets>);
  const zoneHours = createEmptyZonePlan();
  for (const z of INTENSITY_ZONES) {
    zoneHours[z.id] = sanitizeOptionalNumber(rawPlan.zoneHours?.[z.id], 1, 5000);
  }

  const phaseEvaluations: Record<string, RtcPhaseEvaluation> = {};
  if (raw.phaseEvaluations && typeof raw.phaseEvaluations === 'object') {
    for (const [phaseId, item] of Object.entries(raw.phaseEvaluations)) {
      if (!item || typeof item !== 'object') continue;
      const ratingNum = Number(item.rating);
      phaseEvaluations[phaseId] = {
        phaseId,
        plannedHours: sanitizeOptionalNumber(item.plannedHours, 1, 2000),
        plannedDz: sanitizeOptionalNumber(item.plannedDz, 0, 366),
        plannedShots: sanitizeOptionalNumber(item.plannedShots, 0, 20000),
        rating:
          Number.isFinite(ratingNum) && ratingNum >= 1 && ratingNum <= 5
            ? Math.round(ratingNum)
            : 0,
        goalStatus: normalizeGoalStatus(item.goalStatus),
        note: typeof item.note === 'string' ? item.note : '',
        nextFocus: typeof item.nextFocus === 'string' ? item.nextFocus : '',
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : undefined,
      };
    }
  }

  return {
    seasonStartYear,
    plan: {
      totalHours: sanitizeOptionalNumber(rawPlan.totalHours, 1, 5000),
      dzDays: sanitizeOptionalNumber(rawPlan.dzDays, 0, 366),
      jzUnits: sanitizeOptionalNumber(rawPlan.jzUnits, 0, 1000),
      raceDays: sanitizeOptionalNumber(rawPlan.raceDays, 0, 150),
      regenHours: sanitizeOptionalNumber(rawPlan.regenHours, 1, 2000),
      shootingShots: sanitizeOptionalNumber(rawPlan.shootingShots, 0, 50000),
      shootingAccuracyPct: sanitizeOptionalNumber(
        rawPlan.shootingAccuracyPct,
        1,
        100
      ),
      proneAccuracyPct: sanitizeOptionalNumber(rawPlan.proneAccuracyPct, 1, 100),
      standingAccuracyPct: sanitizeOptionalNumber(
        rawPlan.standingAccuracyPct,
        1,
        100
      ),
      zoneHours,
    },
    phaseEvaluations,
    overallNote: typeof raw.overallNote === 'string' ? raw.overallNote : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function getRtcStorageKey(ownerEmail: string | null): string {
  return ownerEmail
    ? `${STORAGE_KEY_RTC_BASE}::${normalizeEmail(ownerEmail)}`
    : STORAGE_KEY_RTC_BASE;
}

export function loadAllRtcEvaluations(
  ownerEmail: string | null
): Record<string, RtcSeasonEvaluation> {
  try {
    const raw = localStorage.getItem(getRtcStorageKey(ownerEmail));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const result: Record<string, RtcSeasonEvaluation> = {};
    for (const [yrKey, val] of Object.entries(parsed)) {
      const yr = Number(yrKey);
      if (Number.isFinite(yr)) {
        result[String(yr)] = normalizeSeasonEvaluation(
          yr,
          val as Partial<RtcSeasonEvaluation>
        );
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function loadRtcEvaluationForSeason(
  ownerEmail: string | null,
  seasonStartYear: number
): RtcSeasonEvaluation {
  const all = loadAllRtcEvaluations(ownerEmail);
  return (
    all[String(seasonStartYear)] || createEmptySeasonEvaluation(seasonStartYear)
  );
}

export function saveRtcEvaluationForSeason(
  ownerEmail: string | null,
  evaluation: RtcSeasonEvaluation
): void {
  try {
    const all = loadAllRtcEvaluations(ownerEmail);
    all[String(evaluation.seasonStartYear)] = {
      ...evaluation,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(getRtcStorageKey(ownerEmail), JSON.stringify(all));
  } catch {}
}

/**
 * Předpřipravené realistické biatlonové šablony plánu RTC (vycházejí ze struktury ČSB)
 */
export const RTC_PLAN_PRESETS: Record<
  RtcPresetKey,
  {
    label: string;
    subtitle: string;
    plan: RtcPlanTargets;
    phaseHourWeights: number[];
  }
> = {
  dorost: {
    label: 'Dorost (420 h)',
    subtitle: 'Orientační roční objem pro kategorii dorostu',
    plan: {
      totalHours: 420,
      dzDays: 245,
      jzUnits: 330,
      raceDays: 22,
      regenHours: 55,
      shootingShots: 4500,
      shootingAccuracyPct: 82,
      proneAccuracyPct: 86,
      standingAccuracyPct: 78,
      zoneHours: {
        VOLNA: 34,
        I1: 118,
        I2: 185,
        I3: 42,
        I4: 21,
        I5: 11,
        'I5+': 6,
        I6: 3,
      },
    },
    phaseHourWeights: [0.05, 0.19, 0.21, 0.1, 0.18, 0.22, 0.05],
  },
  juniori: {
    label: 'Junioři (550 h)',
    subtitle: 'Orientační roční objem pro juniorskou kategorii',
    plan: {
      totalHours: 550,
      dzDays: 270,
      jzUnits: 410,
      raceDays: 26,
      regenHours: 75,
      shootingShots: 6200,
      shootingAccuracyPct: 85,
      proneAccuracyPct: 89,
      standingAccuracyPct: 81,
      zoneHours: {
        VOLNA: 44,
        I1: 154,
        I2: 242,
        I3: 55,
        I4: 28,
        I5: 15,
        'I5+': 8,
        I6: 4,
      },
    },
    phaseHourWeights: [0.05, 0.19, 0.21, 0.1, 0.18, 0.22, 0.05],
  },
  dospeli: {
    label: 'Dospělí (680 h)',
    subtitle: 'Orientační roční objem pro seniorskou kategorii',
    plan: {
      totalHours: 680,
      dzDays: 290,
      jzUnits: 470,
      raceDays: 30,
      regenHours: 95,
      shootingShots: 8000,
      shootingAccuracyPct: 88,
      proneAccuracyPct: 91,
      standingAccuracyPct: 85,
      zoneHours: {
        VOLNA: 54,
        I1: 190,
        I2: 299,
        I3: 68,
        I4: 34,
        I5: 19,
        'I5+': 10,
        I6: 6,
      },
    },
    phaseHourWeights: [0.05, 0.19, 0.21, 0.1, 0.18, 0.22, 0.05],
  },
};

export function applyPresetToEvaluation(
  current: RtcSeasonEvaluation,
  presetKey: RtcPresetKey,
  phases: TrainingPhase[]
): RtcSeasonEvaluation {
  const preset = RTC_PLAN_PRESETS[presetKey];
  const nextPhases: Record<string, RtcPhaseEvaluation> = {
    ...current.phaseEvaluations,
  };

  const totalH = Number(preset.plan.totalHours) || 0;
  const totalDz = Number(preset.plan.dzDays) || 0;
  const totalShots = Number(preset.plan.shootingShots) || 0;

  // Pokud má uživatel jiný počet fází než 7, rozdělíme rovnoměrně dle počtu dnů fáze
  const useDefaultWeights = phases.length === preset.phaseHourWeights.length;
  const totalSpanDays = phases.reduce((sum, p) => {
    const ms =
      new Date(p.endDate).getTime() - new Date(p.startDate).getTime() + 86400000;
    return sum + Math.max(1, Math.round(ms / 86400000));
  }, 0);

  phases.forEach((phase, idx) => {
    const existing =
      nextPhases[phase.id] || createEmptyPhaseEvaluation(phase.id);
    let weight: number;
    if (useDefaultWeights) {
      weight = preset.phaseHourWeights[idx];
    } else {
      const ms =
        new Date(phase.endDate).getTime() -
        new Date(phase.startDate).getTime() +
        86400000;
      const days = Math.max(1, Math.round(ms / 86400000));
      weight = totalSpanDays > 0 ? days / totalSpanDays : 1 / Math.max(1, phases.length);
    }

    nextPhases[phase.id] = {
      ...existing,
      plannedHours: Math.round(totalH * weight),
      plannedDz: Math.round(totalDz * weight),
      plannedShots: Math.round(totalShots * weight),
    };
  });

  return {
    ...current,
    plan: {
      ...preset.plan,
      zoneHours: { ...preset.plan.zoneHours },
    },
    phaseEvaluations: nextPhases,
  };
}

/**
 * Ukázkové hodnocení RTC pro režim „Ukázková sezóna“ (pouze v paměti, neukládá se).
 */
export function buildDemoRtcEvaluation(
  seasonStartYear: number,
  phases: TrainingPhase[]
): RtcSeasonEvaluation {
  const base = applyPresetToEvaluation(
    createEmptySeasonEvaluation(seasonStartYear),
    'dorost',
    phases
  );

  const samplePhaseNotes: Array<{
    rating: number;
    goalStatus: PhaseGoalStatus;
    note: string;
    nextFocus: string;
  }> = [
    {
      rating: 4,
      goalStatus: 'achieved',
      note: 'Plynulý odpočinek po sezóně, zátěžové EKG i krevní obraz bez nálezu. Lehká kompenzace splnila účel.',
      nextFocus: 'Postupně navýšit objem v I1–I2 a zapojit silovou přípravu.',
    },
    {
      rating: 5,
      goalStatus: 'achieved',
      note: 'Výborná docházka na tréninky i stabilní ranní TF. Povedl se nárůst aerobního základu na kolečkových lyžích i suchá střelba.',
      nextFocus: 'Udržet pravidelnou regeneraci při přechodu do intenzivnějšího bloku.',
    },
    {
      rating: 4,
      goalStatus: 'achieved',
      note: 'Dvě kvalitní letní soustředění, dobrý posun v rytmu stojky. Krátké 3denní nachlazení v srpnu vyžádalo drobnou redukci I4.',
      nextFocus: 'Přidat kombinované tréninky v prahovém tempu I3–I4.',
    },
    {
      rating: 4,
      goalStatus: 'partial',
      note: 'Letní závody ukázaly dobrou běžeckou formu, ale v závěrečných položkách vstoje se objevily zbytečné chyby z rychlé první rány.',
      nextFocus: 'Stabilizovat čas první rány a dýchání před příjezdem na stav.',
    },
    {
      rating: 5,
      goalStatus: 'achieved',
      note: 'Bezproblémový přechod na sníh, naježděný kvalitní objem a odladěná technika bruslení i práce se zbraní v chladu.',
      nextFocus: 'Nepřepálit začátek prosincových startů, hlídat kvalitu spánku.',
    },
    {
      rating: 4,
      goalStatus: 'achieved',
      note: 'Stabilní výkony v Českém poháru, zlepšení úspěšnosti vleže nad 86 %. Mezi bloky závodů dobře fungovaly krátké regenerační dny.',
      nextFocus: 'Vyladit rychlostní vytrvalost (I5/I5+) na závěrečné MČR.',
    },
    {
      rating: 4,
      goalStatus: 'achieved',
      note: 'Úspěšné uzavření sezóny na MČR bez zranění. Celkově dobrá návaznost plánu na reálné zatížení.',
      nextFocus: 'V příštím RTC mírně navýšit podíl I2 a zaměřit se na konzistenci stojky.',
    },
  ];

  const nextPhaseEvals: Record<string, RtcPhaseEvaluation> = {
    ...base.phaseEvaluations,
  };

  phases.forEach((p, idx) => {
    const sample = samplePhaseNotes[idx % samplePhaseNotes.length];
    nextPhaseEvals[p.id] = {
      ...(nextPhaseEvals[p.id] || createEmptyPhaseEvaluation(p.id)),
      rating: sample.rating,
      goalStatus: sample.goalStatus,
      note: sample.note,
      nextFocus: sample.nextFocus,
    };
  });

  return {
    ...base,
    phaseEvaluations: nextPhaseEvals,
    overallNote:
      'Roční tréninkový cyklus proběhl bez závažnějších zdravotních výpadků. Podařilo se naplnit základní aerobní objem (I1–I2) i střeleckou přípravu. Hlavním prostorem pro zlepšení do další sezóny zůstává stabilita střelby vstoje v závodní intenzitě I4–I5.',
  };
}

export function exportRtcEvaluationCsv(params: {
  evaluation: RtcSeasonEvaluation;
  analytics: SeasonAnalyticsData;
}): void {
  const { evaluation, analytics } = params;
  const plan = evaluation.plan;
  const actualTotalHours = Math.round((analytics.totalLoadMinutes / 60) * 10) / 10;
  const actualRegenHours =
    Math.round(
      ((analytics.activeRegenMinutes + analytics.passiveRegenMinutes) / 60) * 10
    ) / 10;

  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const pct = (actual: number | null, planned: number | '') => {
    if (actual === null || planned === '' || Number(planned) <= 0) return '';
    return `${Math.round((actual / Number(planned)) * 100)} %`;
  };

  const lines: string[] = [];
  lines.push(`Hodnocení RTC;Sezóna ${analytics.bounds.label};${analytics.bounds.rangeText}`);
  lines.push('');

  lines.push('PLÁN VS. SKUTEČNOST — HLAVNÍ UKAZATELE');
  lines.push('Ukazatel;Plán RTC;Skutečnost;Rozdíl;Plnění');
  const addMetricRow = (
    name: string,
    planned: number | '',
    actual: number | null,
    unit: string
  ) => {
    const pNum = planned === '' ? null : Number(planned);
    const diff =
      pNum !== null && actual !== null
        ? Math.round((actual - pNum) * 10) / 10
        : '';
    lines.push(
      [
        name,
        pNum !== null ? `${pNum} ${unit}` : '',
        actual !== null ? `${actual} ${unit}` : '',
        diff !== '' ? `${Number(diff) > 0 ? '+' : ''}${diff} ${unit}` : '',
        pct(actual, planned),
      ]
        .map(esc)
        .join(';')
    );
  };

  addMetricRow('Celkový objem zatížení', plan.totalHours, actualTotalHours, 'h');
  addMetricRow('Tréninkové dny (DZ)', plan.dzDays, analytics.dzDays, 'dnů');
  addMetricRow('Tréninkové jednotky (JZ)', plan.jzUnits, analytics.jzUnits, 'JZ');
  addMetricRow('Závodní dny', plan.raceDays, analytics.raceDays, 'dnů');
  addMetricRow('Regenerace celkem', plan.regenHours, actualRegenHours, 'h');
  addMetricRow('Objem střelby', plan.shootingShots, analytics.shooting.shots, 'ran');
  addMetricRow(
    'Úspěšnost střelby celkem',
    plan.shootingAccuracyPct,
    analytics.shooting.accuracyPct,
    '%'
  );
  addMetricRow(
    'Úspěšnost ležka',
    plan.proneAccuracyPct,
    analytics.shooting.proneAccuracyPct,
    '%'
  );
  addMetricRow(
    'Úspěšnost stojka',
    plan.standingAccuracyPct,
    analytics.shooting.standingAccuracyPct,
    '%'
  );

  lines.push('');
  lines.push('INTENZITNÍ PÁSMA (VOL, I1–I6)');
  lines.push('Pásmo;Plán (h);Skutečnost (h);Rozdíl (h);Plnění');
  for (const z of INTENSITY_ZONES) {
    const pH = plan.zoneHours[z.id];
    const aH = Math.round((analytics.zoneMinutes[z.id] / 60) * 10) / 10;
    const diff = pH !== '' ? Math.round((aH - Number(pH)) * 10) / 10 : '';
    lines.push(
      [
        `${z.label} – ${z.name}`,
        pH !== '' ? pH : '',
        aH,
        diff !== '' ? `${Number(diff) > 0 ? '+' : ''}${diff}` : '',
        pct(aH, pH),
      ]
        .map(esc)
        .join(';')
    );
  }

  lines.push('');
  lines.push('HODNOCENÍ PO OBDOBÍCH / FÁZÍCH RTC');
  lines.push(
    'Fáze;Od;Do;Plán (h);Skutečnost (h);Plnění %;Plán DZ;Skut. DZ;Plán ran;Skut. ran;Úspěšnost %;Hodnocení (1-5);Splnění cílů;Zhodnocení;Doporučení'
  );
  for (const row of analytics.phases) {
    const ev =
      evaluation.phaseEvaluations[row.phase.id] ||
      createEmptyPhaseEvaluation(row.phase.id);
    const actualH = Math.round((row.totalMinutes / 60) * 10) / 10;
    lines.push(
      [
        row.phase.name,
        row.phase.startDate,
        row.phase.endDate,
        ev.plannedHours,
        actualH,
        pct(actualH, ev.plannedHours),
        ev.plannedDz,
        row.dzDays,
        ev.plannedShots,
        row.shootingShots,
        row.shootingAccuracyPct !== null ? `${row.shootingAccuracyPct} %` : '',
        ev.rating > 0 ? `${ev.rating}/5` : '',
        PHASE_GOAL_STATUS_LABELS[ev.goalStatus],
        ev.note,
        ev.nextFocus,
      ]
        .map(esc)
        .join(';')
    );
  }

  if (evaluation.overallNote.trim()) {
    lines.push('');
    lines.push('CELKOVÉ ZHODNOCENÍ RTC');
    lines.push(esc(evaluation.overallNote));
  }

  const csv = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hodnoceni-rtc-${analytics.bounds.label.replace('/', '-')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
