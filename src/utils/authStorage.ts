import {
  getWeekTotalLoadMinutes,
  INITIAL_SPORTS,
  INTENSITY_ZONES,
} from '../config/trainingConfig';
import {
  GuestConnections,
  HeartRateZoneRange,
  HeartRateZonesConfig,
  ResolvedAthlete,
  ResolvedCoach,
  UserAccount,
  UserProfile,
  UserRole,
} from '../types/auth';
import { DayRecord, IntensityZoneId, SportConfig } from '../types/training';

export const STORAGE_KEY_USERS = 'trend_auth_users_v1';
export const STORAGE_KEY_SESSION = 'trend_auth_session_email_v1';
export const STORAGE_KEY_DAYS_BASE = 'trend_diary_days_map_v3';
export const STORAGE_KEY_SPORTS_BASE = 'trend_diary_sports_v5';
export const STORAGE_KEY_GUEST_PROFILE = 'trend_guest_profile_v1';
export const STORAGE_KEY_GUEST_CONNECTIONS = 'trend_guest_connections_v1';

const AVATAR_COLORS = [
  '#2f483d', // hluboká lesní
  '#3e4c59', // břidlicová
  '#5c4738', // espresso bronz
  '#4c3d59', // švestková
  '#2c4d52', // petrolejová
  '#63443a', // terakota
];

export function createDefaultHrZones(): HeartRateZonesConfig {
  return {
    VOLNA: { min: '', max: 120 },
    I1: { min: '', max: 135 },
    I2: { min: 135, max: 152 },
    I3: { min: 153, max: 166 },
    I4: { min: 167, max: 177 },
    I5: { min: 178, max: 185 },
    'I5+': { min: 185, max: 192 },
    I6: { min: 192, max: '' },
  };
}

export function createDefaultUserProfile(): UserProfile {
  return {
    club: '',
    category: '',
    birthYear: '',
    weeklyTargetHours: '',
    restingHr: '',
    maxHr: '',
    hrZones: createDefaultHrZones(),
  };
}

function sanitizeHrNum(val: unknown): number | '' {
  if (val === '' || val === null || val === undefined) return '';
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return '';
  return Math.round(n);
}

function sanitizeDecimalNum(val: unknown): number | '' {
  if (val === '' || val === null || val === undefined) return '';
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return '';
  return Math.round(n * 10) / 10;
}

export function normalizeUserProfile(raw?: Partial<UserProfile> | null): UserProfile {
  const defaults = createDefaultUserProfile();
  if (!raw || typeof raw !== 'object') return defaults;
  const rawZones = raw.hrZones || ({} as Partial<HeartRateZonesConfig>);
  const hrZones = createDefaultHrZones();
  for (const zone of INTENSITY_ZONES) {
    const z = rawZones[zone.id];
    if (z && typeof z === 'object') {
      hrZones[zone.id] = {
        min: sanitizeHrNum(z.min),
        max: sanitizeHrNum(z.max),
      };
    }
  }
  return {
    club: typeof raw.club === 'string' ? raw.club : '',
    category: typeof raw.category === 'string' ? raw.category : '',
    birthYear: sanitizeHrNum(raw.birthYear),
    weeklyTargetHours: sanitizeDecimalNum(raw.weeklyTargetHours),
    restingHr: sanitizeHrNum(raw.restingHr),
    maxHr: sanitizeHrNum(raw.maxHr),
    hrZones,
  };
}

export function calculateHrZonesFromMax(maxHr: number): HeartRateZonesConfig {
  const m = Math.max(120, Math.min(240, Math.round(maxHr)));
  const volMax = Math.round(m * 0.6);
  const i1Max = Math.round(m * 0.68);
  const i2Max = Math.round(m * 0.76);
  const i3Max = Math.round(m * 0.83);
  const i4Max = Math.round(m * 0.89);
  const i5Max = Math.round(m * 0.93);
  const i5pMax = Math.round(m * 0.96);

  return {
    VOLNA: { min: '', max: volMax },
    I1: { min: '', max: i1Max },
    I2: { min: i1Max, max: i2Max },
    I3: { min: i2Max + 1, max: i3Max },
    I4: { min: i3Max + 1, max: i4Max },
    I5: { min: i4Max + 1, max: i5Max },
    'I5+': { min: i5Max + 1, max: i5pMax },
    I6: { min: i5pMax, max: '' },
  };
}

