import { AgeCategory, CalendarEvent, EventType } from '../types/terminovka';

export interface IncomingEvidenceEvent {
  externalId: string;
  title: string;
  type: EventType;
  startDate: string;
  endDate: string;
  location: string;
  categories: AgeCategory[];
  detailUrl: string;
  note: string;
  cancelled?: boolean;
}

export interface EvidenceSyncApiResponse {
  events: IncomingEvidenceEvent[];
  totalCount: number;
  filteredCount: number;
  fetchedAt: string;
  error?: string;
}

export interface EvidenceSyncState {
  lastSyncedAt: string | null;
  syncIntervalHours: number;
  lastError: string | null;
  lastTotalCount?: number;
  lastFilteredCount?: number;
}

export const DEFAULT_SYNC_STATE: EvidenceSyncState = {
  lastSyncedAt: null,
  syncIntervalHours: 6,
  lastError: null,
};

const DIRECT_SEASONS_URL = 'https://evidence.biatlon.cz/rest/enum/seasons';
const DIRECT_RACES_URL = 'https://evidence.biatlon.cz/rest/race/list';
const DIRECT_DETAIL_BASE = 'https://evidence.biatlon.cz/#/udalosti';

export function isSyncDue(state: EvidenceSyncState, nowMs = Date.now()): boolean {
  if (!state.lastSyncedAt) return true;
  const lastMs = Date.parse(state.lastSyncedAt);
  if (Number.isNaN(lastMs)) return true;
  const limitMs = Math.max(1, state.syncIntervalHours) * 60 * 60 * 1000;
  return nowMs - lastMs >= limitMs;
}

export function upsertEvidenceEvents(
  currentEvents: CalendarEvent[],
  incoming: IncomingEvidenceEvent[]
): {
  events: CalendarEvent[];
  added: number;
  updated: number;
  cancelled: number;
} {
  const incomingByExtId = new Map<string, IncomingEvidenceEvent>();
  incoming.forEach((ev) => {
    incomingByExtId.set(ev.externalId, ev);
  });

  const seenExtIds = new Set<string>();
  let updated = 0;
  let cancelled = 0;

  const nextEvents: CalendarEvent[] = currentEvents.map((ev) => {
    if (ev.source !== 'evidence' || !ev.externalId) {
      // Ruční záznamy nikdy neměníme ani nepřepisujeme
      return ev;
    }

    const fresh = incomingByExtId.get(ev.externalId);
    if (!fresh) {
      if (!ev.cancelled) cancelled += 1;
      return { ...ev, cancelled: true };
    }

    seenExtIds.add(ev.externalId);
    const isNowCancelled = Boolean(fresh.cancelled);
    const hasChanged =
      ev.title !== fresh.title ||
      ev.type !== fresh.type ||
      ev.startDate !== fresh.startDate ||
      ev.endDate !== fresh.endDate ||
      ev.location !== fresh.location ||
      ev.detailUrl !== fresh.detailUrl ||
      Boolean(ev.cancelled) !== isNowCancelled;

    if (hasChanged) updated += 1;

    return {
      ...ev,
      title: fresh.title,
      type: fresh.type,
      startDate: fresh.startDate,
      endDate: fresh.endDate,
      location: fresh.location,
      categories: fresh.categories.length > 0 ? fresh.categories : ev.categories,
      detailUrl: fresh.detailUrl,
      // Vlastní poznámku uživatele nikdy nepřepisujeme, doplníme jen pokud je prázdná
      note: ev.note?.trim() ? ev.note : fresh.note,
      source: 'evidence',
      cancelled: isNowCancelled,
    };
  });

  let added = 0;
  incoming.forEach((fresh) => {
    if (seenExtIds.has(fresh.externalId)) return;
    added += 1;
    nextEvents.push({
      id: `evidence-${fresh.externalId}`,
      title: fresh.title,
      type: fresh.type,
      startDate: fresh.startDate,
      endDate: fresh.endDate,
      location: fresh.location,
      categories: fresh.categories.length > 0 ? fresh.categories : ['dorost'],
      note: fresh.note,
      source: 'evidence',
      externalId: fresh.externalId,
      detailUrl: fresh.detailUrl,
      cancelled: Boolean(fresh.cancelled),
    });
  });

  return { events: nextEvents, added, updated, cancelled };
}

function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function collectCategoryText(rawItem: Record<string, unknown>): string {
  const fields = [
    rawItem.categoryTitles,
    rawItem.kategorie,
    rawItem.categories,
    rawItem.eventTitle,
    rawItem.nazev,
    rawItem.title,
    rawItem.description,
  ];
  return stripDiacritics(
    fields
      .filter((v) => v !== undefined && v !== null)
      .map((v) => String(v))
      .join(' ')
  );
}

function isDorostItem(rawItem: Record<string, unknown>): boolean {
  const text = collectCategoryText(rawItem);
  if (/\b(dorost\w*|dor\.?|m1[6789]|w1[6789]|d1[6789])\b/i.test(text)) {
    return true;
  }
  if (/(?:^|[\s,(])d\s*\+\s*d(?:$|[\s,)])/i.test(text)) {
    return true;
  }
  if (/\b(ce regional cup|cer cup|scm cup)\b/i.test(text)) {
    return true;
  }
  return false;
}

