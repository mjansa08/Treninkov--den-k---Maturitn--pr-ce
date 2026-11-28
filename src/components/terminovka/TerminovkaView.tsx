import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  List,
  MapPin,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  createDefaultEvents,
  createDefaultPhases,
} from '../../data/defaultTerminovka';
import {
  AGE_CATEGORY_LABELS,
  AgeCategory,
  CalendarEvent,
  EVENT_TYPE_LABELS,
  EventType,
  PHASE_COLOR_STYLES,
  TrainingPhase,
} from '../../types/terminovka';
import {
  DEFAULT_SYNC_STATE,
  EvidenceSyncState,
  fetchEvidenceEventsFromServer,
  isSyncDue,
  upsertEvidenceEvents,
} from '../../utils/evidenceSyncClient';
import {
  detectEventConflicts,
  exportTerminovkaCsv,
  findCurrentPhase,
  findPhaseForEvent,
  formatDateRangeCz,
  getTodayIso,
  sortEventsByDate,
  sortPhasesByDate,
} from '../../utils/terminovkaUtils';
import { EventModal } from './EventModal';
import { PhaseModal } from './PhaseModal';
import { PhaseTableView } from './PhaseTableView';
import { TimelineView } from './TimelineView';

const STORAGE_KEY_PHASES = 'terminovka_biatlon_phases_v1';
const STORAGE_KEY_EVENTS = 'terminovka_biatlon_events_v1';
const STORAGE_KEY_SEED_V3 = 'terminovka_biatlon_seed_evidence_v3';
const STORAGE_KEY_SYNC = 'terminovka_evidence_sync_v3';
const STORAGE_KEY_CATEGORY = 'terminovka_category_filter_v1';
const STORAGE_KEY_TIME = 'terminovka_time_filter_v1';

type ViewMode = 'events' | 'table' | 'timeline';
type TimeFilter = 'upcoming' | 'past' | 'all';

const EVENT_TYPES: EventType[] = ['zavod', 'soustredeni', 'test', 'odpocinek'];

const CZECH_MONTHS = [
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

const CZECH_DAYS_SHORT = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];

const EVENT_TYPE_BADGE: Record<EventType, string> = {
  zavod: 'zone-pill-I5plus',
  soustredeni: 'zone-pill-I3',
  odpocinek: 'zone-pill-I1',
  test: 'zone-pill-I6',
};

const EVENT_TYPE_CALENDAR_CHIP: Record<EventType, string> = {
  zavod: 'zone-pill-I5plus border-l-2 border-[var(--zone-i5p)]',
  soustredeni: 'zone-pill-I3 border-l-2 border-[var(--zone-i3)]',
  odpocinek: 'zone-pill-I1 border-l-2 border-[var(--zone-i1)]',
  test: 'zone-pill-I6 border-l-2 border-[var(--zone-i6)]',
};

const SUMMARY_CARD_CONFIG: Array<{
  type: EventType;
  title: string;
  subtitle: string;
  cardClass: string;
  activeRing: string;
  titleClass: string;
  countClass: string;
  dotClass: string;
}> = [
  {
    type: 'zavod',
    title: 'ZÁVOD',
    subtitle: 'Český pohár, CER Cup, MČR',
    cardClass: 'bento-card hover:border-[var(--border-default)]',
    activeRing: 'bento-card-active',
    titleClass: '!text-[var(--zone-i5p)]',
    countClass: 'text-[var(--text-primary)]',
    dotClass: 'bg-[var(--zone-i5p)]',
  },
  {
    type: 'soustredeni',
    title: 'SOUSTŘEDĚNÍ',
    subtitle: 'Sněhová a letní příprava',
    cardClass: 'bento-card hover:border-[var(--border-default)]',
    activeRing: 'bento-card-active',
    titleClass: '!text-[var(--zone-i3)]',
    countClass: 'text-[var(--text-primary)]',
    dotClass: 'bg-[var(--zone-i3)]',
  },
  {
    type: 'odpocinek',
    title: 'VOLNO',
    subtitle: 'Regenerace a prohlídky',
    cardClass: 'bento-card hover:border-[var(--border-default)]',
    activeRing: 'bento-card-active',
    titleClass: '!text-[var(--zone-i1)]',
    countClass: 'text-[var(--text-primary)]',
    dotClass: 'bg-[var(--zone-i1)]',
  },
  {
    type: 'test',
    title: 'OSTATNÍ / TESTY',
    subtitle: 'Kontrolní a motorické testy',
    cardClass: 'bento-card hover:border-[var(--border-default)]',
    activeRing: 'bento-card-active',
    titleClass: '!text-[var(--zone-i6)]',
    countClass: 'text-[var(--text-primary)]',
    dotClass: 'bg-[var(--zone-i6)]',
  },
];

