import React, { useState } from 'react';
import { HeartRateZonesConfig } from '../../types/auth';
import {
  DayRecord,
  IntensityZoneId,
  SportConfig,
  SportId,
  SsiZoneId,
  VnCategoryId,
} from '../../types/training';
import {
  formatMinutesToHours,
  getDayDryShootingTotal,
  getDaySportTotalMinutes,
  getDaySsiTotal,
  getDayTotalLoadMinutes,
  getDayVnTotal,
  getDayZoneTotalMinutes,
  getWeekSportTotalMinutes,
  getWeekSportZoneTotalMinutes,
  getWeekTotalLoadMinutes,
  getWeekZoneTotalMinutes,
  INTENSITY_ZONES,
  SSI_ZONE_IDS,
  VN_CATEGORIES,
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
  onUpdateDryShooting: (
    date: string,
    field: 'proneMinutes' | 'standingMinutes',
    minutes: number
  ) => void;
  onUpdateSsiZone: (
    date: string,
    zoneId: SsiZoneId,
    minutes: number
  ) => void;
  onUpdateVnShots: (
    date: string,
    categoryId: VnCategoryId,
    shots: number
  ) => void;
  onUpdateNtValue: (date: string, value: number) => void;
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
  onUpdateDryShooting,
  onUpdateSsiZone,
  onUpdateVnShots,
  onUpdateNtValue,
}) => {
  const [collapsedSports, setCollapsedSports] = useState<Record<string, boolean>>({
    bike: true,
    rollerski: true,
    ski: true,
    swim: true,
    other: true,
  });
  const [showLoadZones, setShowLoadZones] = useState(true);
  const [showDryShooting, setShowDryShooting] = useState(true);
  const [showSsi, setShowSsi] = useState(true);
  const [showVn, setShowVn] = useState(true);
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

  const totalDryProne = days.reduce(
    (s, d) => s + (Number(d.dryShooting?.proneMinutes) || 0),
    0
  );
  const totalDryStanding = days.reduce(
    (s, d) => s + (Number(d.dryShooting?.standingMinutes) || 0),
    0
  );
  const totalWeekDryMin = totalDryProne + totalDryStanding;

  const totalWeekSsiMin = days.reduce((s, d) => s + getDaySsiTotal(d), 0);
  const totalWeekVnShots = days.reduce((s, d) => s + getDayVnTotal(d), 0);
  const totalWeekNt = days.reduce((s, d) => s + (Number(d.ntValue) || 0), 0);

  const ssiZonesConfig = INTENSITY_ZONES.filter((z) =>
    (SSI_ZONE_IDS as string[]).includes(z.id)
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

            {/* SEKCE 5: SUCHÁ STŘELBA (LEŽKA / STOJKA) */}
            <tr
              onClick={() => setShowDryShooting((prev) => !prev)}
              className="border-b border-[var(--border-table-grid)] bg-[var(--bg-section-row)] hover:bg-[var(--bg-hover)] cursor-pointer select-none"
            >
              <td
                onMouseEnter={(e) =>
                  showHoverTooltip(
                    e,
                    'Suchá střelba',
                    'Suchý střelecký trénink bez ostrých nábojů rozdělený na ležku a stojku (v minutách).'
                  )
                }
                onMouseLeave={hideHoverTooltip}
                className="py-2 px-4 sticky left-0 z-10 bg-[var(--bg-panel)]"
              >
                <div className="flex items-center gap-2">
                  <svg
                    className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform ${
                      showDryShooting ? 'rotate-0' : '-rotate-90'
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
                    Suchá střelba
                  </span>
                </div>
              </td>
              {days.map((d) => {
                const dayDryMin = getDayDryShootingTotal(d);
                const isSel = d.date === selectedDate;
                return (
                  <td
                    key={`dry-head-${d.date}`}
                    className={`py-2 px-1 text-center font-mono text-xs font-medium text-[var(--text-secondary)] border-l border-[var(--border-table-grid)] ${
                      isSel ? 'bg-[var(--accent-column)]' : ''
                    }`}
                  >
                    {dayDryMin > 0 ? `${dayDryMin}m` : ''}
                  </td>
                );
              })}
              <td className="py-2 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                {totalWeekDryMin > 0 ? formatMinutesToHours(totalWeekDryMin) : ''}
              </td>
            </tr>

            {showDryShooting && (
              <>
                <tr className="border-b border-[var(--border-table-grid)] hover:bg-[var(--bg-hover)] animate-collapse-in">
                  <td
                    onMouseEnter={(e) =>
                      showHoverTooltip(
                        e,
                        'Suchá střelba — Ležka',
                        'Nácvik polohy vleže, míření, práce s dechem a spouštění bez nábojů (min).'
                      )
                    }
                    onMouseLeave={hideHoverTooltip}
                    title="Suchá střelba vleže (min)"
                    className="py-1.5 px-4 text-[13px] font-medium text-[var(--text-primary)] sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md w-10 text-center shrink-0 bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                        L
                      </span>
                      <span className="text-[13px] font-medium text-[var(--text-secondary)] whitespace-nowrap">
                        Ležka
                      </span>
                    </div>
                  </td>
                  {days.map((d) => {
                    const val = Number(d.dryShooting?.proneMinutes) || 0;
                    const isSel = d.date === selectedDate;
                    return (
                      <td
                        key={`dry-prone-${d.date}`}
                        className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                          isSel ? 'bg-[var(--accent-column)]' : ''
                        }`}
                      >
                        <input
                          type="number"
                          min={0}
                          value={val === 0 ? '' : val}
                          onChange={(e) =>
                            onUpdateDryShooting(
                              d.date,
                              'proneMinutes',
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
                    {totalDryProne > 0 ? `${totalDryProne}m` : ''}
                  </td>
                </tr>

                <tr className="border-b border-[var(--border-table-grid)] hover:bg-[var(--bg-hover)] animate-collapse-in">
                  <td
                    onMouseEnter={(e) =>
                      showHoverTooltip(
                        e,
                        'Suchá střelba — Stojka',
                        'Nácvik stability vstoje, spouštění a rytmu střelby bez nábojů (min).'
                      )
                    }
                    onMouseLeave={hideHoverTooltip}
                    title="Suchá střelba vstoje (min)"
                    className="py-1.5 px-4 text-[13px] font-medium text-[var(--text-primary)] sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md w-10 text-center shrink-0 bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                        S
                      </span>
                      <span className="text-[13px] font-medium text-[var(--text-secondary)] whitespace-nowrap">
                        Stojka
                      </span>
                    </div>
                  </td>
                  {days.map((d) => {
                    const val = Number(d.dryShooting?.standingMinutes) || 0;
                    const isSel = d.date === selectedDate;
                    return (
                      <td
                        key={`dry-stand-${d.date}`}
                        className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                          isSel ? 'bg-[var(--accent-column)]' : ''
                        }`}
                      >
                        <input
                          type="number"
                          min={0}
                          value={val === 0 ? '' : val}
                          onChange={(e) =>
                            onUpdateDryShooting(
                              d.date,
                              'standingMinutes',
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
                    {totalDryStanding > 0 ? `${totalDryStanding}m` : ''}
                  </td>
                </tr>
              </>
            )}

            {/* SEKCE 6: SSI */}
            <tr
              onClick={() => setShowSsi((prev) => !prev)}
              className="border-b border-[var(--border-table-grid)] bg-[var(--bg-section-row)] hover:bg-[var(--bg-hover)] cursor-pointer select-none"
            >
              <td
                onMouseEnter={(e) =>
                  showHoverTooltip(
                    e,
                    'SSI — Speciální síla',
                    'Speciální silová příprava (soupaže, imitace, ercolina, specifické posilování) podle intenzit I1–I5 (min).'
                  )
                }
                onMouseLeave={hideHoverTooltip}
                className="py-2 px-4 sticky left-0 z-10 bg-[var(--bg-panel)]"
              >
                <div className="flex items-center gap-2">
                  <svg
                    className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform ${
                      showSsi ? 'rotate-0' : '-rotate-90'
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
                    SSI
                  </span>
                </div>
              </td>
              {days.map((d) => {
                const daySsiMin = getDaySsiTotal(d);
                const isSel = d.date === selectedDate;
                return (
                  <td
                    key={`ssi-head-${d.date}`}
                    className={`py-2 px-1 text-center font-mono text-xs font-medium text-[var(--text-secondary)] border-l border-[var(--border-table-grid)] ${
                      isSel ? 'bg-[var(--accent-column)]' : ''
                    }`}
                  >
                    {daySsiMin > 0 ? `${daySsiMin}m` : ''}
                  </td>
                );
              })}
              <td className="py-2 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                {totalWeekSsiMin > 0 ? formatMinutesToHours(totalWeekSsiMin) : ''}
              </td>
            </tr>

            {showSsi &&
              ssiZonesConfig.map((zone) => {
                const ssiId = zone.id as SsiZoneId;
                const weekSsiZoneMin = days.reduce(
                  (s, d) => s + (Number(d.ssiZones?.[ssiId]) || 0),
                  0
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
                    key={`ssi-${ssiId}`}
                    className="border-b border-[var(--border-table-grid)] hover:bg-[var(--bg-hover)] animate-collapse-in"
                  >
                    <td
                      onMouseEnter={(e) =>
                        showHoverTooltip(
                          e,
                          `SSI · ${zone.label} — ${zone.name}`,
                          zoneTooltipDesc
                        )
                      }
                      onMouseLeave={hideHoverTooltip}
                      title={`SSI · ${zone.label} — ${zone.name}: ${zoneTooltipDesc}`}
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
                      const val = Number(d.ssiZones?.[ssiId]) || 0;
                      const isSel = d.date === selectedDate;
                      return (
                        <td
                          key={`ssi-${ssiId}-${d.date}`}
                          className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                            isSel ? 'bg-[var(--accent-column)]' : ''
                          }`}
                        >
                          <input
                            type="number"
                            min={0}
                            value={val === 0 ? '' : val}
                            onChange={(e) =>
                              onUpdateSsiZone(
                                d.date,
                                ssiId,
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
                      {weekSsiZoneMin > 0 ? `${weekSsiZoneMin}m` : ''}
                    </td>
                  </tr>
                );
              })}

            {/* SEKCE 7: VN (VYSTŘELENÉ NÁBOJE) */}
            <tr
              onClick={() => setShowVn((prev) => !prev)}
              className="border-b border-[var(--border-table-grid)] bg-[var(--bg-section-row)] hover:bg-[var(--bg-hover)] cursor-pointer select-none"
            >
              <td
                onMouseEnter={(e) =>
                  showHoverTooltip(
                    e,
                    'VN — Vystřelené náboje',
                    'Celkový počet vystřelených nábojů rozdělený podle zatížení (klid, I1+I2, I3, I4+I5).'
                  )
                }
                onMouseLeave={hideHoverTooltip}
                className="py-2 px-4 sticky left-0 z-10 bg-[var(--bg-panel)]"
              >
                <div className="flex items-center gap-2">
                  <svg
                    className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform ${
                      showVn ? 'rotate-0' : '-rotate-90'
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
                    VN
                  </span>
                </div>
              </td>
              {days.map((d) => {
                const dayVn = getDayVnTotal(d);
                const isSel = d.date === selectedDate;
                return (
                  <td
                    key={`vn-head-${d.date}`}
                    className={`py-2 px-1 text-center font-mono text-xs font-medium text-[var(--text-secondary)] border-l border-[var(--border-table-grid)] ${
                      isSel ? 'bg-[var(--accent-column)]' : ''
                    }`}
                  >
                    {dayVn > 0 ? dayVn : ''}
                  </td>
                );
              })}
              <td className="py-2 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                {totalWeekVnShots > 0 ? totalWeekVnShots : ''}
              </td>
            </tr>

            {showVn &&
              VN_CATEGORIES.map((cat) => {
                const weekCatTotal = days.reduce(
                  (s, d) => s + (Number(d.vnShots?.[cat.id]) || 0),
                  0
                );

                return (
                  <tr
                    key={`vn-${cat.id}`}
                    className="border-b border-[var(--border-table-grid)] hover:bg-[var(--bg-hover)] animate-collapse-in"
                  >
                    <td
                      onMouseEnter={(e) =>
                        showHoverTooltip(
                          e,
                          `VN · ${cat.name}`,
                          cat.description
                        )
                      }
                      onMouseLeave={hideHoverTooltip}
                      title={`VN · ${cat.name}: ${cat.description}`}
                      className="py-1.5 px-4 sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help min-w-[164px]"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md min-w-[48px] text-center shrink-0 ${cat.badgeClass}`}
                        >
                          {cat.label}
                        </span>
                        <span className="text-[13px] font-medium text-[var(--text-secondary)] whitespace-nowrap">
                          {cat.shortDesc}
                        </span>
                      </div>
                    </td>
                    {days.map((d) => {
                      const val = Number(d.vnShots?.[cat.id]) || 0;
                      const isSel = d.date === selectedDate;
                      return (
                        <td
                          key={`vn-${cat.id}-${d.date}`}
                          className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                            isSel ? 'bg-[var(--accent-column)]' : ''
                          }`}
                        >
                          <input
                            type="number"
                            min={0}
                            value={val === 0 ? '' : val}
                            onChange={(e) =>
                              onUpdateVnShots(
                                d.date,
                                cat.id,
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
                      {weekCatTotal > 0 ? weekCatTotal : ''}
                    </td>
                  </tr>
                );
              })}

            {/* SEKCE 8: NT (NÁCVIK TECHNIKY V MINUTÁCH) */}
            <tr className="border-b-0 bg-[var(--bg-section-row)] hover:bg-[var(--bg-hover)]">
              <td
                onMouseEnter={(e) =>
                  showHoverTooltip(
                    e,
                    'NT — Nácvik techniky',
                    'Nácvik běžecké, lyžařské nebo střelecké techniky (v minutách).'
                  )
                }
                onMouseLeave={hideHoverTooltip}
                title="NT — Nácvik techniky (v minutách)"
                className="py-2 px-4 text-[13px] font-semibold text-[var(--text-primary)] sticky left-0 z-10 bg-[var(--bg-panel)] cursor-help"
              >
                <div className="flex items-center gap-2">
                  <span className="trend-section-label !text-[var(--text-primary)] !font-semibold">
                    NT
                  </span>
                  <span className="text-[11px] font-normal text-[var(--text-muted)]">
                    (min)
                  </span>
                </div>
              </td>
              {days.map((d) => {
                const val = Number(d.ntValue) || 0;
                const isSel = d.date === selectedDate;
                return (
                  <td
                    key={`nt-${d.date}`}
                    className={`p-0.5 text-center border-l border-[var(--border-table-grid)] ${
                      isSel ? 'bg-[var(--accent-column)]' : ''
                    }`}
                  >
                    <input
                      type="number"
                      min={0}
                      value={val === 0 ? '' : val}
                      onChange={(e) =>
                        onUpdateNtValue(
                          d.date,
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
              <td className="py-2 px-4 text-right font-mono text-xs font-semibold border-l border-[var(--border-subtle)] bg-[var(--bg-celkem)] text-[var(--text-primary)]">
                {totalWeekNt > 0 ? `${totalWeekNt}m` : ''}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
};
