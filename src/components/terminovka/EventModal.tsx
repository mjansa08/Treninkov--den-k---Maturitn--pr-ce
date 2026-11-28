import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  AGE_CATEGORY_LABELS,
  AgeCategory,
  CalendarEvent,
  EVENT_TYPE_LABELS,
  EventType,
} from '../../types/terminovka';

interface EventModalProps {
  isOpen: boolean;
  initialEvent?: CalendarEvent | null;
  defaultStartDate?: string;
  onClose: () => void;
  onSave: (event: Omit<CalendarEvent, 'id'>, existingId?: string) => void;
}

const EVENT_TYPES: EventType[] = ['zavod', 'soustredeni', 'test', 'odpocinek'];
const AGE_CATEGORIES: AgeCategory[] = ['zaci', 'dorost', 'juniori', 'dospeli'];

export const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  initialEvent,
  defaultStartDate,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [type, setType] = useState<EventType>('zavod');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [location, setLocation] = useState('');
  const [categories, setCategories] = useState<AgeCategory[]>(['dorost', 'juniori']);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialEvent) {
      setTitle(initialEvent.title);
      setType(initialEvent.type);
      setStartDate(initialEvent.startDate);
      setEndDate(initialEvent.endDate);
      setLocation(initialEvent.location);
      setCategories(initialEvent.categories);
      setNote(initialEvent.note);
    } else {
      const fallbackDate =
        defaultStartDate ||
        (() => {
          const d = new Date();
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
            d.getDate()
          ).padStart(2, '0')}`;
        })();
      setTitle('');
      setType('zavod');
      setStartDate(fallbackDate);
      setEndDate(fallbackDate);
      setLocation('');
      setCategories(['zaci', 'dorost', 'juniori', 'dospeli']);
      setNote('');
    }
    setError('');
  }, [isOpen, initialEvent, defaultStartDate]);

  if (!isOpen) return null;

  const toggleCategory = (cat: AgeCategory) => {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Zadejte název akce.');
      return;
    }
    if (!startDate || !endDate) {
      setError('Vyplňte datum od i datum do.');
      return;
    }
    if (endDate < startDate) {
      setError('Datum konce akce nesmí být dříve než datum začátku.');
      return;
    }
    if (categories.length === 0) {
      setError('Vyberte alespoň jednu věkovou kategorii.');
      return;
    }

    onSave(
      {
        title: title.trim(),
        type,
        startDate,
        endDate,
        location: location.trim(),
        categories,
        note: note.trim(),
      },
      initialEvent?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[4px] p-4 animate-trend-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
    >
      <div className="bento-card w-full max-w-lg max-h-[90vh] overflow-y-auto animate-trend-modal">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <h2
            id="event-modal-title"
            className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
          >
            {initialEvent ? 'Upravit akci' : 'Nová akce v termínovce'}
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
              htmlFor="event-title"
              className="block trend-section-label mb-1.5"
            >
              Název akce *
            </label>
            <input
              id="event-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="např. Český pohár – sprint a stíhačka"
              className="trend-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="event-type"
                className="block trend-section-label mb-1.5"
              >
                Typ akce *
              </label>
              <select
                id="event-type"
                value={type}
                onChange={(e) => setType(e.target.value as EventType)}
                className="trend-input w-full px-3 py-2 text-sm"
              >
                {EVENT_TYPES.map((t) => (
                  <option key={t} value={t} className="bg-[var(--bg-card)] text-[var(--text-primary)]">
                    {EVENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="event-location"
                className="block trend-section-label mb-1.5"
              >
                Místo konání
              </label>
              <input
                id="event-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="např. Nové Město na Moravě"
                className="trend-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="event-start"
                className="block trend-section-label mb-1.5"
              >
                Datum od *
              </label>
              <input
                id="event-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (!endDate || endDate < val) {
                    setEndDate(val);
                  }
                }}
                className="trend-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="event-end"
                className="block trend-section-label mb-1.5"
              >
                Datum do *
              </label>
              <input
                id="event-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="trend-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <span className="block trend-section-label mb-1.5">
              Věkové kategorie *
            </span>
            <div className="flex flex-wrap gap-1.5">
              {AGE_CATEGORIES.map((cat) => {
                const active = categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`px-3 py-1.5 rounded-full border text-xs font-medium ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border-[var(--accent-border)] shadow-[var(--glow-active)]'
                        : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-transparent hover:bg-[var(--bg-input-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {AGE_CATEGORY_LABELS[cat]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="event-note"
              className="block trend-section-label mb-1.5"
            >
              Poznámka
            </label>
            <textarea
              id="event-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="ubytování, doprava, zaměření tréninku..."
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
              {initialEvent ? 'Uložit změny' : 'Přidat akci'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
