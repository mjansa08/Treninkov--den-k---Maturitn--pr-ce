import { createEmptyZoneMap } from '../config/trainingConfig';
import { DayRecord, WeekDataState } from '../types/training';

function createCleanDay(
  date: string,
  dayShort: string,
  dayName: string,
  dateShort: string
): DayRecord {
  return {
    date,
    dayShort,
    dayName,
    dateShort,
    phases: {
      morning: '',
      forenoon: '',
      afternoon: '',
    },
    shooting: {
      notes: '',
      proneStats: '',
      standingStats: '',
    },
    hr: { morning: '', evening: '' },
    rpe: { forenoon: '', afternoon: '' },
    indicators: { dz: false, jz: 0, sick: false, race: false },
    regeneration: { activeMinutes: 0, passiveMinutes: 0 },
    sportsZones: {
      run: createEmptyZoneMap(),
      rollerski: createEmptyZoneMap(),
      ski: createEmptyZoneMap(),
    },
    activities: [],
  };
}

export const INITIAL_WEEK_DATA: WeekDataState = {
  weekNumber: 45,
  seasonLabel: 'Sezóna 2026/2027',
  dateRangeLabel: '3. 11. – 9. 11. 2026',
  athleteName: 'Matěj',
  athleteCategory: 'Biatlon',
  days: [
    createCleanDay('2026-11-03', 'Po', 'Pondělí', '3. 11.'),
    createCleanDay('2026-11-04', 'Út', 'Úterý', '4. 11.'),
    createCleanDay('2026-11-05', 'St', 'Středa', '5. 11.'),
    createCleanDay('2026-11-06', 'Čt', 'Čtvrtek', '6. 11.'),
    createCleanDay('2026-11-07', 'Pá', 'Pátek', '7. 11.'),
    createCleanDay('2026-11-08', 'So', 'Sobota', '8. 11.'),
    createCleanDay('2026-11-09', 'Ne', 'Neděle', '9. 11.'),
  ],
};
