export type IntensityZoneId =
  | 'VOLNA'
  | 'I1'
  | 'I2'
  | 'I3'
  | 'I4'
  | 'I5'
  | 'I5+'
  | 'I6';

export interface IntensityZoneConfig {
  id: IntensityZoneId;
  label: string;
  shortDesc: string;
  name: string;
  description: string;
  hrRangeLabel: string;
  textColorClass: string;
  badgeClass: string;
  barColor: string;
  rowBgClass: string;
}

export type SportId = string;

export interface SportConfig {
  id: SportId;
  name: string;
  shortName: string;
  category: 'endurance' | 'specific' | 'supplementary';
  unit: 'min';
  hasZones: boolean;
  accentColor: string;
}

export interface GeneralIndicatorValues {
  dz: boolean;
  jz: number;
  sick: boolean;
  race: boolean;
}

export interface RegenerationValues {
  activeMinutes: number;
  passiveMinutes: number;
}

export interface DailyPhases {
  morning: string;
  forenoon: string;
  afternoon: string;
}

export interface ShootingRecord {
  notes: string;
  proneStats?: string;
  standingStats?: string;
}

export interface HeartRateRecord {
  morning: number | '';
  evening: number | '';
}

export interface SleepRecord {
  hours: number | '';
  quality: number; // 0 = nevyplněno, 1–5
  readiness: number; // 0 = nevyplněno, 1–5
  soreness: string; // '', 'Žádná', 'Mírná', 'Střední', 'Velká'
  note?: string;
}

export interface RpeRecord {
  training?: number | '';
  forenoon: number | '';
  afternoon: number | '';
}

export interface SporttesterActivity {
  id: string;
  device: 'Garmin' | 'Polar' | 'Coros' | 'Suunto';
  sportId: SportId;
  sportLabel: string;
  phase: 'Dopoledne' | 'Odpoledne';
  title: string;
  startTime: string;
  durationMinutes: number;
  distanceKm: number;
  avgHr: number;
  maxHr: number;
  elevationGainM?: number;
  hrSeries: number[];
}

export type ZoneMinutesMap = Record<IntensityZoneId, number>;

export type SsiZoneId = 'I1' | 'I2' | 'I3' | 'I4' | 'I5';
export type VnCategoryId = 'klid' | 'i1i2' | 'i3' | 'i4i5';

export interface DryShootingValues {
  proneMinutes: number; // Ležka (min)
  standingMinutes: number; // Stojka (min)
}

export type SsiZoneMap = Record<SsiZoneId, number>;
export type VnShotsMap = Record<VnCategoryId, number>;

export type ShootingPosition = 'L' | 'S';
export type ShootingIntensity = 'KLID' | IntensityZoneId;

export interface ShootingBout {
  id: number;
  position: ShootingPosition; // 'L' = Ležka, 'S' = Stojka
  intensity?: ShootingIntensity | ''; // V jaké intenzitě se střílelo (Klid / VOL / I1–I6)
  misses: number | ''; // Výsledek = počet chyb / minutých ran (0–5)
  clockPositions: string; // Kde byly rány na hodinách (1–12), např. "10" nebo "2, 7"
  firstShotTime: string; // Čas první rány v sekundách, např. "14.2"
  time?: string; // Zpětná kompatibilita
}

export interface DayRecord {
  date: string;
  dayShort: string;
  dayName: string;
  dateShort: string;
  phases: DailyPhases;
  shooting: ShootingRecord;
  shootingBouts?: ShootingBout[];
  hr: HeartRateRecord;
  sleep?: SleepRecord;
  rpe: RpeRecord;
  indicators: GeneralIndicatorValues;
  regeneration: RegenerationValues;
  sportsZones: Record<SportId, ZoneMinutesMap>;
  dryShooting?: DryShootingValues;
  ssiZones?: SsiZoneMap;
  vnShots?: VnShotsMap;
  ntValue?: number;
  activities: SporttesterActivity[];
}

export interface WeekDataState {
  weekNumber: number;
  seasonLabel: string;
  dateRangeLabel: string;
  athleteName: string;
  athleteCategory: string;
  days: DayRecord[];
}
