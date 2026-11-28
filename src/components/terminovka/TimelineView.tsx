import React from 'react';
import { AlertTriangle, Calendar, MapPin } from 'lucide-react';
import {
  CalendarEvent,
  EVENT_TYPE_LABELS,
  EventType,
  PHASE_COLOR_STYLES,
  TrainingPhase,
} from '../../types/terminovka';
import {
  formatDateCz,
  formatDateRangeCz,
  getTodayIso,
} from '../../utils/terminovkaUtils';

interface TimelineViewProps {
  phases: TrainingPhase[];
  events: CalendarEvent[];
  currentPhaseId?: string;
  conflictMap: Record<string, CalendarEvent[]>;
  onEditPhase: (phase: TrainingPhase) => void;
  onEditEvent: (event: CalendarEvent) => void;
}

const MONTH_SHORT = [
  'Led',
  'Úno',
  'Bře',
  'Dub',
  'Kvě',
  'Čvn',
  'Čvc',
  'Srp',
  'Zář',
  'Říj',
  'Lis',
  'Pro',
];

const EVENT_BAR_COLOR: Record<EventType, string> = {
  zavod: 'zone-pill-I5plus border border-[var(--zone-i5p)]/35',
  soustredeni: 'zone-pill-I3 border border-[var(--zone-i3)]/35',
  test: 'zone-pill-I6 border border-[var(--zone-i6)]/35',
  odpocinek: 'zone-pill-I1 border border-[var(--zone-i1)]/35',
};

