import { IntensityZoneId } from './training';

export type RtcZonePlanMap = Record<IntensityZoneId, number | ''>;

export type PhaseGoalStatus = 'not-set' | 'achieved' | 'partial' | 'missed';

export interface RtcPlanTargets {
  /** Celkový plánovaný objem zatížení za RTC v hodinách */
  totalHours: number | '';
  /** Plánovaný počet tréninkových dnů (DZ) */
  dzDays: number | '';
  /** Plánovaný počet tréninkových jednotek (JZ) */
  jzUnits: number | '';
  /** Plánovaný počet závodních dnů */
  raceDays: number | '';
  /** Plánovaný objem regenerace (aktivní + pasivní) v hodinách */
  regenHours: number | '';
  /** Plánovaný roční objem výstřelů */
  shootingShots: number | '';
  /** Cílová celková úspěšnost střelby (%) */
  shootingAccuracyPct: number | '';
  /** Cílová úspěšnost střelby vleže (%) */
  proneAccuracyPct: number | '';
  /** Cílová úspěšnost střelby vstoje (%) */
  standingAccuracyPct: number | '';
  /** Plánované hodiny v jednotlivých intenzitních pásmech (VOL, I1–I6) */
  zoneHours: RtcZonePlanMap;
}

export interface RtcPhaseEvaluation {
  phaseId: string;
  /** Plánovaný objem hodin pro dané období RTC */
  plannedHours: number | '';
  /** Plánovaný počet tréninkových dnů (DZ) v období */
  plannedDz: number | '';
  /** Plánovaný počet výstřelů v období */
  plannedShots: number | '';
  /** Hodnocení období na škále 1–5 (0 = nehodnoceno) */
  rating: number;
  /** Míra splnění cílů období */
  goalStatus: PhaseGoalStatus;
  /** Slovní zhodnocení období */
  note: string;
  /** Doporučení / zaměření pro další období nebo příští RTC */
  nextFocus: string;
  updatedAt?: string;
}

export interface RtcSeasonEvaluation {
  seasonStartYear: number;
  plan: RtcPlanTargets;
  phaseEvaluations: Record<string, RtcPhaseEvaluation>;
  /** Celkové shrnutí ročního tréninkového cyklu */
  overallNote: string;
  updatedAt?: string;
}

export type RtcPresetKey = 'dorost' | 'juniori' | 'dospeli';
