export interface EvidenceConfig {
  loginUrl?: string;
  eventsUrl?: string;
  username?: string;
  password?: string;
  authMode?: string; // 'auto' | 'bearer' | 'cookie' | 'none'
  detailBaseUrl?: string;
}

export interface NormalizedEvidenceEvent {
  externalId: string;
  title: string;
  type: 'zavod' | 'soustredeni' | 'test' | 'odpocinek';
  startDate: string;
  endDate: string;
  location: string;
  categories: Array<'zaci' | 'dorost' | 'juniori' | 'dospeli'>;
  detailUrl: string;
  note: string;
  cancelled?: boolean;
}

const DEFAULT_SEASONS_URL = 'https://evidence.biatlon.cz/rest/enum/seasons';
const DEFAULT_RACES_URL = 'https://evidence.biatlon.cz/rest/race/list';
const DEFAULT_LOGIN_URL = 'https://evidence.biatlon.cz/rest/auth/login';
const DEFAULT_DETAIL_BASE = 'https://evidence.biatlon.cz/#/udalosti/';

function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function extractEventsArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload as Record<string, unknown>[];
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    const candidateKeys = ['data', 'items', 'events', 'udalosti', 'results', 'rows'];
    for (const key of candidateKeys) {
      if (Array.isArray(obj[key])) {
        return obj[key] as Record<string, unknown>[];
      }
    }
  }
  return [];
}

function toIsoDateOnly(raw: unknown): string {
  if (!raw) return '';
  const str = String(raw).trim();
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];

  const czMatch = str.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
  if (czMatch) {
    const day = czMatch[1].padStart(2, '0');
    const month = czMatch[2].padStart(2, '0');
    return `${czMatch[3]}-${month}-${day}`;
  }
  return '';
}

function mapEventType(
  rawItem: Record<string, unknown>,
  title: string
): 'zavod' | 'soustredeni' | 'test' | 'odpocinek' {
  if (rawItem.isTraining === true) return 'soustredeni';
  const combined = stripDiacritics(
    `${rawItem.typ ?? rawItem.type ?? rawItem.druh ?? ''} ${title}`
  );
  if (combined.includes('soustreden') || combined.includes('kemp') || combined.includes('camp')) {
    return 'soustredeni';
  }
  if (combined.includes('test') || combined.includes('vykonnost') || combined.includes('zkousk')) {
    return 'test';
  }
  if (combined.includes('odpocin') || combined.includes('regener')) {
    return 'odpocinek';
  }
  return 'zavod';
}

function collectCategoryTokens(rawItem: Record<string, unknown>): string {
  const fields = [
    rawItem.categoryTitles,
    rawItem.kategorie,
    rawItem.categories,
    rawItem.category,
    rawItem.ageCategories,
    rawItem.vekoveKategorie,
    rawItem.proKoho,
    rawItem.tags,
    rawItem.eventTitle,
    rawItem.nazev,
    rawItem.name,
    rawItem.title,
    rawItem.popis,
    rawItem.description,
  ];
  return stripDiacritics(
    fields
      .flatMap((f) => (Array.isArray(f) ? f : [f]))
      .filter((v) => v !== undefined && v !== null)
      .map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v)))
      .join(' ')
  );
}

export function isDorostEvent(rawItem: Record<string, unknown>): boolean {
  const text = collectCategoryTokens(rawItem);
  if (/\b(dorost\w*|dor\.?|m1[6789]|w1[6789]|d1[6789])\b/i.test(text)) {
    return true;
  }
  // V českém biatlonu "D+D" znamená Dorost + Dospělí, "CE Regional Cup" / "CER Cup" je pro dorost a juniory
  if (/(?:^|[\s,(])d\s*\+\s*d(?:$|[\s,)])/i.test(text)) {
    return true;
  }
  if (/\b(ce regional cup|cer cup|scm cup)\b/i.test(text)) {
    return true;
  }
  return false;
}

function detectCategories(
  rawItem: Record<string, unknown>
): Array<'zaci' | 'dorost' | 'juniori' | 'dospeli'> {
  const text = collectCategoryTokens(rawItem);
  const result = new Set<'zaci' | 'dorost' | 'juniori' | 'dospeli'>();
  if (/\b(zaci|zak\w*|zactv\w*|deti a mladeze)\b/.test(text)) result.add('zaci');
  if (isDorostEvent(rawItem)) result.add('dorost');
  if (/(?:^|[\s,(])d\s*\+\s*d(?:$|[\s,)])/i.test(text)) {
    result.add('dorost');
    result.add('juniori');
    result.add('dospeli');
  }
  if (/\b(ce regional cup|cer cup|scm cup)\b/i.test(text)) {
    result.add('dorost');
    result.add('juniori');
  }
  if (/\b(junior\w*)\b/.test(text)) result.add('juniori');
  if (/\b(dospel\w*|muz[iu]|zen[y]?|zen a muzu|elite|senior\w*|amcr)\b/.test(text)) {
    result.add('dospeli');
  }
  return result.size > 0 ? Array.from(result) : ['dorost', 'juniori', 'dospeli'];
}

