export type EventType = 'zavod' | 'soustredeni' | 'test' | 'odpocinek';

export type AgeCategory = 'zaci' | 'dorost' | 'juniori' | 'dospeli';

export type PhaseColorKey =
  | 'slate'
  | 'emerald'
  | 'amber'
  | 'sky'
  | 'indigo'
  | 'rose'
  | 'teal';

export interface TrainingPhase {
  id: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  description: string;
  color: PhaseColorKey;
}

export type EventSource = 'manual' | 'evidence';

export interface CalendarEvent {
  id: string;
  title: string;
  type: EventType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  location: string;
  categories: AgeCategory[];
  note: string;
  source?: EventSource;
  externalId?: string;
  detailUrl?: string;
  cancelled?: boolean;
}

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  zavod: 'Závod',
  soustredeni: 'Soustředění',
  test: 'Test',
  odpocinek: 'Odpočinek',
};

export const AGE_CATEGORY_LABELS: Record<AgeCategory, string> = {
  zaci: 'Žáci',
  dorost: 'Dorost',
  juniori: 'Junioři',
  dospeli: 'Dospělí',
};

export const PHASE_COLOR_STYLES: Record<
  PhaseColorKey,
  {
    label: string;
    dot: string;
    border: string;
    badge: string;
    bar: string;
    softBg: string;
  }
> = {
  slate: {
    label: 'Břidlicová',
    dot: 'bg-slate-400',
    border: 'border-l-slate-400',
    badge: 'bg-slate-500/12 text-slate-700 dark:bg-slate-400/14 dark:text-slate-300',
    bar: 'bg-slate-500/80 text-white',
    softBg: 'bg-[var(--bg-section-row)]',
  },
  emerald: {
    label: 'Zelená',
    dot: 'bg-[var(--zone-i1)]',
    border: 'border-l-[var(--zone-i1)]',
    badge: 'zone-pill-I1',
    bar: 'bg-emerald-600/80 dark:bg-emerald-500/75 text-white',
    softBg: 'bg-[var(--bg-section-row)]',
  },
  amber: {
    label: 'Jantarová',
    dot: 'bg-[var(--zone-i4)]',
    border: 'border-l-[var(--zone-i4)]',
    badge: 'zone-pill-I4',
    bar: 'bg-amber-600/80 dark:bg-amber-500/75 text-white',
    softBg: 'bg-[var(--bg-section-row)]',
  },
  sky: {
    label: 'Modrá',
    dot: 'bg-[var(--zone-i3)]',
    border: 'border-l-[var(--zone-i3)]',
    badge: 'zone-pill-I3',
    bar: 'bg-sky-600/80 dark:bg-sky-500/75 text-white',
    softBg: 'bg-[var(--bg-section-row)]',
  },
  indigo: {
    label: 'Indigová',
    dot: 'bg-[var(--accent)]',
    border: 'border-l-[var(--accent)]',
    badge: 'bg-[var(--accent-soft)] text-[var(--accent)]',
    bar: 'bg-[var(--accent)] text-white',
    softBg: 'bg-[var(--bg-section-row)]',
  },
  rose: {
    label: 'Vínová',
    dot: 'bg-[var(--zone-i5p)]',
    border: 'border-l-[var(--zone-i5p)]',
    badge: 'zone-pill-I5plus',
    bar: 'bg-rose-600/80 dark:bg-rose-500/75 text-white',
    softBg: 'bg-[var(--bg-section-row)]',
  },
  teal: {
    label: 'Petrolejová',
    dot: 'bg-[var(--zone-vol)]',
    border: 'border-l-[var(--zone-vol)]',
    badge: 'zone-pill-VOLNA',
    bar: 'bg-teal-600/80 dark:bg-teal-500/75 text-white',
    softBg: 'bg-[var(--bg-section-row)]',
  },
};