function detectItemCategories(rawItem: Record<string, unknown>): AgeCategory[] {
  const text = collectCategoryText(rawItem);
  const result = new Set<AgeCategory>();
  if (/\b(zaci|zak\w*|zactv\w*|deti a mladeze)\b/.test(text)) {
    result.add('zaci');
  }
  if (isDorostItem(rawItem)) {
    result.add('dorost');
  }
  if (/(?:^|[\s,(])d\s*\+\s*d(?:$|[\s,)])/i.test(text)) {
    result.add('dorost');
    result.add('juniori');
    result.add('dospeli');
  }
  if (/\b(ce regional cup|cer cup|scm cup)\b/i.test(text)) {
    result.add('dorost');
    result.add('juniori');
  }
  if (/\b(junior\w*)\b/.test(text)) {
    result.add('juniori');
  }
  if (/\b(dospel\w*|muz[iu]|zen[y]?|zen a muzu|elite|senior\w*|amcr)\b/.test(text)) {
    result.add('dospeli');
  }
  return result.size > 0 ? Array.from(result) : ['dorost', 'juniori', 'dospeli'];
}

async function fetchEvidenceDorostDirect(): Promise<EvidenceSyncApiResponse> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  let racesUrl = `${DIRECT_RACES_URL}?start=0&rows=500`;

  try {
    const seasonsRes = await fetch(DIRECT_SEASONS_URL, { headers });
    if (seasonsRes.ok) {
      const seasonsJson = (await seasonsRes.json()) as {
        data?: Array<{ id?: string | number }>;
      };
      const seasonIds = (seasonsJson.data || [])
        .slice(0, 2)
        .map((s) => s.id)
        .filter(Boolean);
      if (seasonIds.length > 0) {
        racesUrl = `${DIRECT_RACES_URL}?seasonIds=${seasonIds.join(',')}&start=0&rows=1000`;
      }
    }
  } catch {
    // Fallback na základní výpis
  }

  const res = await fetch(racesUrl, { headers });
  if (!res.ok) {
    throw new Error(`Evidence.biatlon.cz vrátila chybu HTTP ${res.status}.`);
  }

  const payload = (await res.json()) as { data?: Record<string, unknown>[] };
  const rawList = Array.isArray(payload.data) ? payload.data : [];

  // Seskupíme jednotlivé závody do událostí podle seasonId-eventId
  const grouped = new Map<
    string,
    {
      base: Record<string, unknown>;
      disciplines: Set<string>;
      kinds: Set<string>;
    }
  >();

  for (const item of rawList) {
    const key = `${item.seasonId ?? '0'}-${item.eventId ?? item.id}`;
    const existing = grouped.get(key);
    const raceType = item.raceTypeTitle ? String(item.raceTypeTitle).trim() : '';
    const raceKind = item.raceKindTitle ? String(item.raceKindTitle).trim() : '';

    if (!existing) {
      grouped.set(key, {
        base: item,
        disciplines: new Set(raceType ? [raceType] : []),
        kinds: new Set(raceKind ? [raceKind] : []),
      });
    } else {
      if (raceType) existing.disciplines.add(raceType);
      if (raceKind) existing.kinds.add(raceKind);
    }
  }

  const events: IncomingEvidenceEvent[] = [];
  let dorostCount = 0;
  for (const [extId, { base, disciplines, kinds }] of grouped.entries()) {
    const startDate = String(base.eventDateFrom ?? base.dateFrom ?? '').slice(0, 10);
    const endDate = String(base.eventDateTo ?? base.dateTo ?? startDate).slice(0, 10) || startDate;
    const title = String(base.eventTitle ?? base.title ?? '').trim();
    if (!startDate || !title) continue;

    const categories = detectItemCategories(base);
    if (categories.includes('dorost')) dorostCount += 1;

    const noteParts: string[] = [];
    if (kinds.size > 0) noteParts.push(Array.from(kinds).join(', '));
    if (disciplines.size > 0) noteParts.push(Array.from(disciplines).join(', '));

    const type: EventType = base.isTraining === true ? 'soustredeni' : 'zavod';
    const detailUrl =
      base.seasonId && base.eventId
        ? `${DIRECT_DETAIL_BASE}/${base.seasonId}/${base.eventId}`
        : `${DIRECT_DETAIL_BASE}`;

    events.push({
      externalId: extId,
      title,
      type,
      startDate,
      endDate: endDate >= startDate ? endDate : startDate,
      location: String(base.eventLocation ?? '').trim(),
      categories,
      detailUrl,
      note: noteParts.join(' · '),
      cancelled: Boolean(base.eventIsCancel ?? base.isCancel),
    });
  }

  console.info(
    `[Evidence Sync] Celkem událostí: ${grouped.size}, z toho dorost: ${dorostCount}`
  );

  return {
    events,
    totalCount: grouped.size,
    filteredCount: events.length,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchEvidenceEventsFromServer(): Promise<EvidenceSyncApiResponse> {
  // Při otevření napřímo ze složky (file://) voláme přímo veřejné REST API evidence.biatlon.cz
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return fetchEvidenceDorostDirect();
  }

  try {
    const response = await fetch('/api/evidence/events', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (response.ok) {
      const data = (await response.json()) as EvidenceSyncApiResponse;
      if (data && Array.isArray(data.events)) {
        return data;
      }
    }
  } catch {
    // Pokud lokální / serverless endpoint neběží, použijeme přímé volání
  }

  return fetchEvidenceDorostDirect();
}