const OBSOLETE_SEED_IDS = new Set([
  'event-3',
  'event-5',
  'event-6',
  'event-cer-letni',
  'event-cer-zimni-1',
  'event-cer-zimni-2',
]);

function sanitizeEventCategories(list: CalendarEvent[]): CalendarEvent[] {
  return list.map((ev) => {
    const t = (ev.title || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const hasDorostExplicit =
      /\b(dorost\w*|cer cup|ce regional cup|scm cup)\b/.test(t) ||
      /(?:^|[\s,(])d\s*\+\s*d(?:$|[\s,)])/.test(t);
    if (!hasDorostExplicit && /\b(zactv\w*|zaci|zak\w*|deti a mladeze)\b/.test(t)) {
      return { ...ev, categories: ['zaci'] };
    }
    if (!hasDorostExplicit && /\b(zen a muzu)\b/.test(t)) {
      return { ...ev, categories: ['dospeli'] };
    }
    return ev;
  });
}

function formatEventCountCz(count: number): string {
  if (count === 1) return '1 událost';
  if (count >= 2 && count <= 4) return `${count} události`;
  return `${count} událostí`;
}

export const TerminovkaView: React.FC = () => {
  const todayIso = getTodayIso();

  const [phases, setPhases] = useState<TrainingPhase[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PHASES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return createDefaultPhases();
  });

  const [events, setEvents] = useState<CalendarEvent[]>(() => {
    const defaults = createDefaultEvents();
    try {
      const saved = localStorage.getItem(STORAGE_KEY_EVENTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const alreadySeeded = localStorage.getItem(STORAGE_KEY_SEED_V3);
          if (!alreadySeeded) {
            const cleaned = parsed.filter(
              (e: CalendarEvent) => !OBSOLETE_SEED_IDS.has(e.id)
            );
            const existingIds = new Set(cleaned.map((e: CalendarEvent) => e.id));
            const existingExtIds = new Set(
              cleaned
                .map((e: CalendarEvent) => e.externalId)
                .filter(Boolean)
            );
            const missingDefaults = defaults.filter(
              (d) =>
                !existingIds.has(d.id) &&
                (!d.externalId || !existingExtIds.has(d.externalId))
            );
            localStorage.setItem(STORAGE_KEY_SEED_V3, '1');
            return sanitizeEventCategories([...cleaned, ...missingDefaults]);
          }
          return sanitizeEventCategories(parsed);
        }
      }
      localStorage.setItem(STORAGE_KEY_SEED_V3, '1');
    } catch {}
    return sanitizeEventCategories(defaults);
  });

  const [viewMode, setViewMode] = useState<ViewMode>('events');
  const [typeFilter, setTypeFilter] = useState<EventType | 'all'>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TIME);
      if (saved === 'upcoming' || saved === 'past' || saved === 'all') {
        return saved;
      }
    } catch {}
    return 'all';
  });
  const [categoryFilter, setCategoryFilter] = useState<AgeCategory | 'all'>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CATEGORY);
      if (
        saved === 'all' ||
        saved === 'zaci' ||
        saved === 'dorost' ||
        saved === 'juniori' ||
        saved === 'dospeli'
      ) {
        return saved;
      }
    } catch {}
    return 'dorost';
  });

  // Stav pro měsíční kalendář (výchozí aktuální měsíc a rok)
  const [calendarYear, setCalendarYear] = useState<number>(() =>
    new Date().getFullYear()
  );
  const [calendarMonth, setCalendarMonth] = useState<number>(() =>
    new Date().getMonth()
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CATEGORY, categoryFilter);
    } catch {}
  }, [categoryFilter]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_TIME, timeFilter);
    } catch {}
  }, [timeFilter]);

  const [phaseModalOpen, setPhaseModalOpen] = useState(false);
  const [editingPhase, setEditingPhase] = useState<TrainingPhase | null>(null);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [defaultEventDate, setDefaultEventDate] = useState<string | undefined>(
    undefined
  );

  const [syncState, setSyncState] = useState<EvidenceSyncState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SYNC);
      if (saved) {
        const parsed = { ...DEFAULT_SYNC_STATE, ...JSON.parse(saved) };
        if (
          parsed.lastError &&
          String(parsed.lastError).includes('spustit-aplikaci.bat')
        ) {
          parsed.lastError = null;
        }
        return parsed;
      }
    } catch {}
    return DEFAULT_SYNC_STATE;
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const syncingRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PHASES, JSON.stringify(phases));
    } catch {}
  }, [phases]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(events));
    } catch {}
  }, [events]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SYNC, JSON.stringify(syncState));
    } catch {}
  }, [syncState]);

  const handleSyncEvidence = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setIsSyncing(true);
    try {
      const result = await fetchEvidenceEventsFromServer();
      setEvents((prev) => {
        const merged = upsertEvidenceEvents(prev, result.events);
        console.info(
          `[Termínovka] Evidence sync: celkem ${result.totalCount}, načteno ${result.filteredCount} (+${merged.added} nových, ~${merged.updated} upravených, ${merged.cancelled} zrušených)`
        );
        return sanitizeEventCategories(merged.events);
      });
      setSyncState((prev) => ({
        ...prev,
        lastSyncedAt: result.fetchedAt,
        lastError: null,
        lastTotalCount: result.totalCount,
        lastFilteredCount: result.filteredCount,
      }));
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Synchronizace s evidence.biatlon.cz se nezdařila.';
      setSyncState((prev) => ({
        ...prev,
        lastError: message,
      }));
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (isSyncDue(syncState)) {
      void handleSyncEvidence();
    }
    const timer = window.setInterval(() => {
      setSyncState((current) => {
        if (isSyncDue(current)) {
          void handleSyncEvidence();
        }
        return current;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [handleSyncEvidence]);

  const sortedPhases = useMemo(() => sortPhasesByDate(phases), [phases]);
  const currentPhase = useMemo(
    () => findCurrentPhase(sortedPhases, todayIso),
    [sortedPhases, todayIso]
  );

  // Události filtrované podle věkové kategorie a času (pro počty na 4 horních kartách)
  const categoryAndTimeFilteredEvents = useMemo(() => {
    return sortEventsByDate(
      events.filter((ev) => {
        if (timeFilter === 'upcoming' && ev.endDate < todayIso) return false;
        if (timeFilter === 'past' && ev.endDate >= todayIso) return false;
        if (
          categoryFilter !== 'all' &&
          !ev.categories.includes(categoryFilter)
        ) {
          return false;
        }
        return true;
      })
    );
  }, [events, timeFilter, categoryFilter, todayIso]);

  // Počty událostí pro 4 barevné přehledové karty + nejbližší akce daného typu
  const typeSummaryStats = useMemo(() => {
    const monthStart = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const monthEnd = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const stats: Record<
      EventType,
      {
        totalCount: number;
        monthCount: number;
        nextEvent?: CalendarEvent;
      }
    > = {
      zavod: { totalCount: 0, monthCount: 0 },
      soustredeni: { totalCount: 0, monthCount: 0 },
      odpocinek: { totalCount: 0, monthCount: 0 },
      test: { totalCount: 0, monthCount: 0 },
    };

    categoryAndTimeFilteredEvents.forEach((ev) => {
      const entry = stats[ev.type];
      if (!entry) return;
      entry.totalCount += 1;
      if (ev.startDate <= monthEnd && ev.endDate >= monthStart) {
        entry.monthCount += 1;
      }
      if (!entry.nextEvent && ev.endDate >= todayIso && !ev.cancelled) {
        entry.nextEvent = ev;
      }
    });

    return stats;
  }, [categoryAndTimeFilteredEvents, calendarYear, calendarMonth, todayIso]);

  const categoryCounts = useMemo(() => {
    const baseFiltered = events.filter((ev) => {
      if (typeFilter !== 'all' && ev.type !== typeFilter) return false;
      if (timeFilter === 'upcoming' && ev.endDate < todayIso) return false;
      if (timeFilter === 'past' && ev.endDate >= todayIso) return false;
      return true;
    });
    const counts: Record<AgeCategory | 'all', number> = {
      all: baseFiltered.length,
      zaci: 0,
      dorost: 0,
      juniori: 0,
      dospeli: 0,
    };
    baseFiltered.forEach((ev) => {
      ev.categories.forEach((c) => {
        if (counts[c] !== undefined) counts[c] += 1;
      });
    });
    return counts;
  }, [events, typeFilter, timeFilter, todayIso]);

  const filteredEvents = useMemo(() => {
    const filtered = categoryAndTimeFilteredEvents.filter((ev) => {
      if (typeFilter !== 'all' && ev.type !== typeFilter) return false;
      return true;
    });
    return sortEventsByDate(filtered);
  }, [categoryAndTimeFilteredEvents, typeFilter]);

  // Události pro mřížku měsíčního kalendáře (respektují filtr kategorie a typu, ale zobrazí celý vybraný měsíc)
  const calendarVisibleEvents = useMemo(() => {
    return sortEventsByDate(
      events.filter((ev) => {
        if (typeFilter !== 'all' && ev.type !== typeFilter) return false;
        if (
          categoryFilter !== 'all' &&
          !ev.categories.includes(categoryFilter)
        ) {
          return false;
        }
        return true;
      })
    );
  }, [events, typeFilter, categoryFilter]);

  // Výpočet buněk pro vybraný měsíc v kalendáři (Po–Ne)
  const calendarCells = useMemo(() => {
    const firstDay = new Date(calendarYear, calendarMonth, 1);
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    // Pondělí = 0 ... Neděle = 6
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: Array<{
      key: string;
      dayNumber?: number;
      iso?: string;
      isToday?: boolean;
      dayEvents: CalendarEvent[];
    }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ key: `empty-start-${i}`, dayEvents: [] });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}-${String(
        day
      ).padStart(2, '0')}`;
      const dayEvents = calendarVisibleEvents.filter(
        (ev) => ev.startDate <= iso && iso <= ev.endDate
      );
      cells.push({
        key: iso,
        dayNumber: day,
        iso,
        isToday: iso === todayIso,
        dayEvents,
      });
    }

    const trailing = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailing; i++) {
      cells.push({ key: `empty-end-${i}`, dayEvents: [] });
    }

    return cells;
  }, [calendarYear, calendarMonth, calendarVisibleEvents, todayIso]);

  // Fáze zasahující do vybraného měsíce v kalendáři
  const phasesInViewedMonth = useMemo(() => {
    const monthStart = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const monthEnd = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}-${String(
      lastDay
    ).padStart(2, '0')}`;
    return sortedPhases.filter(
      (p) => p.startDate <= monthEnd && p.endDate >= monthStart
    );
  }, [sortedPhases, calendarYear, calendarMonth]);

  const isViewingCurrentMonth = useMemo(() => {
    const now = new Date();
    return (
      calendarYear === now.getFullYear() && calendarMonth === now.getMonth()
    );
  }, [calendarYear, calendarMonth]);

  const handlePrevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarMonth(11);
      setCalendarYear((y) => y - 1);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarMonth(0);
      setCalendarYear((y) => y + 1);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  };

  const handleGoToToday = () => {
    const now = new Date();
    setCalendarYear(now.getFullYear());
    setCalendarMonth(now.getMonth());
  };

  const { conflictMap, conflictPairs } = useMemo(
    () => detectEventConflicts(filteredEvents),
    [filteredEvents]
  );

  const handleSavePhase = (
    data: Omit<TrainingPhase, 'id'>,
    existingId?: string
  ) => {
    if (existingId) {
      setPhases((prev) =>
        prev.map((p) => (p.id === existingId ? { ...data, id: existingId } : p))
      );
    } else {
      const id = `phase-${Date.now()}`;
      setPhases((prev) => [...prev, { ...data, id }]);
    }
  };

  const handleDeletePhase = (phaseId: string) => {
    setPhases((prev) => prev.filter((p) => p.id !== phaseId));
  };

  const handleSaveEvent = (
    data: Omit<CalendarEvent, 'id'>,
    existingId?: string
  ) => {
    if (existingId) {
      setEvents((prev) =>
        prev.map((ev) => (ev.id === existingId ? { ...data, id: existingId } : ev))
      );
    } else {
      const id = `event-${Date.now()}`;
      setEvents((prev) => [...prev, { ...data, id }]);
    }
  };

  const handleDeleteEvent = (eventId: string) => {
    setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
  };

  const handleResetDefaults = () => {
    if (
      window.confirm(
        'Opravdu chcete obnovit výchozí roční plán a závody z evidence? Vaše vlastní úpravy budou nahrazeny.'
      )
    ) {
      setPhases(createDefaultPhases());
      setEvents(createDefaultEvents());
      setTypeFilter('all');
      setCategoryFilter('dorost');
      setTimeFilter('all');
    }
  };

  return (
    <div className="pb-12 space-y-5">
      {/* 1. HORNÍ HLAVIČKA S OVLÁDÁNÍM MĚSÍCE A EXPORTEM */}
      <section className="bento-panel p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Termínovka
            </h1>
            {currentPhase && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                  PHASE_COLOR_STYLES[currentPhase.color]?.badge ||
                  PHASE_COLOR_STYLES.slate.badge
                }`}
              >
                {currentPhase.name}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Závody Evidence ČSB, CER Cup, soustředění, testy a volno
          </p>
        </div>

        {/* Navigace měsíce + rychlé akce */}
        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              title="Předchozí měsíc"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <select
              aria-label="Výběr měsíce"
              value={calendarMonth}
              onChange={(e) => setCalendarMonth(Number(e.target.value))}
              className="px-2 py-1 text-xs font-medium rounded-full bg-transparent text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              {CZECH_MONTHS.map((m, idx) => (
                <option
                  key={m}
                  value={idx}
                  className="bg-[var(--bg-card)] text-[var(--text-primary)]"
                >
                  {m}
                </option>
              ))}
            </select>

            <select
              aria-label="Výběr roku"
              value={calendarYear}
              onChange={(e) => setCalendarYear(Number(e.target.value))}
              className="px-2 py-1 text-xs font-mono font-medium rounded-full bg-transparent text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              {[2025, 2026, 2027, 2028].map((y) => (
                <option
                  key={y}
                  value={y}
                  className="bg-[var(--bg-card)] text-[var(--text-primary)]"
                >
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleNextMonth}
              title="Další měsíc"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleGoToToday}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            Dnes
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingEvent(null);
              setDefaultEventDate(undefined);
              setEventModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] shadow-[var(--glow-active)]"
          >
            <Plus className="w-3.5 h-3.5" />
            Přidat akci
          </button>

          <button
            type="button"
            onClick={() => exportTerminovkaCsv(filteredEvents, sortedPhases)}
            title="Exportovat do CSV"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            title="Exportovat do PDF / Tisk"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Printer className="w-3.5 h-3.5" />
            Export do PDF
          </button>
        </div>
      </section>

      {/* 2. ČTYŘI BAREVNÉ PŘEHLEDOVÉ KARTY (kliknutím filtrují typ události) */}
      <section className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {SUMMARY_CARD_CONFIG.map((cfg) => {
          const stat = typeSummaryStats[cfg.type];
          const isSelected = typeFilter === cfg.type;
          return (
            <button
              key={cfg.type}
              type="button"
              onClick={() =>
                setTypeFilter((prev) => (prev === cfg.type ? 'all' : cfg.type))
              }
              className={`text-left p-4 ${
                isSelected ? cfg.activeRing : cfg.cardClass
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 trend-section-label ${cfg.titleClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} />
                  {cfg.title}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)] bg-[var(--bg-input)] px-2 py-0.5 rounded-full">
                  {stat.monthCount} v měsíci
                </span>
              </div>

              <div className={`mt-2 text-lg font-mono font-semibold tracking-tight ${cfg.countClass}`}>
                {formatEventCountCz(stat.totalCount)}
              </div>

              <div className="mt-2.5 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] truncate">
                {stat.nextEvent ? (
                  <>
                    Nejbližší:{' '}
                    <strong className="font-medium text-[var(--text-primary)]">
                      {stat.nextEvent.title}
                    </strong>
                  </>
                ) : (
                  cfg.subtitle
                )}
              </div>
            </button>
          );
        })}
      </section>

      {/* 3. LIŠTA POHLEDŮ + PŘEPÍNAČ KATEGORIÍ (Dorost / Žáci / Junioři / Dospělí / Vše) + ČASOVÝ FILTR */}
      <section className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-full border border-[var(--border-subtle)] p-1 bg-[var(--bg-panel)] shadow-[var(--inset-highlight)] self-start gap-0.5">
          <button
            type="button"
            onClick={() => setViewMode('events')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs ${
              viewMode === 'events'
                ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            Kalendář a termínovka ({filteredEvents.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs ${
              viewMode === 'table'
                ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Fáze přípravy
          </button>
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs ${
              viewMode === 'timeline'
                ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <CalendarRange className="w-3.5 h-3.5" />
            Roční osa
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Přepínač kategorie */}
          <div
            role="group"
            aria-label="Výběr věkové kategorie"
            className="inline-flex flex-wrap items-center rounded-full border border-[var(--border-subtle)] p-1 bg-[var(--bg-panel)] shadow-[var(--inset-highlight)] gap-0.5"
          >
            {(['dorost', 'zaci', 'juniori', 'dospeli', 'all'] as const).map(
              (cat) => {
                const isActive = categoryFilter === cat;
                const label = cat === 'all' ? 'Vše' : AGE_CATEGORY_LABELS[cat];
                const count = categoryCounts[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs ${
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                        isActive
                          ? 'bg-[var(--accent-soft-strong)] text-[var(--accent)]'
                          : 'bg-[var(--bg-input)] text-[var(--text-muted)]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              }
            )}
          </div>

          {/* Časový filtr (Nadcházející / Proběhlé / Vše) */}
          <div
            role="group"
            aria-label="Časový filtr závodů"
            className="inline-flex items-center rounded-full border border-[var(--border-subtle)] p-1 bg-[var(--bg-panel)] shadow-[var(--inset-highlight)] gap-0.5"
          >
            {(
              [
                { id: 'upcoming', label: 'Nadcházející' },
                { id: 'past', label: 'Proběhlé' },
                { id: 'all', label: 'Vše' },
              ] as const
            ).map((item) => {
              const isActive = timeFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTimeFilter(item.id)}
                  className={`px-3 py-1 rounded-full text-xs ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingPhase(null);
              setPhaseModalOpen(true);
            }}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Plus className="w-3.5 h-3.5" />
            Fáze
          </button>

          <button
            type="button"
            onClick={handleResetDefaults}
            title="Obnovit výchozí plán"
            className="inline-flex items-center gap-1 h-8 px-3 rounded-full text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Výchozí</span>
          </button>
        </div>
      </section>

      {/* Upozornění na překryvy termínů */}
      {conflictPairs.length > 0 && (
        <section
          role="alert"
          className="rounded-[12px] border border-[var(--zone-i4)]/30 zone-pill-I4 px-4 py-2.5 flex items-start gap-2.5 text-xs"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">
              Překrývající se termíny ({conflictPairs.length}):{' '}
            </span>
            <span className="text-[var(--text-primary)]">
              {conflictPairs
                .slice(0, 2)
                .map(([a, b]) => `${a.title} ↔ ${b.title}`)
                .join(' · ')}
              {conflictPairs.length > 2 ? ` · +${conflictPairs.length - 2}` : ''}
            </span>
          </div>
        </section>
      )}

      {/* 4. HLAVNÍ OBSAH */}
      {viewMode === 'events' ? (
        <div className="space-y-5">
          {/* A) MĚSÍČNÍ KALENDÁŘOVÁ MŘÍŽKA (kombinovaná s naší termínovkou) */}
          <section className="bento-panel overflow-hidden">
            {/* Hlavička měsíce se šipkami pro přeskakování měsíců */}
            <div className="px-4 py-3.5 sm:px-6 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="no-print inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    title="Předchozí měsíc"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    title="Další měsíc"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] min-w-[140px]">
                  {CZECH_MONTHS[calendarMonth]} {calendarYear}
                </h2>

                {!isViewingCurrentMonth && (
                  <button
                    type="button"
                    onClick={handleGoToToday}
                    className="no-print px-2.5 py-1 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Dnes
                  </button>
                )}

                {phasesInViewedMonth.map((p) => (
                  <span
                    key={p.id}
                    onClick={() => {
                      setEditingPhase(p);
                      setPhaseModalOpen(true);
                    }}
                    className={`cursor-pointer px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                      PHASE_COLOR_STYLES[p.color]?.badge ||
                      PHASE_COLOR_STYLES.slate.badge
                    }`}
                  >
                    {p.name}
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-3">
                {isViewingCurrentMonth && (
                  <span className="trend-section-label !text-[var(--accent)]">
                    AKTUÁLNÍ MĚSÍC
                  </span>
                )}
                <div className="no-print hidden md:inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    {CZECH_MONTHS[(calendarMonth + 11) % 12]}
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {CZECH_MONTHS[(calendarMonth + 1) % 12]}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Řádek dnů v týdnu (po–ne) */}
            <div className="grid grid-cols-7 border-b border-[var(--border-table-grid)] bg-[var(--bg-section-row)] text-center">
              {CZECH_DAYS_SHORT.map((d) => (
                <div
                  key={d}
                  className="py-2 trend-section-label"
                >
                  {d}
                </div>
              ))}
            </div>

            {/* Mřížka dnů */}
            <div className="grid grid-cols-7">
              {calendarCells.map((cell, idx) => {
                const borderClasses = `${idx % 7 !== 0 ? 'border-l' : ''} ${
                  idx >= 7 ? 'border-t' : ''
                } border-[var(--border-table-grid)]`;

                if (!cell.dayNumber || !cell.iso) {
                  return (
                    <div
                      key={cell.key}
                      className={`min-h-[84px] sm:min-h-[104px] bg-[var(--bg-app)]/40 ${borderClasses}`}
                    />
                  );
                }

                return (
                  <div
                    key={cell.key}
                    onClick={() => {
                      setEditingEvent(null);
                      setDefaultEventDate(cell.iso);
                      setEventModalOpen(true);
                    }}
                    className={`min-h-[84px] sm:min-h-[104px] p-1.5 sm:p-2 cursor-pointer hover:bg-[var(--bg-hover)] flex flex-col justify-between ${borderClasses} ${
                      cell.isToday ? 'bg-[var(--accent-column)]' : 'bg-[var(--bg-card)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex items-center justify-center text-xs font-mono ${
                          cell.isToday
                            ? 'w-6 h-6 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] font-semibold shadow-[var(--glow-active)]'
                            : 'text-[var(--text-secondary)] font-medium px-1'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>
                    </div>

                    <div className="mt-1 space-y-1 overflow-hidden">
                      {cell.dayEvents.slice(0, 3).map((ev) => (
                        <div
                          key={ev.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingEvent(ev);
                            setDefaultEventDate(undefined);
                            setEventModalOpen(true);
                          }}
                          title={`${ev.title} (${formatDateRangeCz(
                            ev.startDate,
                            ev.endDate
                          )}${ev.location ? ' · ' + ev.location : ''})`}
                          className={`px-1.5 py-0.5 rounded-[5px] text-[10px] font-medium truncate hover:opacity-90 ${
                            EVENT_TYPE_CALENDAR_CHIP[ev.type]
                          }`}
                        >
                          {ev.title}
                        </div>
                      ))}
                      {cell.dayEvents.length > 3 && (
                        <div className="text-[10px] font-mono text-[var(--text-muted)] pl-1">
                          +{cell.dayEvents.length - 3} další
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* B) CHRONOLOGICKÝ SEZNAM AKCÍ (TERMÍNOVKA) */}
          <section className="bento-panel overflow-hidden">
            <div className="px-4 py-3.5 sm:px-5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="trend-section-label !text-[var(--text-secondary)]">
                  Seznam událostí v termínovce ({filteredEvents.length})
                </h2>
                {typeFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setTypeFilter('all')}
                    className="text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    × Zrušit filtr typu ({EVENT_TYPE_LABELS[typeFilter]})
                  </button>
                )}
              </div>

              {/* Kompaktní Evidence ČSB sync info přímo v hlavičce seznamu */}
              <div className="no-print flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[var(--text-muted)]">
                  Evidence ČSB:{' '}
                  <strong className="font-mono font-medium text-[var(--text-secondary)]">
                    {syncState.lastSyncedAt
                      ? new Date(syncState.lastSyncedAt).toLocaleTimeString(
                          'cs-CZ',
                          { hour: '2-digit', minute: '2-digit' }
                        )
                      : 'výchozí data'}
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => void handleSyncEvidence()}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:bg-[var(--bg-input-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`}
                  />
                  {isSyncing ? 'Aktualizuji…' : 'Aktualizovat z evidence'}
                </button>
              </div>
            </div>

            {syncState.lastError && (
              <div className="no-print px-4 py-2 zone-pill-I5plus border-b border-[var(--zone-i5p)]/25 text-xs flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {syncState.lastError} (Zobrazena uložená data.)
                </span>
              </div>
            )}

            <div className="divide-y divide-[var(--border-subtle)]">
              {filteredEvents.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                  Žádné události neodpovídají vybraným filtrům.
                </div>
              ) : (
                filteredEvents.map((ev) => {
                  const hasConflict = Boolean(conflictMap[ev.id]?.length);
                  const phase = findPhaseForEvent(ev, sortedPhases);
                  const isPast = ev.endDate < todayIso;

                  return (
                    <div
                      key={ev.id}
                      onClick={() => {
                        setEditingEvent(ev);
                        setDefaultEventDate(undefined);
                        setEventModalOpen(true);
                      }}
                      className={`px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer hover:bg-[var(--bg-hover)] ${
                        isPast ? 'opacity-60' : ''
                      } ${ev.cancelled ? 'opacity-45 line-through' : ''}`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5 min-w-0">
                        <div className="sm:w-44 shrink-0 font-mono text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                          {formatDateRangeCz(ev.startDate, ev.endDate)}
                        </div>

                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[14px] font-medium text-[var(--text-primary)] truncate">
                              {ev.title}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                EVENT_TYPE_BADGE[ev.type]
                              }`}
                            >
                              {EVENT_TYPE_LABELS[ev.type]}
                            </span>
                            {ev.source === 'evidence' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--accent-soft)] text-[var(--accent)]">
                                Evidence ČSB
                              </span>
                            )}
                            {ev.cancelled && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium zone-pill-I5plus">
                                Zrušeno
                              </span>
                            )}
                            {hasConflict && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium zone-pill-I4">
                                Kolize
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--text-muted)]">
                            {ev.location && (
                              <span className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)]">
                                <MapPin className="w-3 h-3 shrink-0" />
                                {ev.location}
                              </span>
                            )}
                            {phase && <span>{phase.name}</span>}
                            {ev.note && (
                              <span className="truncate max-w-md">{ev.note}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                        <div className="flex flex-wrap gap-1">
                          {ev.categories.map((cat) => (
                            <span
                              key={cat}
                              className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-input)] text-[var(--text-secondary)]"
                            >
                              {AGE_CATEGORY_LABELS[cat]}
                            </span>
                          ))}
                        </div>

                        {ev.detailUrl && (
                          <a
                            href={ev.detailUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title="Otevřít v evidenci ČSB"
                            className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input)]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteEvent(ev.id);
                          }}
                          title="Smazat akci"
                          className="no-print p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--zone-i5p)] hover:bg-[var(--zone-i5p-bg)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      ) : viewMode === 'table' ? (
        <PhaseTableView
          phases={sortedPhases}
          events={filteredEvents}
          currentPhaseId={currentPhase?.id}
          conflictMap={conflictMap}
          onAddEventForPhase={(phase) => {
            setEditingEvent(null);
            setDefaultEventDate(phase.startDate);
            setEventModalOpen(true);
          }}
          onEditPhase={(phase) => {
            setEditingPhase(phase);
            setPhaseModalOpen(true);
          }}
          onDeletePhase={handleDeletePhase}
          onEditEvent={(ev) => {
            setEditingEvent(ev);
            setDefaultEventDate(undefined);
            setEventModalOpen(true);
          }}
          onDeleteEvent={handleDeleteEvent}
        />
      ) : (
        <TimelineView
          phases={sortedPhases}
          events={filteredEvents}
          currentPhaseId={currentPhase?.id}
          conflictMap={conflictMap}
          onEditPhase={(phase) => {
            setEditingPhase(phase);
            setPhaseModalOpen(true);
          }}
          onEditEvent={(ev) => {
            setEditingEvent(ev);
            setDefaultEventDate(undefined);
            setEventModalOpen(true);
          }}
        />
      )}

      {/* Modals */}
      <PhaseModal
        isOpen={phaseModalOpen}
        initialPhase={editingPhase}
        onClose={() => setPhaseModalOpen(false)}
        onSave={handleSavePhase}
      />

      <EventModal
        isOpen={eventModalOpen}
        initialEvent={editingEvent}
        defaultStartDate={defaultEventDate}
        onClose={() => setEventModalOpen(false)}
        onSave={handleSaveEvent}
      />
    </div>
  );
};
