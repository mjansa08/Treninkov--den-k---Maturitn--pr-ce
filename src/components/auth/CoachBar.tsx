import React from 'react';
import { Users } from 'lucide-react';
import { formatMinutesToHours } from '../../config/trainingConfig';
import { ResolvedAthlete } from '../../types/auth';
import { getInitials, getOwnerWeekMinutes } from '../../utils/authStorage';

interface CoachBarProps {
  athletes: ResolvedAthlete[];
  viewedAthleteEmail: string | null;
  weekIsoDates: string[];
  activeWeekLoadMinutes: number;
  onSelectViewedAthlete: (email: string | null) => void;
}

export const CoachBar: React.FC<CoachBarProps> = ({
  athletes,
  viewedAthleteEmail,
  weekIsoDates,
  activeWeekLoadMinutes,
  onSelectViewedAthlete,
}) => {
  if (athletes.length === 0) return null;

  const activeAthlete = viewedAthleteEmail
    ? athletes.find((a) => a.email === viewedAthleteEmail) || null
    : null;

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      {/* Jednotný segmented pill pro přepínání mezi vlastním deníkem a sportovci */}
      <div className="inline-flex flex-wrap items-center gap-0.5 p-1 rounded-full bg-[var(--bg-panel)] border border-[var(--border-subtle)] shadow-[var(--inset-highlight)]">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] select-none">
          <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Sportovci</span>
        </div>

        <button
          type="button"
          onClick={() => onSelectViewedAthlete(null)}
          className={`px-3 py-1 rounded-full text-xs transition ${
            viewedAthleteEmail === null
              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] font-normal'
          }`}
        >
          Můj deník
        </button>

        {athletes.map((athlete) => {
          const active = viewedAthleteEmail === athlete.email;
          const weekMin = active
            ? activeWeekLoadMinutes
            : getOwnerWeekMinutes(athlete.email, weekIsoDates);
          return (
            <button
              key={athlete.email}
              type="button"
              onClick={() => onSelectViewedAthlete(athlete.email)}
              title={`${athlete.name} (${athlete.email})`}
              className={`px-2.5 py-1 rounded-full text-xs transition flex items-center gap-1.5 ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)] font-medium'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] font-normal'
              }`}
            >
              <span
                className="w-4 h-4 rounded-full text-[9px] font-semibold text-white/95 flex items-center justify-center shrink-0"
                style={{ backgroundColor: athlete.avatarColor }}
              >
                {getInitials(athlete.name, athlete.email)}
              </span>
              <span>{athlete.name}</span>
              {weekMin > 0 && (
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {formatMinutesToHours(weekMin)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeAthlete && (
        <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 px-1">
          <span>Deník sportovce:</span>
          <span className="font-medium text-[var(--text-primary)]">
            {activeAthlete.name}
          </span>
          <span className="font-mono text-[11px] text-[var(--text-muted)] hidden md:inline">
            ({activeAthlete.email})
          </span>
        </div>
      )}
    </div>
  );
};
