import {
  DayRecord,
  IntensityZoneConfig,
  IntensityZoneId,
  SportConfig,
  SportId,
  ZoneMinutesMap,
} from '../types/training';

export const INTENSITY_ZONES: IntensityZoneConfig[] = [
  {
    id: 'VOLNA',
    label: 'VOL',
    shortDesc: 'Volně',
    name: 'Volná intenzita',
    description: 'Volný kompenzační pohyb mimo měřená tréninková pásma (< 120 TF)',
    hrRangeLabel: '< 120 TF',
    textColorClass: 'text-[var(--zone-vol)]',
    badgeClass: 'zone-pill-VOLNA border-transparent',
    barColor: 'var(--zone-vol)',
    rowBgClass: 'hover:bg-[var(--bg-hover)]',
  },
  {
    id: 'I1',
    label: 'I1',
    shortDesc: 'Komp.',
    name: 'Kompenzační (I. - aer.)',
    description: 'Nízká aerobní intenzita, rozklus, výklus a kompenzační pohyb (< 135 TF)',
    hrRangeLabel: '< 135 TF',
    textColorClass: 'text-[var(--zone-i1)]',
    badgeClass: 'zone-pill-I1 border-transparent',
    barColor: 'var(--zone-i1)',
    rowBgClass: 'hover:bg-[var(--bg-hover)]',
  },
  {
    id: 'I2',
    label: 'I2',
    shortDesc: 'Zákl. vytrv.',
    name: 'Základní vytrvalost (AEP)',
    description: 'Obecná aerobní vytrvalost, dlouhé souvislé tréninky (135–152 TF)',
    hrRangeLabel: '135–152 TF',
    textColorClass: 'text-[var(--zone-i2)]',
    badgeClass: 'zone-pill-I2 border-transparent',
    barColor: 'var(--zone-i2)',
    rowBgClass: 'hover:bg-[var(--bg-hover)]',
  },
  {
    id: 'I3',
    label: 'I3',
    shortDesc: 'Tempová',
    name: 'Tempová vytrvalost (II. - sm.)',
    description: 'Střední smíšené pásmo, intenzivní vytrvalost pod ANP (153–166 TF)',
    hrRangeLabel: '153–166 TF',
    textColorClass: 'text-[var(--zone-i3)]',
    badgeClass: 'zone-pill-I3 border-transparent',
    barColor: 'var(--zone-i3)',
    rowBgClass: 'hover:bg-[var(--bg-hover)]',
  },
  {
    id: 'I4',
    label: 'I4',
    shortDesc: 'ANP',
    name: 'Prahová intenzita (III. - anp.)',
    description: 'Anaerobní práh, souvislé tempové a prahové zatížení (167–177 TF)',
    hrRangeLabel: '167–177 TF',
    textColorClass: 'text-[var(--zone-i4)]',
    badgeClass: 'zone-pill-I4 border-transparent',
    barColor: 'var(--zone-i4)',
    rowBgClass: 'hover:bg-[var(--bg-hover)]',
  },
  {
    id: 'I5',
    label: 'I5',
    shortDesc: 'Závodní',
    name: 'Závodní intenzita (IV. - n.an.)',
    description: 'Vysoká nadprahová intenzita nad ANP, závodní biatlonové zatížení (178–185 TF)',
    hrRangeLabel: '178–185 TF',
    textColorClass: 'text-[var(--zone-i5)]',
    badgeClass: 'zone-pill-I5 border-transparent',
    barColor: 'var(--zone-i5)',
    rowBgClass: 'hover:bg-[var(--bg-hover)]',
  },
  {
    id: 'I5+',
    label: 'I5+',
    shortDesc: 'Maximální',
    name: 'Maximální aerobní intenzita (VO2max)',
    description: 'Maximální kritická intenzita na hranici VO2max a ANP+ (185–192 TF)',
    hrRangeLabel: '185–192 TF',
    textColorClass: 'text-[var(--zone-i5p)]',
    badgeClass: 'zone-pill-I5plus border-transparent',
    barColor: 'var(--zone-i5p)',
    rowBgClass: 'hover:bg-[var(--bg-hover)]',
  },
  {
    id: 'I6',
    label: 'I6',
    shortDesc: 'Rychlost',
    name: 'Anaerobní / Rychlost',
    description: 'Maximální sprinty, výbušnost a rychlostní úseky (> 192 TF)',
    hrRangeLabel: '> 192 TF',
    textColorClass: 'text-[var(--zone-i6)]',
    badgeClass: 'zone-pill-I6 border-transparent',
    barColor: 'var(--zone-i6)',
    rowBgClass: 'hover:bg-[var(--bg-hover)]',
  },
];

export const INITIAL_SPORTS: SportConfig[] = [
  {
    id: 'run',
    name: 'BĚH',
    shortName: 'Běh',
    category: 'endurance',
    unit: 'min',
    hasZones: true,
    accentColor: '#0ea5e9',
  },
];

export function createEmptyZoneMap(): ZoneMinutesMap {
  return {
    VOLNA: 0,
    I1: 0,
    I2: 0,
    I3: 0,
    I4: 0,
    I5: 0,
    'I5+': 0,
    I6: 0,
  };
}

export function getDaySportTotalMinutes(day: DayRecord, sportId: SportId): number {
  const zones = day.sportsZones[sportId];
  if (!zones) return 0;
  return INTENSITY_ZONES.reduce((sum, z) => sum + (Number(zones[z.id]) || 0), 0);
}

export function getDayZoneTotalMinutes(
  day: DayRecord,
  zoneId: IntensityZoneId,
  sports: SportConfig[]
): number {
  return sports.reduce((sum, sport) => {
    const val = day.sportsZones[sport.id]?.[zoneId] || 0;
    return sum + Number(val);
  }, 0);
}

export function getDayTotalLoadMinutes(day: DayRecord, sports: SportConfig[]): number {
  return INTENSITY_ZONES.reduce(
    (sum, zone) => sum + getDayZoneTotalMinutes(day, zone.id, sports),
    0
  );
}

export function getWeekZoneTotalMinutes(
  days: DayRecord[],
  zoneId: IntensityZoneId,
  sports: SportConfig[]
): number {
  return days.reduce((sum, day) => sum + getDayZoneTotalMinutes(day, zoneId, sports), 0);
}

export function getWeekSportZoneTotalMinutes(
  days: DayRecord[],
  sportId: SportId,
  zoneId: IntensityZoneId
): number {
  return days.reduce((sum, day) => sum + (Number(day.sportsZones[sportId]?.[zoneId]) || 0), 0);
}

export function getWeekSportTotalMinutes(days: DayRecord[], sportId: SportId): number {
  return days.reduce((sum, day) => sum + getDaySportTotalMinutes(day, sportId), 0);
}

export function getWeekTotalLoadMinutes(days: DayRecord[], sports: SportConfig[]): number {
  return days.reduce((sum, day) => sum + getDayTotalLoadMinutes(day, sports), 0);
}

export function formatMinutesToHours(minutes: number, showUnit = true): string {
  if (!minutes || minutes <= 0) return '0:00';
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  const formatted = `${hrs}:${mins.toString().padStart(2, '0')}`;
  return showUnit ? `${formatted} h` : formatted;
}
