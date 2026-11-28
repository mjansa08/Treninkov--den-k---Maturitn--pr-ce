import React from 'react';
import { DayRecord, SportConfig } from '../types/training';
import { getDayTotalLoadMinutes } from '../config/trainingConfig';
import { isBoutFilled, normalizeShootingBouts } from '../utils/shootingUtils';

export const MONTH_NAMES = [
  'Leden',
  'Únor',
  'Březen',
  'Duben',
  'Květen',
  'Červen',
  'Červenec',
  'Srpen',
  'Září',
  'Říjen',
  'Listopad',
  'Prosinec',
];

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function getMondayOfWeek(d: Date): Date {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  date.setDate(diff);
  return date;
}

export function getIsoWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

interface CalendarPickerProps {
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  daysMap: Record<string, DayRecord>;
  sports: SportConfig[];
  viewYear: number;
  setViewYear: React.Dispatch<React.SetStateAction<number>>;
  viewMonth: number;
  setViewMonth: React.Dispatch<React.SetStateAction<number>>;
}

export const CalendarPicker: React.FC<CalendarPickerProps> = ({
  selectedDate,
  onSelectDate,
  daysMap,
  sports,
  viewYear,
  setViewYear,
  viewMonth,
  setViewMonth,
}) => {
  const selObj = parseIsoDate(selectedDate);
  const selectedMondayIso = toIsoDate(getMondayOfWeek(selObj));

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    onSelectDate(toIsoDate(now));
  };

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const startMonday = getMondayOfWeek(firstOfMonth);
  const weeks: { weekNum: number; mondayIso: string; days: Date[] }[] = [];

  for (let w = 0; w < 6; w++) {
    const weekDays: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startMonday);
      d.setDate(startMonday.getDate() + w * 7 + i);
      weekDays.push(d);
    }
    const touchesMonth = weekDays.some((d) => d.getMonth() === viewMonth);
    if (touchesMonth || w === 0) {
      weeks.push({
        weekNum: getIsoWeekNumber(weekDays[0]),
        mondayIso: toIsoDate(weekDays[0]),
        days: weekDays,
      });
    }
  }

  return (
    <div className="mt-3 pt-3 border-t border-[var(--border-subtle)]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <span className="trend-section-label">
          Výběr měsíce, týdne a dne
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={prevMonth}
            className="w-7 h-7 rounded-[6px] flex items-center justify-center text-sm text-[var(--text-secondary)] bg-[var(--bg-input)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            title="Předchozí měsíc"
          >
            ‹
          </button>

          <select
            value={viewMonth}
            onChange={(e) => setViewMonth(Number(e.target.value))}
            className="trend-input px-2 py-1 text-xs font-medium cursor-pointer"
          >
            {MONTH_NAMES.map((m, idx) => (
              <option key={m} value={idx} className="bg-[var(--bg-card)] text-[var(--text-primary)]">
                {m}
              </option>
            ))}
          </select>

          <select
            value={viewYear}
            onChange={(e) => setViewYear(Number(e.target.value))}
            className="trend-input px-2 py-1 text-xs font-mono font-medium cursor-pointer"
          >
            {[2024, 2025, 2026, 2027, 2028].map((yr) => (
              <option key={yr} value={yr} className="bg-[var(--bg-card)] text-[var(--text-primary)]">
                {yr}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={nextMonth}
            className="w-7 h-7 rounded-[6px] flex items-center justify-center text-sm text-[var(--text-secondary)] bg-[var(--bg-input)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            title="Další měsíc"
          >
            ›
          </button>

          <button
            type="button"
            onClick={goToday}
            className="ml-1 px-2.5 py-1 rounded-[6px] text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] hover:bg-[var(--accent-soft-strong)]"
          >
            Dnes
          </button>
        </div>
      </div>

      <div className="grid grid-cols-8 gap-1 text-center text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1.5">
        <div>Týd</div>
        <div>Po</div>
        <div>Út</div>
        <div>St</div>
        <div>Čt</div>
        <div>Pá</div>
        <div>So</div>
        <div>Ne</div>
      </div>

      <div className="space-y-1">
        {weeks.map((w) => {
          const isSelectedWeek = w.mondayIso === selectedMondayIso;
          return (
            <div
              key={w.mondayIso}
              className={`grid grid-cols-8 gap-1 items-center p-1 rounded-[8px] ${
                isSelectedWeek
                  ? 'bg-[var(--bg-input)]/80'
                  : 'hover:bg-[var(--bg-hover)]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectDate(w.mondayIso)}
                className={`py-1 rounded-[6px] text-[11px] font-mono font-medium ${
                  isSelectedWeek
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
                title={`Vybrat ${w.weekNum}. týden`}
              >
                T{w.weekNum}
              </button>

              {w.days.map((d) => {
                const iso = toIsoDate(d);
                const isCurrentMonth = d.getMonth() === viewMonth;
                const isSelectedDay = iso === selectedDate;
                const rec = daysMap[iso];
                const hasRecord =
                  rec &&
                  (getDayTotalLoadMinutes(rec, sports) > 0 ||
                    rec.phases.morning.trim() !== '' ||
                    rec.phases.forenoon.trim() !== '' ||
                    rec.phases.afternoon.trim() !== '' ||
                    rec.indicators.dz ||
                    rec.indicators.race ||
                    rec.indicators.sick ||
                    normalizeShootingBouts(rec.shootingBouts).some(isBoutFilled));

                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => onSelectDate(iso)}
                    className={`relative py-1 rounded-[6px] text-xs font-mono border ${
                      isSelectedDay
                        ? 'bg-[var(--accent-soft-strong)] text-[var(--text-primary)] border-[var(--accent-border)] font-semibold'
                        : isCurrentMonth
                        ? 'border-transparent text-[var(--text-primary)] hover:bg-[var(--bg-hover)] font-normal'
                        : 'border-transparent text-[var(--text-muted)]/60 hover:bg-[var(--bg-hover)] font-normal'
                    }`}
                  >
                    {d.getDate()}
                    {hasRecord && !isSelectedDay && (
                      <span className="block w-2.5 h-[1.5px] mx-auto mt-0.5 bg-[var(--accent)] rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
};
