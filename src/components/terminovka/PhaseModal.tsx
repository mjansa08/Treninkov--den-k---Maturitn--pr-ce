import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  PHASE_COLOR_STYLES,
  PhaseColorKey,
  TrainingPhase,
} from '../../types/terminovka';

interface PhaseModalProps {
  isOpen: boolean;
  initialPhase?: TrainingPhase | null;
  onClose: () => void;
  onSave: (phase: Omit<TrainingPhase, 'id'>, existingId?: string) => void;
}

const COLOR_KEYS: PhaseColorKey[] = [
  'slate',
  'emerald',
  'amber',
  'sky',
  'indigo',
  'rose',
  'teal',
];

export const PhaseModal: React.FC<PhaseModalProps> = ({
  isOpen,
  initialPhase,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<PhaseColorKey>('slate');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialPhase) {
      setName(initialPhase.name);
      setStartDate(initialPhase.startDate);
      setEndDate(initialPhase.endDate);
      setDescription(initialPhase.description);
      setColor(initialPhase.color);
    } else {
      const today = new Date();
      const y = today.getFullYear();
      const m = String(today.getMonth() + 1).padStart(2, '0');
      const d = String(today.getDate()).padStart(2, '0');
      const iso = `${y}-${m}-${d}`;
      setName('');
      setStartDate(iso);
      setEndDate(iso);
      setDescription('');
      setColor('emerald');
    }
    setError('');
  }, [isOpen, initialPhase]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Zadejte název fáze.');
      return;
    }
    if (!startDate || !endDate) {
      setError('Vyplňte datum od i datum do.');
      return;
    }
    if (endDate < startDate) {
      setError('Datum konce fáze nesmí být dříve než datum začátku.');
      return;
    }
    onSave(
      {
        name: name.trim(),
        startDate,
        endDate,
        description: description.trim(),
        color,
      },
      initialPhase?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[4px] p-4 animate-trend-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="phase-modal-title"
    >
      <div className="bento-card w-full max-w-lg animate-trend-modal">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <h2
            id="phase-modal-title"
            className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
          >
            {initialPhase ? 'Upravit fázi přípravy' : 'Nová fáze přípravy'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zavřít"
            className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-[10px] border border-[var(--zone-i5p)]/30 zone-pill-I5plus px-3 py-2 text-xs font-medium">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="phase-name"
              className="block trend-section-label mb-1.5"
            >
              Název fáze *
            </label>
            <input
              id="phase-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="např. Všeobecná příprava"
              className="trend-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="phase-start"
                className="block trend-section-label mb-1.5"
              >
                Datum od *
              </label>
              <input
                id="phase-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="trend-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="phase-end"
                className="block trend-section-label mb-1.5"
              >
                Datum do *
              </label>
              <input
                id="phase-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="trend-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <span className="block trend-section-label mb-1.5">
              Barevné odlišení
            </span>
            <div className="flex flex-wrap gap-1.5">
              {COLOR_KEYS.map((key) => {
                const style = PHASE_COLOR_STYLES[key];
                const selected = color === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setColor(key)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium ${
                      selected
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[var(--glow-active)]'
                        : 'border-transparent bg-[var(--bg-input)] text-[var(--text-secondary)] hover:bg-[var(--bg-input-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                    <span>{style.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="phase-description"
              className="block trend-section-label mb-1.5"
            >
              Zaměření a obsah fáze
            </label>
            <textarea
              id="phase-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="objemy vytrvalosti, silová příprava, kolečkové lyže..."
              className="trend-input w-full px-3 py-2 text-sm resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Zrušit
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-full text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] shadow-[var(--glow-active)]"
            >
              {initialPhase ? 'Uložit změny' : 'Přidat fázi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
