import React, { useEffect, useState } from 'react';
import {
  DayRecord,
  IntensityZoneId,
  ShootingBout,
  SleepRecord,
  SportConfig,
  SportId,
} from '../../types/training';
import { CalendarPicker, MONTH_NAMES, parseIsoDate } from '../CalendarPicker';
import { DayCard } from './DayCard';

interface DailyLogColumnProps {
  days: DayRecord[];
  daysMap: Record<string, DayRecord>;
  sports: SportConfig[];
  selectedDate: string;
  weekNumber: number;
  dateRangeLabel: string;
  onSelectDay: (date: string) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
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

export const DailyLogColumn: React.FC<DailyLogColumnProps> = ({
  days,
  daysMap,
  sports,
  selectedDate,
  weekNumber,
  dateRangeLabel,
  onSelectDay,
  onPrevWeek,
  onNextWeek,
  onUpdatePhase,
  onUpdateHrMorning,
  onUpdateSleep,
  onUpdateTrainingRpe,
  onUpdateShootingBouts,
  onUpdateIndicator,
  onUpdateRegeneration,
  onUpdateSportZone,
  onSimulateImportActivity,
  onOpenShootingTab,
}) => {
  const [showCalendar, setShowCalendar] = useState(false);
  const selObj = parseIsoDate(selectedDate);
  const [viewYear, setViewYear] = useState(selObj.getFullYear());
  const [viewMonth, setViewMonth] = useState(selObj.getMonth());

  useEffect(() => {
    const d = parseIsoDate(selectedDate);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }, [selectedDate]);

  const scrollToDay = (date: string) => {
    onSelectDay(date);
    setTimeout(() => {
      const el = document.getElementById(`day-card-${date}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 30);
  };

  const selectedDayIdx = days.findIndex((d) => d.date === selectedDate);

  return (
    <section className="flex flex-col gap-4">
      <div className="bento-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <h2 className="trend-section-label">
            Denní záznamy
          </h2>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-0.5 bg-[var(--bg-input)] border border-[var(--border-subtle)] p-0.5 rounded-full">
              <button
                type="button"
                onClick={onPrevWeek}
                className="w-7 h-7 rounded-full flex items-center justify-center text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                title="Předchozí týden"
              >
                ‹
              </button>
              <div className="px-2 text-xs text-[var(--text-primary)] flex items-center gap-1.5 whitespace-nowrap">
                <span className="font-medium">Týden {weekNumber}</span>
                <span className="text-[var(--text-muted)]">·</span>
                <span className="text-[var(--text-secondary)] font-mono text-xs">
                  {dateRangeLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={onNextWeek}
                className="w-7 h-7 rounded-full flex items-center justify-center text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                title="Další týden"
              >
                ›
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowCalendar((prev) => !prev)}
              className={`h-8 px-3 rounded-full text-xs flex items-center gap-1.5 border ${
                showCalendar
                  ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)] shadow-[var(--glow-active)] font-medium'
                  : 'bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--bg-input-hover)] font-normal'
              }`}
              title="Otevřít / zavřít kalendář"
            >
              <svg
                className="w-3.5 h-3.5 opacity-80"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span>
                {MONTH_NAMES[viewMonth]} {viewYear}
              </span>
              <svg
                className={`w-3 h-3 text-[var(--text-muted)] transition-transform ${
                  showCalendar ? 'rotate-180' : ''
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          </div>
        </div>

        {showCalendar && (
          <div className="animate-collapse-in">
            <CalendarPicker
              selectedDate={selectedDate}
              onSelectDate={scrollToDay}
              daysMap={daysMap}
              sports={sports}
              viewYear={viewYear}
              setViewYear={setViewYear}
              viewMonth={viewMonth}
              setViewMonth={setViewMonth}
            />
          </div>
        )}

        {/* Segmented control Po–Ne s klouzavým indikátorem a datem v mono písmu pod zkratkou */}
        <div
          className={`relative grid grid-cols-7 p-1 rounded-[12px] bg-[var(--bg-input)] border border-[var(--border-subtle)] ${
            showCalendar ? 'mt-3.5' : ''
          }`}
        >
          {selectedDayIdx >= 0 && (
            <span
              aria-hidden="true"
              style={{
                transform: `translateX(${selectedDayIdx * 100}%)`,
                transition: 'transform 180ms var(--ease-out-modern)',
              }}
              className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/7)] rounded-[9px] bg-[var(--accent-soft)] shadow-[var(--glow-active)]"
            />
          )}

          {days.map((d) => {
            const active = d.date === selectedDate;
            return (
              <button
                key={d.date}
                type="button"
                onClick={() => scrollToDay(d.date)}
                className={`relative z-10 py-1.5 px-1 rounded-[9px] flex flex-col items-center justify-center gap-0.5 ${
                  active
                    ? 'text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-normal'
                }`}
              >
                <span className="text-xs leading-tight">{d.dayShort}</span>
                <span
                  className={`text-[10px] font-mono leading-tight ${
                    active ? 'text-[var(--accent)] font-medium' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {d.dateShort}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3.5 pb-8">
        {days.map((day) => (
          <DayCard
            key={day.date}
            day={day}
            sports={sports}
            isSelected={day.date === selectedDate}
            onSelectDay={onSelectDay}
            onUpdatePhase={onUpdatePhase}
            onUpdateHrMorning={onUpdateHrMorning}
            onUpdateSleep={onUpdateSleep}
            onUpdateTrainingRpe={onUpdateTrainingRpe}
            onUpdateShootingBouts={onUpdateShootingBouts}
            onUpdateIndicator={onUpdateIndicator}
            onUpdateRegeneration={onUpdateRegeneration}
            onUpdateSportZone={onUpdateSportZone}
            onSimulateImportActivity={onSimulateImportActivity}
            onOpenShootingTab={onOpenShootingTab}
          />
        ))}
      </div>
    </section>
  );
};
