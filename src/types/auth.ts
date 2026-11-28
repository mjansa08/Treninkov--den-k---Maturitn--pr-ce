import { IntensityZoneId } from './training';

export type UserRole = 'athlete' | 'coach';

export interface InvitedConnectionMeta {
  name: string;
  addedAt: string;
}

export type InvitedAthleteMeta = InvitedConnectionMeta;

export interface HeartRateZoneRange {
  min: number | '';
  max: number | '';
}

export type HeartRateZonesConfig = Record<IntensityZoneId, HeartRateZoneRange>;

export interface UserProfile {
  /** Klub / oddíl, za který sportovec či trenér jezdí */
  club: string;
  /** Závodní / věková kategorie (např. Dorost, Junioři, Dospělí) */
  category: string;
  /** Ročník narození (volitelné) */
  birthYear: number | '';
  /** Cílový týdenní objem tréninku v hodinách (volitelné) */
  weeklyTargetHours: number | '';
  /** Klidová tepová frekvence (volitelné) */
  restingHr: number | '';
  /** Maximální tepová frekvence (volitelné) */
  maxHr: number | '';
  /** Uživatelské tepové zóny (VOL, I1–I6) */
  hrZones: HeartRateZonesConfig;
}

export interface GuestConnections {
  athleteEmails: string[];
  invitedAthletes: Record<string, InvitedConnectionMeta>;
  coachEmails: string[];
  invitedCoaches: Record<string, InvitedConnectionMeta>;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  avatarColor: string;
  createdAt: string;
  emailVerified?: boolean;
  /** Seznam e-mailů přidaných sportovců */
  athleteEmails: string[];
  /** Zobrazené jméno a metadata pro sportovce přidané ještě před jejich registrací */
  invitedAthletes: Record<string, InvitedConnectionMeta>;
  /** Seznam e-mailů přidaných trenérů */
  coachEmails: string[];
  /** Zobrazené jméno a metadata pro trenéry přidané ještě před jejich registrací */
  invitedCoaches: Record<string, InvitedConnectionMeta>;
  /** Profil uživatele: klub a tepové zóny */
  profile?: UserProfile;
}

export interface ResolvedAthlete {
  email: string;
  name: string;
  avatarColor: string;
  isRegistered: boolean;
  addedAt?: string;
  club?: string;
}

export interface ResolvedCoach {
  email: string;
  name: string;
  avatarColor: string;
  isRegistered: boolean;
  addedAt?: string;
  club?: string;
}
