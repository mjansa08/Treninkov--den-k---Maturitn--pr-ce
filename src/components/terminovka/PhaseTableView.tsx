import React from 'react';
import {
  AlertTriangle,
  Calendar,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  AGE_CATEGORY_LABELS,
  CalendarEvent,
  EVENT_TYPE_LABELS,
  EventType,
  PHASE_COLOR_STYLES,
  TrainingPhase,
} from '../../types/terminovka';
import {
  findPhaseForEvent,
  formatDateRangeCz,
} from '../../utils/terminovkaUtils';

interface PhaseTableViewProps {
  phases: TrainingPhase[];
  events: CalendarEvent[];
  currentPhaseId?: string;
  conflictMap: Record<string, CalendarEvent[]>;
  onAddEventForPhase: (phase: TrainingPhase) => void;
  onEditPhase: (phase: TrainingPhase) => void;
  onDeletePhase: (phaseId: string) => void;
  onEditEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (eventId: string) => void;
}

const EVENT_TYPE_BADGE: Record<EventType, string> = {
  zavod: 'zone-pill-I5plus',
  soustredeni: 'zone-pill-I3',
  test: 'zone-pill-I6',
  odpocinek: 'zone-pill-I1',
};

export const PhaseTableView: React.FC<PhaseTableViewProps> = ({
  phases,
  events,
  currentPhaseId,
  conflictMap,
  onAddEventForPhase,
  onEditPhase,
  onDeletePhase,
  onEditEvent,
  onDeleteEvent,
}) => {
  const eventsByPhaseId: Record<string, CalendarEvent[]> = {};
  const unassignedEvents: CalendarEvent[] = [];

  phases.forEach((p) => {
    eventsByPhaseId[p.id] = [];
  });

  events.forEach((ev) => {
    const matched = findPhaseForEvent(ev, phases);
    if (matched && eventsByPhaseId[matched.id]) {
      eventsByPhaseId[matched.id].push(ev);
    } else {
      unassignedEvents.push(ev);
    }
  });

  const renderEventRow = (ev: CalendarEvent) => {
    const conflicts = conflictMap[ev.id] || [];
    const hasConflict = conflicts.length > 0;

    return (
      <div
        key={ev.id}
        className={`px-4 py-3.5 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-t border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] ${
          hasConflict ? 'bg-[var(--zone-i4-bg)]/40' : ''
        }`}
      >
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[var(--text-secondary)] tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              {formatDateRangeCz(ev.startDate, ev.endDate)}
            </span>

            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${EVENT_TYPE_BADGE[ev.type]}`}
            >
              {EVENT_TYPE_LABELS[ev.type]}
            </span>

            {hasConflict && (
              <span
                title={`Překrývá se s: ${conflicts.map((c) => c.title).join(', ')}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium zone-pill-I4"
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                Překryv termínu
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h4 className="text-[14px] font-medium text-[var(--text-primary)]">
              {ev.title}
            </h4>
            {ev.location && (
              <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                {ev.location}
              </span>
            )}
          </div>

          {(ev.note || ev.categories.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <div className="flex flex-wrap gap-1">
                {ev.categories.map((cat) => (
                  <span
                    key={cat}
                    className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--bg-input)] text-[var(--text-secondary)]"
                  >
                    {AGE_CATEGORY_LABELS[cat]}
                  </span>
                ))}
              </div>
              {ev.note && (
                <p className="text-xs text-[var(--text-muted)]">
                  {ev.note}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="no-print flex items-center gap-1.5 self-end lg:self-center shrink-0">
          <button
            type="button"
            onClick={() => onEditEvent(ev)}
            title="Upravit akci"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span className="sm:inline hidden">Upravit</span>
          </button>
          <button
            type="button"
            onClick={() => onDeleteEvent(ev.id)}
            title="Smazat akci"
            className="inline-flex items-center gap-1 p-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--zone-i5p)] hover:bg-[var(--zone-i5p-bg)]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {phases.length === 0 ? (
        <div className="bento-card p-8 text-center text-sm text-[var(--text-muted)]">
          Zatím nejsou definovány žádné fáze ročního plánu. Přidejte první fázi tlačítkem výše.
        </div>
      ) : (
        phases.map((phase, index) => {
          const style = PHASE_COLOR_STYLES[phase.color] || PHASE_COLOR_STYLES.slate;
          const phaseEvents = eventsByPhaseId[phase.id] || [];
          const isCurrent = phase.id === currentPhaseId;

          return (
            <section
              key={phase.id}
              className={`overflow-hidden break-inside-avoid ${
                isCurrent ? 'bento-card-active' : 'bento-card'
              }`}
            >
              <div
                className={`px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${style.softBg}`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} />
                    <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                      {index + 1}.
                    </span>
                    <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                      {phase.name}
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-medium tabular-nums ${style.badge}`}
                    >
                      {formatDateRangeCz(phase.startDate, phase.endDate)}
                    </span>
                    {isCurrent && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-[0.06em] bg-[var(--accent-soft)] text-[var(--accent)]">
                        Aktuální fáze
                      </span>
                    )}
                  </div>
                  {phase.description && (
                    <p className="text-xs text-[var(--text-secondary)] pl-4">
                      {phase.description}
                    </p>
                  )}
                </div>

                <div className="no-print flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onAddEventForPhase(phase)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Akce</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditPhase(phase)}
                    title="Upravit fázi"
                    className="p-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePhase(phase.id)}
                    title="Smazat fázi"
                    className="p-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--zone-i5p)] hover:bg-[var(--zone-i5p-bg)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div>
                {phaseEvents.length === 0 ? (
                  <div className="px-5 py-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                    Žádné naplánované akce v tomto období (pro zadané filtry).
                  </div>
                ) : (
                  phaseEvents.map(renderEventRow)
                )}
              </div>
            </section>
          );
        })
      )}

      {unassignedEvents.length > 0 && (
        <section className="bento-card overflow-hidden">
          <div className="px-5 py-3 bg-[var(--bg-section-row)]">
            <h3 className="trend-section-label !text-[var(--text-secondary)]">
              Akce mimo definované fáze ({unassignedEvents.length})
            </h3>
          </div>
          <div>{unassignedEvents.map(renderEventRow)}</div>
        </section>
      )}
    </div>
  );
};
