import {
  DayRecord,
  DryShootingValues,
  IntensityZoneConfig,
  IntensityZoneId,
  SportConfig,
  SportId,
  SsiZoneId,
  SsiZoneMap,
  VnCategoryId,
  VnShotsMap,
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
  {
    id: 'bike',
    name: 'KOLO',
    shortName: 'Kolo',
    category: 'endurance',
    unit: 'min',
    hasZones: true,
    accentColor: '#10b981',
  },
  {
    id: 'rollerski',
    name: 'KOLEČKOVÉ LYŽE',
    shortName: 'Kol. lyže',
    category: 'specific',
    unit: 'min',
    hasZones: true,
    accentColor: '#6366f1',
  },
  {
    id: 'ski',
    name: 'LYŽE',
    shortName: 'Lyže',
    category: 'specific',
    unit: 'min',
    hasZones: true,
    accentColor: '#14b8a6',
  },
  {
    id: 'swim',
    name: 'PLAVÁNÍ',
    shortName: 'Plavání',
    category: 'supplementary',
    unit: 'min',
    hasZones: true,
    accentColor: '#06b6d4',
  },
  {
    id: 'other',
    name: 'OSTATNÍ',
    shortName: 'Ostatní',
    category: 'supplementary',
    unit: 'min',
    hasZones: true,
    accentColor: '#8b5cf6',
  },
];

export const SSI_ZONE_IDS: SsiZoneId[] = ['I1', 'I2', 'I3', 'I4', 'I5'];

export interface VnCategoryConfig {
  id: VnCategoryId;
  label: string;
  shortDesc: string;
  name: string;
  description: string;
  badgeClass: string;
}

export const VN_CATEGORIES: VnCategoryConfig[] = [
  {
    id: 'klid',
    label: 'Klid',
    shortDesc: 'Bez zátěže',
    name: 'Klidová střelba',
    description: 'Vystřelené náboje v klidu bez předchozí fyzické zátěže.',
    badgeClass: 'bg-[var(--bg-elevated)] text-[var(--text-primary)]',
  },
  {
    id: 'i1i2',
    label: 'I1+I2',
    shortDesc: 'I. – aer.',
    name: 'Aerobní zatížení (I1+I2)',
    description: 'Vystřelené náboje při nízké až základní aerobní intenzitě (I1+I2).',
    badgeClass: 'zone-pill-I1 border-transparent',
  },
  {
    id: 'i3',
    label: 'I3',
    shortDesc: 'II. – sm.',
    name: 'Smíšené zatížení (I3)',
    description: 'Vystřelené náboje ve středním smíšeném pásmu (I3).',
    badgeClass: 'zone-pill-I3 border-transparent',
  },
  {
    id: 'i4i5',
    label: 'I4+I5',
    shortDesc: 'III. + IV.',
    name: 'Prahové a závodní zatížení (I4+I5)',
    description: 'Vystřelené náboje na anaerobním prahu a v závodní intenzitě (I4+I5).',
    badgeClass: 'zone-pill-I5 border-transparent',
  },
];

export function createEmptyDryShooting(): DryShootingValues {
  return { proneMinutes: 0, standingMinutes: 0 };
}

export function createEmptySsiMap(): SsiZoneMap {
  return { I1: 0, I2: 0, I3: 0, I4: 0, I5: 0 };
}

export function createEmptyVnMap(): VnShotsMap {
  return { klid: 0, i1i2: 0, i3: 0, i4i5: 0 };
}

export function getDayDryShootingTotal(day: DayRecord): number {
  return (
    (Number(day.dryShooting?.proneMinutes) || 0) +
    (Number(day.dryShooting?.standingMinutes) || 0)
  );
}

export function getDaySsiTotal(day: DayRecord): number {
  if (!day.ssiZones) return 0;
  return SSI_ZONE_IDS.reduce((sum, z) => sum + (Number(day.ssiZones?.[z]) || 0), 0);
}

export function getDayVnTotal(day: DayRecord): number {
  if (!day.vnShots) return 0;
  return VN_CATEGORIES.reduce((sum, c) => sum + (Number(day.vnShots?.[c.id]) || 0), 0);
}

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