function toTimestamp(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  phases,
  events,
  currentPhaseId,
  conflictMap,
  onEditPhase,
  onEditEvent,
}) => {
  const todayIso = getTodayIso();

  const allDates = [
    ...phases.flatMap((p) => [p.startDate, p.endDate]),
    ...events.flatMap((e) => [e.startDate, e.endDate]),
  ].filter(Boolean);

  if (allDates.length === 0) {
    return (
      <div className="bento-card p-8 text-center text-sm text-[var(--text-muted)]">
        Pro zobrazení časové osy přidejte alespoň jednu fázi nebo akci.
      </div>
    );
  }

  const minIso = allDates.reduce((a, b) => (a < b ? a : b));
  const maxIso = allDates.reduce((a, b) => (a > b ? a : b));

  const [minY, minM] = minIso.split('-').map(Number);
  const [maxY, maxM] = maxIso.split('-').map(Number);

  const rangeStartTs = Date.UTC(minY, minM - 1, 1);
  const rangeEndTs = Date.UTC(maxY, maxM, 0);
  const totalSpan = Math.max(rangeEndTs - rangeStartTs, 86400000);

  const months: Array<{ label: string; leftPct: number; widthPct: number }> = [];
  let curY = minY;
  let curM = minM;
  while (curY < maxY || (curY === maxY && curM <= maxM)) {
    const mStart = Date.UTC(curY, curM - 1, 1);
    const mEnd = Date.UTC(curY, curM, 1);
    const clampedStart = Math.max(mStart, rangeStartTs);
    const clampedEnd = Math.min(mEnd, rangeEndTs + 86400000);
    const leftPct = ((clampedStart - rangeStartTs) / totalSpan) * 100;
    const widthPct = ((clampedEnd - clampedStart) / totalSpan) * 100;

    months.push({
      label: `${MONTH_SHORT[curM - 1]} ${String(curY).slice(-2)}`,
      leftPct,
      widthPct,
    });

    curM += 1;
    if (curM > 12) {
      curM = 1;
      curY += 1;
    }
  }

  const getPositionPct = (startIso: string, endIso: string) => {
    const s = Math.max(toTimestamp(startIso), rangeStartTs);
    const e = Math.min(toTimestamp(endIso) + 86400000, rangeEndTs + 86400000);
    const left = ((s - rangeStartTs) / totalSpan) * 100;
    const width = Math.max(((e - s) / totalSpan) * 100, 1.2);
    return { left: Math.min(left, 98.8), width: Math.min(width, 100 - Math.min(left, 98.8)) };
  };

  const todayTs = toTimestamp(todayIso);
  const showTodayLine = todayTs >= rangeStartTs && todayTs <= rangeEndTs;
  const todayPct = ((todayTs - rangeStartTs) / totalSpan) * 100;

  return (
    <div className="space-y-4">
      <div className="bento-panel overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Roční časová osa přípravy a akcí
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Kliknutím na fázi nebo akci otevřete její úpravu.
            </p>
          </div>
          {showTodayLine && (
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[var(--text-secondary)] bg-[var(--bg-input)] px-3 py-1 rounded-full">
              <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
              Dnes: {formatDateCz(todayIso)}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[820px] p-5 space-y-5">
            {/* Month header */}
            <div className="relative h-7 border-b border-[var(--border-subtle)]">
              {months.map((m, i) => (
                <div
                  key={`${m.label}-${i}`}
                  style={{ left: `${m.leftPct}%`, width: `${m.widthPct}%` }}
                  className="absolute top-0 bottom-0 border-l border-[var(--border-table-grid)] px-1.5 text-[11px] font-mono text-[var(--text-muted)] flex items-center"
                >
                  {m.label}
                </div>
              ))}
            </div>

            {/* Phases track */}
            <div className="space-y-2">
              <div className="trend-section-label">
                Fáze ročního plánu
              </div>
              <div className="relative space-y-2 py-1">
                {showTodayLine && (
                  <div
                    style={{ left: `${todayPct}%` }}
                    className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--accent)] z-10"
                  />
                )}
                {phases.map((phase) => {
                  const style =
                    PHASE_COLOR_STYLES[phase.color] || PHASE_COLOR_STYLES.slate;
                  const pos = getPositionPct(phase.startDate, phase.endDate);
                  const isCurrent = phase.id === currentPhaseId;
                  return (
                    <div
                      key={phase.id}
                      className="relative h-9 rounded-[8px] bg-[var(--bg-card)] border border-[var(--border-subtle)]"
                    >
                      <button
                        type="button"
                        onClick={() => onEditPhase(phase)}
                        style={{ left: `${pos.left}%`, width: `${pos.width}%` }}
                        title={`${phase.name} (${formatDateRangeCz(
                          phase.startDate,
                          phase.endDate
                        )})`}
                        className={`absolute top-0.5 bottom-0.5 rounded-[6px] px-2.5 flex items-center justify-between gap-2 text-left text-xs font-medium overflow-hidden ${
                          style.bar
                        } ${
                          isCurrent
                            ? 'shadow-[var(--glow-active)] ring-1 ring-white/40'
                            : 'hover:opacity-90'
                        }`}
                      >
                        <span className="truncate">{phase.name}</span>
                        <span className="text-[10px] font-mono opacity-90 shrink-0 hidden sm:inline tabular-nums">
                          {formatDateRangeCz(phase.startDate, phase.endDate)}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Events track */}
            <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
              <div className="trend-section-label">
                Naplánované akce ({events.length})
              </div>

              {events.length === 0 ? (
                <div className="py-4 text-xs text-[var(--text-muted)]">
                  Žádné akce neodpovídají zvoleným filtrům.
                </div>
              ) : (
                <div className="relative space-y-2 py-1">
                  {showTodayLine && (
                    <div
                      style={{ left: `${todayPct}%` }}
                      className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--accent)] z-10"
                    />
                  )}
                  {events.map((ev) => {
                    const pos = getPositionPct(ev.startDate, ev.endDate);
                    const hasConflict = (conflictMap[ev.id] || []).length > 0;
                    return (
                      <div
                        key={ev.id}
                        className="relative h-8 rounded-[8px] bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center"
                      >
                        <button
                          type="button"
                          onClick={() => onEditEvent(ev)}
                          style={{ left: `${pos.left}%`, width: `${pos.width}%` }}
                          title={`${ev.title} (${formatDateRangeCz(
                            ev.startDate,
                            ev.endDate
                          )})`}
                          className={`absolute top-0.5 bottom-0.5 rounded-[6px] px-2 flex items-center gap-1.5 text-[11px] font-medium overflow-hidden ${
                            EVENT_BAR_COLOR[ev.type]
                          } ${
                            hasConflict ? 'ring-1 ring-[var(--zone-i4)]' : 'hover:opacity-90'
                          }`}
                        >
                          {hasConflict && (
                            <AlertTriangle className="w-3 h-3 shrink-0 text-[var(--zone-i4)]" />
                          )}
                          <span className="truncate">{ev.title}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Compact chronological legend below timeline for easy mobile/print reading */}
      {events.length > 0 && (
        <div className="bento-panel p-5">
          <h4 className="trend-section-label mb-3">
            Chronologický přehled akcí
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {events.map((ev) => {
              const hasConflict = (conflictMap[ev.id] || []).length > 0;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onEditEvent(ev)}
                  className="text-left p-3.5 rounded-[12px] bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--border-default)] flex items-start justify-between gap-2"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-xs font-mono font-medium text-[var(--text-secondary)] tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        {formatDateRangeCz(ev.startDate, ev.endDate)}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {EVENT_TYPE_LABELS[ev.type]}
                      </span>
                    </div>
                    <div className="text-[14px] font-medium text-[var(--text-primary)] truncate">
                      {ev.title}
                    </div>
                    {ev.location && (
                      <div className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                        <MapPin className="w-3 h-3 text-[var(--text-muted)]" />
                        {ev.location}
                      </div>
                    )}
                  </div>
                  {hasConflict && (
                    <AlertTriangle className="w-4 h-4 text-[var(--zone-i4)] shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
