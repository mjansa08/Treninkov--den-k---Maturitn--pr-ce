import {
  AGE_CATEGORY_LABELS,
  CalendarEvent,
  EVENT_TYPE_LABELS,
  TrainingPhase,
} from '../types/terminovka';

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateCz(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-');
  return `${Number(d)}. ${Number(m)}. ${y}`;
}

export function formatDateRangeCz(startIso: string, endIso: string): string {
  if (!startIso) return '';
  if (!endIso || startIso === endIso) {
    return formatDateCz(startIso);
  }
  return `${formatDateCz(startIso)} – ${formatDateCz(endIso)}`;
}

export function sortPhasesByDate(phases: TrainingPhase[]): TrainingPhase[] {
  return [...phases].sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function sortEventsByDate(events: CalendarEvent[]): CalendarEvent[] {
  return [...events].sort((a, b) => {
    const startCmp = a.startDate.localeCompare(b.startDate);
    if (startCmp !== 0) return startCmp;
    return a.endDate.localeCompare(b.endDate);
  });
}

export function findCurrentPhase(
  phases: TrainingPhase[],
  todayIso: string = getTodayIso()
): TrainingPhase | undefined {
  const sorted = sortPhasesByDate(phases);
  return sorted.find((p) => p.startDate <= todayIso && todayIso <= p.endDate);
}

export function findPhaseForEvent(
  event: CalendarEvent,
  phases: TrainingPhase[]
): TrainingPhase | undefined {
  const sorted = sortPhasesByDate(phases);
  // First match where event startDate is inside the phase
  const exact = sorted.find(
    (p) => p.startDate <= event.startDate && event.startDate <= p.endDate
  );
  if (exact) return exact;
  // Fallback: any overlap
  return sorted.find(
    (p) => p.startDate <= event.endDate && event.startDate <= p.endDate
  );
}

export interface ConflictSummary {
  conflictMap: Record<string, CalendarEvent[]>;
  conflictPairs: Array<[CalendarEvent, CalendarEvent]>;
}

export function detectEventConflicts(events: CalendarEvent[]): ConflictSummary {
  const sorted = sortEventsByDate(events);
  const conflictMap: Record<string, CalendarEvent[]> = {};
  const conflictPairs: Array<[CalendarEvent, CalendarEvent]> = [];

  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i];
      const b = sorted[j];
      if (a.startDate <= b.endDate && b.startDate <= a.endDate) {
        if (!conflictMap[a.id]) conflictMap[a.id] = [];
        if (!conflictMap[b.id]) conflictMap[b.id] = [];
        conflictMap[a.id].push(b);
        conflictMap[b.id].push(a);
        conflictPairs.push([a, b]);
      }
    }
  }

  return { conflictMap, conflictPairs };
}

function escapeCsvField(value: string): string {
  const text = value ?? '';
  if (/[",\n\r;]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCsvContent(
  events: CalendarEvent[],
  phases: TrainingPhase[]
): string {
  const sorted = sortEventsByDate(events);
  const headers = [
    'Název akce',
    'Typ',
    'Datum od',
    'Datum do',
    'Fáze přípravy',
    'Místo',
    'Věkové kategorie',
    'Poznámka',
  ];

  const rows = sorted.map((ev) => {
    const phase = findPhaseForEvent(ev, phases);
    const categoriesLabel = ev.categories
      .map((cat) => AGE_CATEGORY_LABELS[cat])
      .join(', ');
    return [
      ev.title,
      EVENT_TYPE_LABELS[ev.type],
      formatDateCz(ev.startDate),
      formatDateCz(ev.endDate),
      phase ? phase.name : 'Mimo fáze',
      ev.location,
      categoriesLabel,
      ev.note,
    ]
      .map(escapeCsvField)
      .join(';');
  });

  return '\uFEFF' + [headers.map(escapeCsvField).join(';'), ...rows].join('\r\n');
}

export function exportTerminovkaCsv(
  events: CalendarEvent[],
  phases: TrainingPhase[]
): void {
  const csv = buildCsvContent(events, phases);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = getTodayIso();
  link.href = url;
  link.setAttribute('download', `terminovka-biatlon-${today}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
