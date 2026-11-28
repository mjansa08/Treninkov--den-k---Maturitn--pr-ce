import React, { useState } from 'react';
import { HeartRateZonesConfig } from '../../types/auth';
import {
  DayRecord,
  IntensityZoneId,
  SportConfig,
  SportId,
} from '../../types/training';
import {
  formatMinutesToHours,
  getDaySportTotalMinutes,
  getDayTotalLoadMinutes,
  getDayZoneTotalMinutes,
  getWeekSportTotalMinutes,
  getWeekSportZoneTotalMinutes,
  getWeekTotalLoadMinutes,
  getWeekZoneTotalMinutes,
  INTENSITY_ZONES,
} from '../../config/trainingConfig';
import { getZoneHrLabel } from '../../utils/authStorage';

interface WeeklyMatrixColumnProps {
  days: DayRecord[];
  sports: SportConfig[];
  selectedDate: string;
  hrZones?: HeartRateZonesConfig;
  onSelectDay: (date: string) => void;
  onUpdateIndicator: (
    date: string,
    field: 'dz' | 'jz' | 'sick' | 'race',
    value: boolean | number
  ) => void;
  onUpdateRegeneration: (
    date: string,
    field: 'activeMinutes' | 'passiveMinutes',
    value: number
  ) => void;
  onUpdateSportZone: (
    date: string,
    sportId: SportId,
    zoneId: IntensityZoneId,
    minutes: number
  ) => void;
}