/**
 * Seskupí jednotlivé závody z evidence (/rest/race/list) do unikátních událostí podle seasonId-eventId.
 */
function groupEvidenceRacesToEvents(rawItems: Record<string, unknown>[]): Record<string, unknown>[] {
  const isEvidenceRaceShape = rawItems.some(
    (item) => item.eventId !== undefined && item.eventTitle !== undefined
  );
  if (!isEvidenceRaceShape) {
    return rawItems;
  }

  const grouped = new Map<
    string,
    {
      base: Record<string, unknown>;
      disciplines: Set<string>;
      kinds: Set<string>;
    }
  >();

  for (const item of rawItems) {
    const key = `${item.seasonId ?? '0'}-${item.eventId ?? item.id}`;
    const existing = grouped.get(key);
    const raceType = item.raceTypeTitle ? String(item.raceTypeTitle).trim() : '';
    const raceKind = item.raceKindTitle ? String(item.raceKindTitle).trim() : '';

    if (!existing) {
      grouped.set(key, {
        base: { ...item, groupedExternalId: key },
        disciplines: new Set(raceType ? [raceType] : []),
        kinds: new Set(raceKind ? [raceKind] : []),
      });
    } else {
      if (raceType) existing.disciplines.add(raceType);
      if (raceKind) existing.kinds.add(raceKind);
    }
  }

  return Array.from(grouped.values()).map(({ base, disciplines, kinds }) => {
    const parts: string[] = [];
    if (kinds.size > 0) parts.push(Array.from(kinds).join(', '));
    if (disciplines.size > 0) parts.push(Array.from(disciplines).join(', '));
    return {
      ...base,
      groupedNote: parts.join(' · '),
    };
  });
}

function normalizeEvent(
  rawItem: Record<string, unknown>,
  detailBaseUrl: string
): NormalizedEvidenceEvent | null {
  const externalIdRaw =
    rawItem.groupedExternalId ??
    rawItem.id ??
    rawItem._id ??
    rawItem.eventId ??
    rawItem.udalostId ??
    rawItem.kod;
  const titleRaw =
    rawItem.eventTitle ?? rawItem.nazev ?? rawItem.name ?? rawItem.title ?? rawItem.akce;
  const startRaw =
    rawItem.eventDateFrom ??
    rawItem.datumOd ??
    rawItem.startDate ??
    rawItem.start ??
    rawItem.dateFrom ??
    rawItem.od ??
    rawItem.date;
  const endRaw =
    rawItem.eventDateTo ??
    rawItem.datumDo ??
    rawItem.endDate ??
    rawItem.end ??
    rawItem.dateTo ??
    rawItem.do ??
    startRaw;

  const startDate = toIsoDateOnly(startRaw);
  const endDate = toIsoDateOnly(endRaw) || startDate;

  if (!externalIdRaw || !titleRaw || !startDate) return null;

  const externalId = String(externalIdRaw).trim();
  const title = String(titleRaw).trim();
  const location = String(
    rawItem.eventLocation ??
      rawItem.misto ??
      rawItem.location ??
      rawItem.place ??
      rawItem.areal ??
      rawItem.obec ??
      ''
  ).trim();

  const detailRaw = rawItem.detailUrl ?? rawItem.url ?? rawItem.link;
  const detailUrl = detailRaw
    ? String(detailRaw)
    : rawItem.seasonId && rawItem.eventId
      ? `${detailBaseUrl.replace(/\/$/, '')}/${rawItem.seasonId}/${rawItem.eventId}`
      : `${detailBaseUrl.replace(/\/$/, '')}/${encodeURIComponent(externalId)}`;

  const note = String(
    rawItem.groupedNote ?? rawItem.poznamka ?? rawItem.popis ?? rawItem.description ?? ''
  ).trim();

  return {
    externalId,
    title,
    type: mapEventType(rawItem, title),
    startDate,
    endDate: endDate >= startDate ? endDate : startDate,
    location,
    categories: detectCategories(rawItem),
    detailUrl,
    note,
    cancelled: Boolean(rawItem.eventIsCancel ?? rawItem.isCancel),
  };
}