export function formatHrZoneRange(
  range?: HeartRateZoneRange,
  fallback?: string
): string {
  if (!range) return fallback || '';
  const hasMin = typeof range.min === 'number' && range.min > 0;
  const hasMax = typeof range.max === 'number' && range.max > 0;
  if (hasMin && hasMax) return `${range.min}–${range.max} TF`;
  if (hasMax) return `< ${range.max} TF`;
  if (hasMin) return `> ${range.min} TF`;
  return fallback || '';
}

export function getZoneHrLabel(
  zoneId: IntensityZoneId,
  hrZones?: HeartRateZonesConfig,
  fallback?: string
): string {
  return formatHrZoneRange(hrZones?.[zoneId], fallback);
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/** Jednoduchý deterministický hash hesla funkční i v prostředí file:// */
export function hashPassword(password: string, email: string): string {
  const input = `trend::${normalizeEmail(email)}::${password}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0')
  );
}

export function pickAvatarColor(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i++) {
    sum = (sum + seed.charCodeAt(i) * (i + 1)) % 997;
  }
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

export function getInitials(name: string, email?: string): string {
  const cleaned = name.trim();
  if (cleaned) {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return cleaned.slice(0, 2).toUpperCase();
  }
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }
  return 'TR';
}

export function deriveNameFromEmail(email: string): string {
  const local = normalizeEmail(email).split('@')[0] || 'Sportovec';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function loadUsers(): UserAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((u) => ({
      ...u,
      email: normalizeEmail(u.email || ''),
      athleteEmails: Array.isArray(u.athleteEmails) ? u.athleteEmails : [],
      invitedAthletes:
        u.invitedAthletes && typeof u.invitedAthletes === 'object'
          ? u.invitedAthletes
          : {},
      coachEmails: Array.isArray(u.coachEmails) ? u.coachEmails : [],
      invitedCoaches:
        u.invitedCoaches && typeof u.invitedCoaches === 'object'
          ? u.invitedCoaches
          : {},
      profile: normalizeUserProfile(u.profile),
      avatarColor: u.avatarColor || pickAvatarColor(u.email || u.name || 'tr'),
    }));
  } catch {
    return [];
  }
}

export function saveUsers(users: UserAccount[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
  } catch {}
}

export function loadGuestProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GUEST_PROFILE);
    if (!raw) return createDefaultUserProfile();
    return normalizeUserProfile(JSON.parse(raw));
  } catch {
    return createDefaultUserProfile();
  }
}

export function saveGuestProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(
      STORAGE_KEY_GUEST_PROFILE,
      JSON.stringify(normalizeUserProfile(profile))
    );
  } catch {}
}

export function loadGuestConnections(): GuestConnections {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GUEST_CONNECTIONS);
    if (!raw) {
      return {
        athleteEmails: [],
        invitedAthletes: {},
        coachEmails: [],
        invitedCoaches: {},
      };
    }
    const parsed = JSON.parse(raw);
    return {
      athleteEmails: Array.isArray(parsed?.athleteEmails)
        ? parsed.athleteEmails
        : [],
      invitedAthletes:
        parsed?.invitedAthletes && typeof parsed.invitedAthletes === 'object'
          ? parsed.invitedAthletes
          : {},
      coachEmails: Array.isArray(parsed?.coachEmails) ? parsed.coachEmails : [],
      invitedCoaches:
        parsed?.invitedCoaches && typeof parsed.invitedCoaches === 'object'
          ? parsed.invitedCoaches
          : {},
    };
  } catch {
    return {
      athleteEmails: [],
      invitedAthletes: {},
      coachEmails: [],
      invitedCoaches: {},
    };
  }
}

export function saveGuestConnections(connections: GuestConnections): void {
  try {
    localStorage.setItem(
      STORAGE_KEY_GUEST_CONNECTIONS,
      JSON.stringify(connections)
    );
  } catch {}
}

export function updateUserProfile(
  userEmail: string,
  profile: UserProfile
): { users: UserAccount[]; user: UserAccount } | null {
  const email = normalizeEmail(userEmail);
  const users = loadUsers();
  const idx = users.findIndex((u) => u.email === email);
  if (idx === -1) return null;

  const updatedUser: UserAccount = {
    ...users[idx],
    profile: normalizeUserProfile(profile),
  };
  const nextUsers = [...users];
  nextUsers[idx] = updatedUser;
  saveUsers(nextUsers);
  return { users: nextUsers, user: updatedUser };
}

export function loadSessionEmail(): string | null {
  try {
    const email = localStorage.getItem(STORAGE_KEY_SESSION);
    return email ? normalizeEmail(email) : null;
  } catch {
    return null;
  }
}

export function saveSessionEmail(email: string | null): void {
  try {
    if (email) {
      localStorage.setItem(STORAGE_KEY_SESSION, normalizeEmail(email));
    } else {
      localStorage.removeItem(STORAGE_KEY_SESSION);
    }
  } catch {}
}

export function getDaysStorageKey(ownerEmail: string | null): string {
  return ownerEmail
    ? `${STORAGE_KEY_DAYS_BASE}::${normalizeEmail(ownerEmail)}`
    : STORAGE_KEY_DAYS_BASE;
}

export function getSportsStorageKey(ownerEmail: string | null): string {
  return ownerEmail
    ? `${STORAGE_KEY_SPORTS_BASE}::${normalizeEmail(ownerEmail)}`
    : STORAGE_KEY_SPORTS_BASE;
}

export function hasGuestDiaryData(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DAYS_BASE);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0;
  } catch {
    return false;
  }
}

export function loadDiaryForOwner(ownerEmail: string | null): {
  daysMap: Record<string, DayRecord>;
  sports: SportConfig[];
} {
  let daysMap: Record<string, DayRecord> = {};
  let sports: SportConfig[] = INITIAL_SPORTS;

  try {
    const savedDays = localStorage.getItem(getDaysStorageKey(ownerEmail));
    if (savedDays) {
      const parsed = JSON.parse(savedDays);
      if (parsed && typeof parsed === 'object') {
        daysMap = parsed;
      }
    }
  } catch {}

  try {
    const savedSports = localStorage.getItem(getSportsStorageKey(ownerEmail));
    if (savedSports) {
      const parsed = JSON.parse(savedSports);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const existingIds = new Set(parsed.map((s: SportConfig) => s.id));
        const missingDefaults = INITIAL_SPORTS.filter((s) => !existingIds.has(s.id));
        sports = [...parsed, ...missingDefaults];
      }
    }
  } catch {}

  return { daysMap, sports };
}

export function saveDiaryForOwner(
  ownerEmail: string | null,
  daysMap: Record<string, DayRecord>,
  sports: SportConfig[]
): void {
  try {
    localStorage.setItem(getDaysStorageKey(ownerEmail), JSON.stringify(daysMap));
    localStorage.setItem(getSportsStorageKey(ownerEmail), JSON.stringify(sports));
  } catch {}
}

export function getOwnerWeekMinutes(
  ownerEmail: string,
  weekIsoDates: string[]
): number {
  const { daysMap, sports } = loadDiaryForOwner(ownerEmail);
  const weekRecords: DayRecord[] = [];
  for (const iso of weekIsoDates) {
    if (daysMap[iso]) {
      weekRecords.push(daysMap[iso]);
    }
  }
  if (weekRecords.length === 0) return 0;
  return getWeekTotalLoadMinutes(weekRecords, sports);
}

export function validateRegistrationInput(params: {
  name: string;
  email: string;
  password: string;
}): { ok: true } | { ok: false; error: string } {
  const name = params.name.trim();
  const email = normalizeEmail(params.email);

  if (name.length < 2) {
    return { ok: false, error: 'Zadej prosím své jméno (alespoň 2 znaky).' };
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Zadej prosím platnou e-mailovou adresu.' };
  }
  if (params.password.length < 4) {
    return { ok: false, error: 'Heslo musí mít alespoň 4 znaky.' };
  }

  const users = loadUsers();
  if (users.some((u) => u.email === email)) {
    return {
      ok: false,
      error: 'Účet s tímto e-mailem už existuje. Zkus se přihlásit.',
    };
  }

  return { ok: true };
}

export function registerAccount(params: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  migrateGuestData?: boolean;
  emailVerified?: boolean;
}): { ok: true; user: UserAccount; users: UserAccount[] } | { ok: false; error: string } {
  const validation = validateRegistrationInput(params);
  if (!validation.ok) return validation;

  const name = params.name.trim();
  const email = normalizeEmail(params.email);
  const password = params.password;
  const users = loadUsers();
  const guestProfile = loadGuestProfile();
  const guestConn = loadGuestConnections();

  const newUser: UserAccount = {
    id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    email,
    passwordHash: hashPassword(password, email),
    role: params.role,
    avatarColor: pickAvatarColor(email),
    createdAt: new Date().toISOString(),
    emailVerified: Boolean(params.emailVerified),
    athleteEmails: params.migrateGuestData
      ? guestConn.athleteEmails.filter((e) => e !== email)
      : [],
    invitedAthletes: params.migrateGuestData ? { ...guestConn.invitedAthletes } : {},
    coachEmails: params.migrateGuestData
      ? guestConn.coachEmails.filter((e) => e !== email)
      : [],
    invitedCoaches: params.migrateGuestData ? { ...guestConn.invitedCoaches } : {},
    profile: params.migrateGuestData
      ? normalizeUserProfile(guestProfile)
      : createDefaultUserProfile(),
  };

  // Pokud si uživatel přeje převést dosavadní lokální záznamy a v cílovém prostoru ještě nic není
  if (params.migrateGuestData && hasGuestDiaryData()) {
    const existingTarget = localStorage.getItem(getDaysStorageKey(email));
    if (!existingTarget) {
      const guest = loadDiaryForOwner(null);
      saveDiaryForOwner(email, guest.daysMap, guest.sports);
    }
  }

  const nextUsers = [...users, newUser];
  saveUsers(nextUsers);
  saveSessionEmail(email);

  return { ok: true, user: newUser, users: nextUsers };
}

export function loginAccount(params: {
  email: string;
  password: string;
}): { ok: true; user: UserAccount } | { ok: false; error: string } {
  const email = normalizeEmail(params.email);
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Zadej prosím platnou e-mailovou adresu.' };
  }

  const users = loadUsers();
  const found = users.find((u) => u.email === email);
  if (!found) {
    return {
      ok: false,
      error: 'Účet s tímto e-mailem nebyl nalezen. Můžeš si ho vytvořit.',
    };
  }

  if (found.passwordHash !== hashPassword(params.password, email)) {
    return { ok: false, error: 'Nesprávné heslo. Zkus to prosím znovu.' };
  }

  saveSessionEmail(email);
  return { ok: true, user: found };
}

export function addAthleteByEmail(params: {
  coachEmail: string;
  athleteEmail: string;
  athleteName?: string;
}):
  | { ok: true; users: UserAccount[]; coach: UserAccount; addedEmail: string; existed: boolean }
  | { ok: false; error: string } {
  const coachEmail = normalizeEmail(params.coachEmail);
  const athleteEmail = normalizeEmail(params.athleteEmail);

  if (!isValidEmail(athleteEmail)) {
    return { ok: false, error: 'Zadej platný e-mail sportovce.' };
  }
  if (athleteEmail === coachEmail) {
    return { ok: false, error: 'Nemůžeš přidat sám sebe jako sportovce.' };
  }

  const users = loadUsers();
  const coachIdx = users.findIndex((u) => u.email === coachEmail);
  if (coachIdx === -1) {
    return { ok: false, error: 'Uživatelský účet nebyl nalezen.' };
  }

  const coach = users[coachIdx];
  if (coach.athleteEmails.includes(athleteEmail)) {
    return { ok: false, error: 'Tento sportovec už je ve tvém seznamu.' };
  }

  const existingAthlete = users.find((u) => u.email === athleteEmail);
  const fallbackName =
    params.athleteName?.trim() ||
    existingAthlete?.name ||
    deriveNameFromEmail(athleteEmail);

  const updatedCoach: UserAccount = {
    ...coach,
    athleteEmails: [...coach.athleteEmails, athleteEmail],
    invitedAthletes: {
      ...coach.invitedAthletes,
      [athleteEmail]: {
        name: fallbackName,
        addedAt: new Date().toISOString(),
      },
    },
  };

  const nextUsers = [...users];
  nextUsers[coachIdx] = updatedCoach;
  saveUsers(nextUsers);

  return {
    ok: true,
    users: nextUsers,
    coach: updatedCoach,
    addedEmail: athleteEmail,
    existed: Boolean(existingAthlete),
  };
}

export function removeAthleteByEmail(
  coachEmail: string,
  athleteEmail: string
): { users: UserAccount[]; coach: UserAccount } | null {
  const cEmail = normalizeEmail(coachEmail);
  const aEmail = normalizeEmail(athleteEmail);
  const users = loadUsers();
  const coachIdx = users.findIndex((u) => u.email === cEmail);
  if (coachIdx === -1) return null;

  const coach = users[coachIdx];
  const nextInvited = { ...coach.invitedAthletes };
  delete nextInvited[aEmail];

  const updatedCoach: UserAccount = {
    ...coach,
    athleteEmails: coach.athleteEmails.filter((e) => e !== aEmail),
    invitedAthletes: nextInvited,
  };

  const nextUsers = [...users];
  nextUsers[coachIdx] = updatedCoach;
  saveUsers(nextUsers);

  return { users: nextUsers, coach: updatedCoach };
}

export function addCoachByEmail(params: {
  userEmail: string;
  coachEmail: string;
  coachName?: string;
}):
  | { ok: true; users: UserAccount[]; user: UserAccount; addedEmail: string; existed: boolean }
  | { ok: false; error: string } {
  const userEmail = normalizeEmail(params.userEmail);
  const coachEmail = normalizeEmail(params.coachEmail);

  if (!isValidEmail(coachEmail)) {
    return { ok: false, error: 'Zadej platný e-mail trenéra.' };
  }
  if (coachEmail === userEmail) {
    return { ok: false, error: 'Nemůžeš přidat sám sebe jako trenéra.' };
  }

  const users = loadUsers();
  const userIdx = users.findIndex((u) => u.email === userEmail);
  if (userIdx === -1) {
    return { ok: false, error: 'Uživatelský účet nebyl nalezen.' };
  }

  const user = users[userIdx];
  const existingCoachIdx = users.findIndex((u) => u.email === coachEmail);
  const existingCoach = existingCoachIdx >= 0 ? users[existingCoachIdx] : null;

  const alreadyLinked =
    user.coachEmails.includes(coachEmail) ||
    Boolean(existingCoach?.athleteEmails.includes(userEmail));
  if (alreadyLinked) {
    return { ok: false, error: 'Tento trenér už je ve tvém seznamu.' };
  }

  const fallbackName =
    params.coachName?.trim() ||
    existingCoach?.name ||
    deriveNameFromEmail(coachEmail);

  const updatedUser: UserAccount = {
    ...user,
    coachEmails: [...user.coachEmails, coachEmail],
    invitedCoaches: {
      ...user.invitedCoaches,
      [coachEmail]: {
        name: fallbackName,
        addedAt: new Date().toISOString(),
      },
    },
  };

  const nextUsers = [...users];
  nextUsers[userIdx] = updatedUser;

  // Pokud trenér už má účet, propojíme mu sportovce automaticky na obě strany
  if (existingCoach && existingCoachIdx >= 0) {
    nextUsers[existingCoachIdx] = {
      ...existingCoach,
      athleteEmails: existingCoach.athleteEmails.includes(userEmail)
        ? existingCoach.athleteEmails
        : [...existingCoach.athleteEmails, userEmail],
      invitedAthletes: {
        ...existingCoach.invitedAthletes,
        [userEmail]: existingCoach.invitedAthletes?.[userEmail] || {
          name: user.name,
          addedAt: new Date().toISOString(),
        },
      },
    };
  }

  saveUsers(nextUsers);

  return {
    ok: true,
    users: nextUsers,
    user: updatedUser,
    addedEmail: coachEmail,
    existed: Boolean(existingCoach),
  };
}

export function removeCoachByEmail(
  userEmail: string,
  coachEmail: string
): { users: UserAccount[]; user: UserAccount } | null {
  const uEmail = normalizeEmail(userEmail);
  const cEmail = normalizeEmail(coachEmail);
  const users = loadUsers();
  const userIdx = users.findIndex((u) => u.email === uEmail);
  if (userIdx === -1) return null;

  const user = users[userIdx];
  const nextInvited = { ...user.invitedCoaches };
  delete nextInvited[cEmail];

  const updatedUser: UserAccount = {
    ...user,
    coachEmails: user.coachEmails.filter((e) => e !== cEmail),
    invitedCoaches: nextInvited,
  };

  const nextUsers = [...users];
  nextUsers[userIdx] = updatedUser;

  // Odpojit i ze seznamu svěřenců u daného trenéra, pokud účet existuje
  const coachIdx = nextUsers.findIndex((u) => u.email === cEmail);
  if (coachIdx >= 0 && nextUsers[coachIdx].athleteEmails.includes(uEmail)) {
    const c = nextUsers[coachIdx];
    const cInvited = { ...c.invitedAthletes };
    delete cInvited[uEmail];
    nextUsers[coachIdx] = {
      ...c,
      athleteEmails: c.athleteEmails.filter((e) => e !== uEmail),
      invitedAthletes: cInvited,
    };
  }

  saveUsers(nextUsers);
  return { users: nextUsers, user: updatedUser };
}

export function addGuestAthleteByEmail(params: {
  athleteEmail: string;
  athleteName?: string;
}):
  | { ok: true; connections: GuestConnections; addedEmail: string; existed: boolean }
  | { ok: false; error: string } {
  const athleteEmail = normalizeEmail(params.athleteEmail);
  if (!isValidEmail(athleteEmail)) {
    return { ok: false, error: 'Zadej platný e-mail sportovce.' };
  }
  const current = loadGuestConnections();
  if (current.athleteEmails.includes(athleteEmail)) {
    return { ok: false, error: 'Tento sportovec už je ve tvém seznamu.' };
  }
  const existing = loadUsers().find((u) => u.email === athleteEmail);
  const fallbackName =
    params.athleteName?.trim() || existing?.name || deriveNameFromEmail(athleteEmail);
  const next: GuestConnections = {
    ...current,
    athleteEmails: [...current.athleteEmails, athleteEmail],
    invitedAthletes: {
      ...current.invitedAthletes,
      [athleteEmail]: {
        name: fallbackName,
        addedAt: new Date().toISOString(),
      },
    },
  };
  saveGuestConnections(next);
  return { ok: true, connections: next, addedEmail: athleteEmail, existed: Boolean(existing) };
}

export function removeGuestAthleteByEmail(athleteEmail: string): GuestConnections {
  const aEmail = normalizeEmail(athleteEmail);
  const current = loadGuestConnections();
  const nextInvited = { ...current.invitedAthletes };
  delete nextInvited[aEmail];
  const next: GuestConnections = {
    ...current,
    athleteEmails: current.athleteEmails.filter((e) => e !== aEmail),
    invitedAthletes: nextInvited,
  };
  saveGuestConnections(next);
  return next;
}

export function addGuestCoachByEmail(params: {
  coachEmail: string;
  coachName?: string;
}):
  | { ok: true; connections: GuestConnections; addedEmail: string; existed: boolean }
  | { ok: false; error: string } {
  const coachEmail = normalizeEmail(params.coachEmail);
  if (!isValidEmail(coachEmail)) {
    return { ok: false, error: 'Zadej platný e-mail trenéra.' };
  }
  const current = loadGuestConnections();
  if (current.coachEmails.includes(coachEmail)) {
    return { ok: false, error: 'Tento trenér už je ve tvém seznamu.' };
  }
  const existing = loadUsers().find((u) => u.email === coachEmail);
  const fallbackName =
    params.coachName?.trim() || existing?.name || deriveNameFromEmail(coachEmail);
  const next: GuestConnections = {
    ...current,
    coachEmails: [...current.coachEmails, coachEmail],
    invitedCoaches: {
      ...current.invitedCoaches,
      [coachEmail]: {
        name: fallbackName,
        addedAt: new Date().toISOString(),
      },
    },
  };
  saveGuestConnections(next);
  return { ok: true, connections: next, addedEmail: coachEmail, existed: Boolean(existing) };
}

export function removeGuestCoachByEmail(coachEmail: string): GuestConnections {
  const cEmail = normalizeEmail(coachEmail);
  const current = loadGuestConnections();
  const nextInvited = { ...current.invitedCoaches };
  delete nextInvited[cEmail];
  const next: GuestConnections = {
    ...current,
    coachEmails: current.coachEmails.filter((e) => e !== cEmail),
    invitedCoaches: nextInvited,
  };
  saveGuestConnections(next);
  return next;
}

export function resolveAthletesFromList(
  athleteEmails: string[],
  invitedAthletes: Record<string, { name: string; addedAt: string }>,
  allUsers: UserAccount[]
): ResolvedAthlete[] {
  return athleteEmails.map((email) => {
    const reg = allUsers.find((u) => u.email === email);
    const meta = invitedAthletes?.[email];
    return {
      email,
      name: reg?.name || meta?.name || deriveNameFromEmail(email),
      avatarColor: reg?.avatarColor || pickAvatarColor(email),
      isRegistered: Boolean(reg),
      addedAt: meta?.addedAt,
      club: reg?.profile?.club || undefined,
    };
  });
}

export function resolveCoachAthletes(
  coach: UserAccount,
  allUsers: UserAccount[]
): ResolvedAthlete[] {
  return resolveAthletesFromList(
    coach.athleteEmails,
    coach.invitedAthletes,
    allUsers
  );
}

export function resolveCoachesFromList(
  coachEmails: string[],
  invitedCoaches: Record<string, { name: string; addedAt: string }>,
  allUsers: UserAccount[],
  selfEmail?: string | null
): ResolvedCoach[] {
  const seen = new Set<string>();
  const result: ResolvedCoach[] = [];

  for (const rawEmail of coachEmails) {
    const email = normalizeEmail(rawEmail);
    if (seen.has(email)) continue;
    seen.add(email);
    const reg = allUsers.find((u) => u.email === email);
    const meta = invitedCoaches?.[email];
    result.push({
      email,
      name: reg?.name || meta?.name || deriveNameFromEmail(email),
      avatarColor: reg?.avatarColor || pickAvatarColor(email),
      isRegistered: Boolean(reg),
      addedAt: meta?.addedAt,
      club: reg?.profile?.club || undefined,
    });
  }

  // Zahrnout i trenéry, kteří si tohoto uživatele přidali ze své strany
  if (selfEmail) {
    const normSelf = normalizeEmail(selfEmail);
    for (const u of allUsers) {
      if (u.athleteEmails.includes(normSelf) && !seen.has(u.email)) {
        seen.add(u.email);
        result.push({
          email: u.email,
          name: u.name,
          avatarColor: u.avatarColor,
          isRegistered: true,
          club: u.profile?.club || undefined,
        });
      }
    }
  }

  return result;
}

export function findCoachesForAthlete(
  athleteEmail: string,
  allUsers: UserAccount[]
): UserAccount[] {
  const norm = normalizeEmail(athleteEmail);
  return allUsers.filter((u) => u.athleteEmails.includes(norm));
}

export function deleteAccount(userEmail: string): { users: UserAccount[] } {
  const norm = normalizeEmail(userEmail);
  const users = loadUsers();

  const nextUsers = users
    .filter((u) => u.email !== norm)
    .map((u) => {
      const nextInvitedAthletes = { ...u.invitedAthletes };
      delete nextInvitedAthletes[norm];
      const nextInvitedCoaches = { ...u.invitedCoaches };
      delete nextInvitedCoaches[norm];
      return {
        ...u,
        athleteEmails: u.athleteEmails.filter((e) => e !== norm),
        invitedAthletes: nextInvitedAthletes,
        coachEmails: u.coachEmails.filter((e) => e !== norm),
        invitedCoaches: nextInvitedCoaches,
      };
    });

  saveUsers(nextUsers);
  if (loadSessionEmail() === norm) {
    saveSessionEmail(null);
  }

  try {
    localStorage.removeItem(getDaysStorageKey(norm));
    localStorage.removeItem(getSportsStorageKey(norm));
    localStorage.removeItem(`trend_shooting_demo_seeded_v1::${norm}`);
  } catch {}

  return { users: nextUsers };
}