export const WeeklyMatrixColumn: React.FC<WeeklyMatrixColumnProps> = ({
  days,
  sports,
  selectedDate,
  hrZones,
  onSelectDay,
  onUpdateIndicator,
  onUpdateRegeneration,
  onUpdateSportZone,
}) => {
  const [collapsedSports, setCollapsedSports] = useState<Record<string, boolean>>({});
  const [showLoadZones, setShowLoadZones] = useState(true);
  const [tooltip, setTooltip] = useState<{
    title: string;
    description: string;
    top: number;
    left: number;
  } | null>(null);

  const toggleSportCollapse = (sportId: string) => {
    setCollapsedSports((prev) => ({ ...prev, [sportId]: !prev[sportId] }));
  };

  const handleHeaderDayClick = (date: string) => {
    onSelectDay(date);
    const el = document.getElementById(`day-card-${date}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const showHoverTooltip = (
    e: React.MouseEvent<HTMLElement>,
    title: string,
    description: string
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({
      title,
      description,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  const hideHoverTooltip = () => setTooltip(null);

  const totalWeekLoadMin = getWeekTotalLoadMinutes(days, sports);
  const totalDz = days.filter((d) => d.indicators.dz).length;
  const totalJz = days.reduce((s, d) => s + (Number(d.indicators.jz) || 0), 0);
  const totalSick = days.filter((d) => d.indicators.sick).length;
  const totalRace = days.filter((d) => d.indicators.race).length;

  const totalActiveRegen = days.reduce(
    (s, d) => s + (Number(d.regeneration.activeMinutes) || 0),
    0
  );
  const totalPassiveRegen = days.reduce(
    (s, d) => s + (Number(d.regeneration.passiveMinutes) || 0),
    0
  );

  return (
    <section className="flex flex-col pb-4 relative">
      {tooltip && (
        <div
          style={{ top: `${tooltip.top}px`, left: `${tooltip.left}px` }}
          className="bento-card fixed z-50 -translate-y-1/2 pointer-events-none max-w-[260px] px-3 py-2 text-xs"
        >
          <div className="font-medium text-[var(--text-primary)] mb-0.5">
            {tooltip.title}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] leading-snug">
            {tooltip.description}
          </div>
        </div>
      )}

      <div className="bento-panel overflow-x-auto xl:max-h-[calc(100vh-84px)] xl:overflow-y-auto">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-panel)]">
              <th className="py-3 px-4 text-left trend-section-label min-w-[164px] sticky top-0 left-0 z-30 bg-[var(--bg-panel)]">
                Ukazatel / Pásmo
              </th>
              {days.map((day) => {
                const isSel = day.date === selectedDate;
                return (
                  <th
                    key={day.date}
                    onClick={() => handleHeaderDayClick(day.date)}
                    className={`py-2.5 px-1.5 text-center cursor-pointer select-none min-w-[54px] sticky top-0 z-20 transition-colors ${
                      isSel
                        ? 'bg-[var(--bg-panel)] shadow-[inset_0_-2px_0_0_var(--accent)]'
                        : 'bg-[var(--bg-panel)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div
                      className={`text-xs leading-tight ${
                        isSel
                          ? 'font-semibold text-[var(--text-primary)]'
                          : 'font-medium text-[var(--text-secondary)]'
                      }`}
                    >
                      {day.dayShort}
                    </div>
                    <div
                      className={`text-[10px] font-mono mt-0.5 ${
                        isSel
                          ? 'text-[var(--accent)] font-medium'
                          : 'text-[var(--text-muted)] font-normal'
                      }`}
                    >
                      {day.dateShort}
                    </div>
                  </th>
                );
              })}
              <th className="py-3 px-4 text-right trend-section-label min-w-[76px] sticky top-0 z-20 bg-[var(--bg-panel)] border-l border-[var(--border-subtle)]">
                Celkem
              </th>
            </tr>
          </thead>

          <tbody>
            {/* SEKCE 1: OBECNÉ UKAZATELE */}
            <tr className="border-b border-[var(--border-table-grid)] bg-[var(--bg-section-row)]">
              <td
                colSpan={days.length + 2}
                className="py-1.5 px-4 trend-section-label"
              >
                Obecné ukazatele
              </td>
            </tr>

            <tr className="border-b border-[var(--border-table-grid)] hover:bg-[var(--bg-hover)]">
              <td
                onMouseEnter={(e) =>
                  showHoverTooltip(
                    e,
                    'DZ — Dny zatížení',
                    'Počet tréninkových dnů v týdnu, kdy proběhla tréninková jednotka.'
                  )
                }
                onMouseLeave={hideHoverTooltip}
                title="Dny zatížení — počet tréninkových dnů v týdnu"
                className="py-1.5 px-4 text-[13px] font-medium text-[var(--text-primary)] sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help"
              >
                DZ
              </td>
              {days.map((d) => {
                const isSel = d.date === selectedDate;
                return (
                  <td
                    key={d.date}
                    className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                      isSel ? 'bg-[var(--accent-column)]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateIndicator(d.date, 'dz', !d.indicators.dz)}
                      className={`w-6 h-6 mx-auto rounded-md flex items-center justify-center text-xs transition ${
                        d.indicators.dz
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                          : 'text-transparent hover:bg-[var(--bg-input-hover)] hover:text-[var(--text-muted)]'
                      }`}
                    >
                      ✓
                    </button>
                  </td>
                );
              })}
              <td className="py-1.5 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                {totalDz > 0 ? totalDz : ''}
              </td>
            </tr>

            <tr className="border-b border-[var(--border-table-grid)] hover:bg-[var(--bg-hover)]">
              <td
                onMouseEnter={(e) =>
                  showHoverTooltip(
                    e,
                    'JZ — Jednotky zatížení',
                    'Počet odtrénovaných tréninkových jednotek (fází) v daném dni.'
                  )
                }
                onMouseLeave={hideHoverTooltip}
                title="Jednotky zatížení — počet tréninkových fází za den"
                className="py-1.5 px-4 text-[13px] font-medium text-[var(--text-primary)] sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help"
              >
                JZ
              </td>
              {days.map((d) => {
                const isSel = d.date === selectedDate;
                const val = d.indicators.jz;
                return (
                  <td
                    key={d.date}
                    className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                      isSel ? 'bg-[var(--accent-column)]' : ''
                    }`}
                  >
                    <input
                      type="number"
                      min={0}
                      max={6}
                      value={val === 0 ? '' : val}
                      onChange={(e) =>
                        onUpdateIndicator(
                          d.date,
                          'jz',
                          Math.max(0, Math.min(6, Number(e.target.value) || 0))
                        )
                      }
                      className={`w-11 py-1 text-center font-mono text-[13px] rounded-md bg-transparent hover:bg-[var(--bg-input-hover)] focus:bg-[var(--bg-card)] focus:shadow-[var(--glow-focus)] focus:outline-none ${
                        val > 0
                          ? 'font-semibold text-[var(--text-primary)]'
                          : 'font-normal text-[var(--text-primary)]'
                      }`}
                    />
                  </td>
                );
              })}
              <td className="py-1.5 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                {totalJz > 0 ? totalJz : ''}
              </td>
            </tr>

            <tr className="border-b border-[var(--border-table-grid)] hover:bg-[var(--bg-hover)]">
              <td
                onMouseEnter={(e) =>
                  showHoverTooltip(
                    e,
                    'Nemoc / Zdravotní omezení',
                    'Evidence dne s nemocí, nachlazením nebo zraněním.'
                  )
                }
                onMouseLeave={hideHoverTooltip}
                title="Nemoc / zdravotní omezení"
                className="py-1.5 px-4 text-[13px] font-medium text-[var(--text-primary)] sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help"
              >
                Nemoc
              </td>
              {days.map((d) => {
                const isSel = d.date === selectedDate;
                return (
                  <td
                    key={d.date}
                    className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                      isSel ? 'bg-[var(--accent-column)]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateIndicator(d.date, 'sick', !d.indicators.sick)}
                      className={`w-6 h-6 mx-auto rounded-md flex items-center justify-center text-xs transition ${
                        d.indicators.sick
                          ? 'zone-pill-I4 font-semibold'
                          : 'text-transparent hover:bg-[var(--bg-input-hover)] hover:text-[var(--text-muted)]'
                      }`}
                    >
                      !
                    </button>
                  </td>
                );
              })}
              <td className="py-1.5 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--zone-i4)]">
                {totalSick > 0 ? totalSick : ''}
              </td>
            </tr>

            <tr className="border-b border-[var(--border-table-grid)] hover:bg-[var(--bg-hover)]">
              <td
                onMouseEnter={(e) =>
                  showHoverTooltip(
                    e,
                    'Závod / Kontrolní start',
                    'Den závodu, testování nebo kontrolního měřeného tréninku.'
                  )
                }
                onMouseLeave={hideHoverTooltip}
                title="Závod / kontrolní start"
                className="py-1.5 px-4 text-[13px] font-medium text-[var(--text-primary)] sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help"
              >
                Závod
              </td>
              {days.map((d) => {
                const isSel = d.date === selectedDate;
                return (
                  <td
                    key={d.date}
                    className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                      isSel ? 'bg-[var(--accent-column)]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateIndicator(d.date, 'race', !d.indicators.race)}
                      className={`w-6 h-6 mx-auto rounded-md flex items-center justify-center text-xs transition ${
                        d.indicators.race
                          ? 'zone-pill-I5plus font-semibold'
                          : 'text-transparent hover:bg-[var(--bg-input-hover)] hover:text-[var(--text-muted)]'
                      }`}
                    >
                      ✓
                    </button>
                  </td>
                );
              })}
              <td className="py-1.5 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--zone-i5p)]">
                {totalRace > 0 ? totalRace : ''}
              </td>
            </tr>

            {/* SEKCE 2: REGENERACE */}
            <tr className="border-b border-[var(--border-table-grid)] bg-[var(--bg-section-row)]">
              <td
                colSpan={days.length + 2}
                className="py-1.5 px-4 trend-section-label"
              >
                Regenerace (min)
              </td>
            </tr>

            <tr className="border-b border-[var(--border-table-grid)] hover:bg-[var(--bg-hover)]">
              <td
                onMouseEnter={(e) =>
                  showHoverTooltip(
                    e,
                    'Aktivní regenerace',
                    'Strečink, kompenzační cvičení, mobilita, válcování (v minutách).'
                  )
                }
                onMouseLeave={hideHoverTooltip}
                title="Aktivní regenerace — strečink, kompenzační cvičení, mobilita"
                className="py-1.5 px-4 text-[13px] font-medium text-[var(--text-primary)] sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help"
              >
                Aktivní
              </td>
              {days.map((d) => {
                const isSel = d.date === selectedDate;
                const val = d.regeneration.activeMinutes;
                return (
                  <td
                    key={d.date}
                    className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                      isSel ? 'bg-[var(--accent-column)]' : ''
                    }`}
                  >
                    <input
                      type="number"
                      min={0}
                      value={val === 0 ? '' : val}
                      onChange={(e) =>
                        onUpdateRegeneration(
                          d.date,
                          'activeMinutes',
                          Math.max(0, Number(e.target.value) || 0)
                        )
                      }
                      className={`w-12 py-1 text-center font-mono text-[13px] rounded-md bg-transparent hover:bg-[var(--bg-input-hover)] focus:bg-[var(--bg-card)] focus:shadow-[var(--glow-focus)] focus:outline-none ${
                        val > 0
                          ? 'font-semibold text-[var(--text-primary)]'
                          : 'font-normal text-[var(--text-primary)]'
                      }`}
                    />
                  </td>
                );
              })}
              <td className="py-1.5 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                {totalActiveRegen > 0 ? `${totalActiveRegen}m` : ''}
              </td>
            </tr>

            <tr className="border-b border-[var(--border-table-grid)] hover:bg-[var(--bg-hover)]">
              <td
                onMouseEnter={(e) =>
                  showHoverTooltip(
                    e,
                    'Pasivní regenerace',
                    'Sauna, masáž, fyzioterapie, vířivka, kryoterapie (v minutách).'
                  )
                }
                onMouseLeave={hideHoverTooltip}
                title="Pasivní regenerace — sauna, masáž, fyzioterapie"
                className="py-1.5 px-4 text-[13px] font-medium text-[var(--text-primary)] sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help"
              >
                Pasivní
              </td>
              {days.map((d) => {
                const isSel = d.date === selectedDate;
                const val = d.regeneration.passiveMinutes;
                return (
                  <td
                    key={d.date}
                    className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                      isSel ? 'bg-[var(--accent-column)]' : ''
                    }`}
                  >
                    <input
                      type="number"
                      min={0}
                      value={val === 0 ? '' : val}
                      onChange={(e) =>
                        onUpdateRegeneration(
                          d.date,
                          'passiveMinutes',
                          Math.max(0, Number(e.target.value) || 0)
                        )
                      }
                      className={`w-12 py-1 text-center font-mono text-[13px] rounded-md bg-transparent hover:bg-[var(--bg-input-hover)] focus:bg-[var(--bg-card)] focus:shadow-[var(--glow-focus)] focus:outline-none ${
                        val > 0
                          ? 'font-semibold text-[var(--text-primary)]'
                          : 'font-normal text-[var(--text-primary)]'
                      }`}
                    />
                  </td>
                );
              })}
              <td className="py-1.5 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                {totalPassiveRegen > 0 ? `${totalPassiveRegen}m` : ''}
              </td>
            </tr>

            {/* SEKCE 3: HODINY ZATÍŽENÍ */}
            <tr
              onClick={() => setShowLoadZones((prev) => !prev)}
              className="border-b border-[var(--border-table-grid)] bg-[var(--bg-section-row)] hover:bg-[var(--bg-hover)] cursor-pointer select-none"
            >
              <td className="py-2 px-4 sticky left-0 z-10 bg-[var(--bg-panel)]">
                <div className="flex items-center gap-2">
                  <svg
                    className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform ${
                      showLoadZones ? 'rotate-0' : '-rotate-90'
                    }`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                  <span className="trend-section-label !text-[var(--text-primary)] !font-semibold">
                    Hodiny zatížení
                  </span>
                </div>
              </td>
              {days.map((d) => {
                const dayMin = getDayTotalLoadMinutes(d, sports);
                const isSel = d.date === selectedDate;
                return (
                  <td
                    key={d.date}
                    className={`py-2 px-1 text-center font-mono text-xs font-semibold border-l border-[var(--border-table-grid)] text-[var(--text-primary)] ${
                      isSel ? 'bg-[var(--accent-column)]' : ''
                    }`}
                  >
                    {dayMin > 0 ? formatMinutesToHours(dayMin, false) : ''}
                  </td>
                );
              })}
              <td className="py-2 px-4 text-right font-mono font-semibold text-xs border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                {totalWeekLoadMin > 0 ? formatMinutesToHours(totalWeekLoadMin) : ''}
              </td>
            </tr>

            {showLoadZones &&
              INTENSITY_ZONES.map((zone) => {
                const weekZoneMin = getWeekZoneTotalMinutes(days, zone.id, sports);
                const customHrLabel = getZoneHrLabel(
                  zone.id,
                  hrZones,
                  zone.hrRangeLabel
                );
                const zoneTooltipDesc = zone.description.replace(
                  /\([^)]*TF\)/,
                  `(${customHrLabel})`
                );

                return (
                  <tr
                    key={`total-${zone.id}`}
                    className="border-b border-[var(--border-table-grid)] hover:bg-[var(--bg-hover)] animate-collapse-in"
                  >
                    <td
                      onMouseEnter={(e) =>
                        showHoverTooltip(
                          e,
                          `${zone.label} — ${zone.name}`,
                          zoneTooltipDesc
                        )
                      }
                      onMouseLeave={hideHoverTooltip}
                      title={`${zone.label} — ${zone.name}: ${zoneTooltipDesc}`}
                      className="py-2 px-4 sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help min-w-[164px]"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`font-mono font-semibold text-[11px] px-2 py-0.5 rounded-md w-10 text-center shrink-0 ${zone.badgeClass}`}
                        >
                          {zone.label}
                        </span>
                        <span className="text-[13px] font-medium text-[var(--text-secondary)] whitespace-nowrap">
                          {zone.shortDesc}
                        </span>
                      </div>
                    </td>
                    {days.map((d) => {
                      const val = getDayZoneTotalMinutes(d, zone.id, sports);
                      const isSel = d.date === selectedDate;
                      return (
                        <td
                          key={d.date}
                          className={`py-2 px-1 text-center font-mono text-[13px] font-medium text-[var(--text-primary)] border-l border-[var(--border-table-grid)] ${
                            isSel ? 'bg-[var(--accent-column)]' : ''
                          }`}
                        >
                          {val > 0 ? val : ''}
                        </td>
                      );
                    })}
                    <td className="py-2 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                      {weekZoneMin > 0 ? `${weekZoneMin}m` : ''}
                    </td>
                  </tr>
                );
              })}

            {/* SEKCE 4: JEDNOTLIVÉ SPORTY */}
            {sports.map((sport) => {
              const isCollapsed = !!collapsedSports[sport.id];
              const weekSportTotal = getWeekSportTotalMinutes(days, sport.id);

              return (
                <React.Fragment key={sport.id}>
                  <tr
                    onClick={() => toggleSportCollapse(sport.id)}
                    className="border-b border-[var(--border-table-grid)] bg-[var(--bg-section-row)] hover:bg-[var(--bg-hover)] cursor-pointer select-none"
                  >
                    <td className="py-2 px-4 sticky left-0 z-10 bg-[var(--bg-panel)]">
                      <div className="flex items-center gap-2">
                        <svg
                          className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform ${
                            isCollapsed ? '-rotate-90' : 'rotate-0'
                          }`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                        <span className="trend-section-label !text-[var(--text-primary)] !font-semibold">
                          {sport.name}
                        </span>
                      </div>
                    </td>
                    {days.map((d) => {
                      const daySportMin = getDaySportTotalMinutes(d, sport.id);
                      const isSel = d.date === selectedDate;
                      return (
                        <td
                          key={d.date}
                          className={`py-2 px-1 text-center font-mono text-xs font-medium text-[var(--text-secondary)] border-l border-[var(--border-table-grid)] ${
                            isSel ? 'bg-[var(--accent-column)]' : ''
                          }`}
                        >
                          {daySportMin > 0 ? `${daySportMin}m` : ''}
                        </td>
                      );
                    })}
                    <td className="py-2 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                      {weekSportTotal > 0 ? formatMinutesToHours(weekSportTotal) : ''}
                    </td>
                  </tr>

                  {!isCollapsed &&
                    INTENSITY_ZONES.map((zone) => {
                      const weekSportZoneMin = getWeekSportZoneTotalMinutes(
                        days,
                        sport.id,
                        zone.id
                      );
                      const customHrLabel = getZoneHrLabel(
                        zone.id,
                        hrZones,
                        zone.hrRangeLabel
                      );
                      const zoneTooltipDesc = zone.description.replace(
                        /\([^)]*TF\)/,
                        `(${customHrLabel})`
                      );

                      return (
                        <tr
                          key={`${sport.id}-${zone.id}`}
                          className="border-b border-[var(--border-table-grid)] last:border-b-0 hover:bg-[var(--bg-hover)] animate-collapse-in"
                        >
                          <td
                            onMouseEnter={(e) =>
                              showHoverTooltip(
                                e,
                                `${zone.label} — ${zone.name}`,
                                zoneTooltipDesc
                              )
                            }
                            onMouseLeave={hideHoverTooltip}
                            title={`${zone.label} — ${zone.name}: ${zoneTooltipDesc}`}
                            className="py-1.5 px-4 sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help min-w-[164px]"
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md w-10 text-center shrink-0 ${zone.badgeClass}`}
                              >
                                {zone.label}
                              </span>
                              <span className="text-[13px] font-medium text-[var(--text-secondary)] whitespace-nowrap">
                                {zone.shortDesc}
                              </span>
                            </div>
                          </td>
                          {days.map((d) => {
                            const cellVal = d.sportsZones[sport.id]?.[zone.id] ?? 0;
                            const isSel = d.date === selectedDate;
                            return (
                              <td
                                key={d.date}
                                className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                                  isSel ? 'bg-[var(--accent-column)]' : ''
                                }`}
                              >
                                <input
                                  type="number"
                                  min={0}
                                  value={cellVal === 0 ? '' : cellVal}
                                  onChange={(e) =>
                                    onUpdateSportZone(
                                      d.date,
                                      sport.id,
                                      zone.id,
                                      Math.max(0, Number(e.target.value) || 0)
                                    )
                                  }
                                  className={`w-12 py-1 text-center font-mono text-[13px] rounded-md bg-transparent hover:bg-[var(--bg-input-hover)] focus:bg-[var(--bg-card)] focus:shadow-[var(--glow-focus)] focus:outline-none ${
                                    cellVal > 0
                                      ? 'font-semibold text-[var(--text-primary)]'
                                      : 'font-normal text-[var(--text-primary)]'
                                  }`}
                                />
                              </td>
                            );
                          })}
                          <td className="py-1.5 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                            {weekSportZoneMin > 0 ? `${weekSportZoneMin}m` : ''}
                          </td>
                        </tr>
                      );
                    })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