async function performLogin(config: EvidenceConfig): Promise<{
  bearerToken?: string;
  cookieHeader?: string;
}> {
  const mode = (config.authMode || 'auto').toLowerCase();
  if (mode === 'none' || !config.username || !config.password) {
    return {};
  }

  const rawLoginUrl = (config.loginUrl || '').trim();
  const loginUrl =
    !rawLoginUrl || rawLoginUrl.endsWith('/api/auth/login')
      ? DEFAULT_LOGIN_URL
      : rawLoginUrl;

  const res = await fetch(loginUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      email: config.username,
      password: config.password,
      rememberMe: false,
    }),
  });

  if (!res.ok) {
    throw new Error(
      `Přihlášení do evidence selhalo (HTTP ${res.status}). Zkontrolujte přihlašovací údaje v .env.`
    );
  }

  const setCookie = res.headers.get('set-cookie');
  const cookieHeader = setCookie
    ? setCookie
        .split(/,(?=[^;]+?=)/)
        .map((c) => c.split(';')[0].trim())
        .join('; ')
    : undefined;

  let bearerToken: string | undefined;
  try {
    const json = (await res.json()) as Record<string, unknown>;
    if (json.result && json.result !== 'OK') {
      throw new Error(
        String(json.message || 'Přihlášení do evidence bylo zamítnuto.')
      );
    }
    const tokenCandidate = json.access_token ?? json.token ?? json.jwt;
    if (typeof tokenCandidate === 'string' && tokenCandidate.length > 0) {
      bearerToken = tokenCandidate;
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('evidence')) {
      throw err;
    }
  }

  return { bearerToken, cookieHeader };
}

async function resolveEvidenceEventsUrl(
  configuredUrl: string | undefined,
  headers: Record<string, string>
): Promise<string> {
  const trimmed = (configuredUrl || '').trim();
  if (trimmed && !trimmed.endsWith('/api/udalosti')) {
    return trimmed;
  }

  // Zjistíme aktuální letní a zimní sezónu z /rest/enum/seasons
  try {
    const seasonsRes = await fetch(DEFAULT_SEASONS_URL, { headers });
    if (seasonsRes.ok) {
      const seasonsJson = (await seasonsRes.json()) as {
        data?: Array<{ id?: string | number }>;
      };
      const seasonIds = (seasonsJson.data || [])
        .slice(0, 2)
        .map((s) => s.id)
        .filter(Boolean);
      if (seasonIds.length > 0) {
        return `${DEFAULT_RACES_URL}?seasonIds=${seasonIds.join(',')}&start=0&rows=1000`;
      }
    }
  } catch {
    // Fallback na základní URL bez filtru sezón
  }

  return `${DEFAULT_RACES_URL}?start=0&rows=500`;
}

export async function fetchEvidenceDorostEvents(config: EvidenceConfig): Promise<{
  events: NormalizedEvidenceEvent[];
  totalCount: number;
  filteredCount: number;
  fetchedAt: string;
}> {
  let auth: { bearerToken?: string; cookieHeader?: string } = {};
  let loginWarning: string | null = null;
  try {
    auth = await performLogin(config);
  } catch (err) {
    loginWarning =
      err instanceof Error ? err.message : 'Přihlášení do evidence se nezdařilo.';
    console.warn('[Evidence Sync] Login fallback na veřejný seznam:', loginWarning);
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (auth.bearerToken) {
    headers['Authorization'] = `Bearer ${auth.bearerToken}`;
  }
  if (auth.cookieHeader) {
    headers['Cookie'] = auth.cookieHeader;
  }

  const targetUrl = await resolveEvidenceEventsUrl(config.eventsUrl, headers);
  const response = await fetch(targetUrl, {
    method: 'GET',
    headers,
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      loginWarning ||
        'Přihlášení k evidence.biatlon.cz vypršelo nebo chybí oprávnění (HTTP ' +
          response.status +
          '). Zkontrolujte EVIDENCE_USERNAME a EVIDENCE_PASSWORD v .env.'
    );
  }

  if (!response.ok) {
    throw new Error(`Evidence.biatlon.cz vrátila chybu HTTP ${response.status}.`);
  }

  const payload = (await response.json()) as unknown;
  const rawList = extractEventsArray(payload);
  const groupedEvents = groupEvidenceRacesToEvents(rawList);
  const detailBaseUrl = config.detailBaseUrl || DEFAULT_DETAIL_BASE;

  const normalized = groupedEvents
    .map((item) => normalizeEvent(item, detailBaseUrl))
    .filter((item): item is NormalizedEvidenceEvent => item !== null);
  const dorostCount = normalized.filter((e) => e.categories.includes('dorost')).length;

  console.log(
    `[Evidence Sync] Celkem událostí: ${groupedEvents.length}, z toho dorost: ${dorostCount}`
  );

  return {
    events: normalized,
    totalCount: groupedEvents.length,
    filteredCount: normalized.length,
    fetchedAt: new Date().toISOString(),
  };
}
