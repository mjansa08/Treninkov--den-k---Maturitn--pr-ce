import React from 'react';
import { SporttesterActivity } from '../../types/training';
import { formatMinutesToHours } from '../../config/trainingConfig';

interface SporttesterWidgetProps {
  activities: SporttesterActivity[];
  onSimulateImport: () => void;
}

const HeartRateSparkline: React.FC<{ series: number[]; id: string }> = ({ series, id }) => {
  if (!series || series.length < 2) return null;

  const width = 320;
  const height = 42;
  const padX = 2;
  const padY = 4;

  const minHr = Math.min(...series, 105);
  const maxHr = Math.max(...series, 190);
  const range = Math.max(maxHr - minHr, 20);

  const points = series.map((val, idx) => {
    const x = padX + (idx / (series.length - 1)) * (width - padX * 2);
    const y = height - padY - ((val - minHr) / range) * (height - padY * 2);
    return { x, y, val };
  });

  const polylinePoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `M ${points[0].x.toFixed(1)},${height} L ${points
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' L ')} L ${points[points.length - 1].x.toFixed(1)},${height} Z`;

  const anpY = height - padY - ((172 - minHr) / range) * (height - padY * 2);

  return (
    <div className="pt-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-10 overflow-visible"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={`hr-grad-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {anpY > 4 && anpY < height - 4 && (
          <line
            x1={padX}
            y1={anpY}
            x2={width - padX}
            y2={anpY}
            stroke="#a1a1aa"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.6"
          />
        )}

        <path d={areaPath} fill={`url(#hr-grad-${id})`} />

        <polyline
          fill="none"
          stroke="#f43f5e"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />
      </svg>
    </div>
  );
};

export const SporttesterWidget: React.FC<SporttesterWidgetProps> = ({
  activities,
  onSimulateImport,
}) => {
  return (
    <div className="pt-4 border-t border-zinc-200/80 dark:border-zinc-800">
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
          Aktivity ze sporttesteru ({activities.length})
        </span>
        <button
          type="button"
          onClick={onSimulateImport}
          className="text-xs font-bold text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 transition"
        >
          + Importovat aktivitu
        </button>
      </div>

      {activities.length === 0 ? (
        <div className="py-3 px-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-900/50 text-xs font-semibold text-zinc-400 dark:text-zinc-500">
          Žádná připojená aktivita ze sporttesteru.
        </div>
      ) : (
        <div className="space-y-2.5">
          {activities.map((act) => (
            <div
              key={act.id}
              className="rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800 px-3.5 py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
                    {act.sportLabel}
                  </span>
                  <span className="text-sm font-bold text-zinc-900 dark:text-white">
                    {act.title}
                  </span>
                </div>
                <span className="text-xs font-bold text-zinc-500 font-mono">
                  {act.device} · {act.startTime}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm font-mono text-zinc-700 dark:text-zinc-300">
                <div>
                  <span className="text-zinc-500 font-sans text-xs font-bold mr-1.5">Čas:</span>
                  <strong className="font-extrabold text-zinc-900 dark:text-white">
                    {formatMinutesToHours(act.durationMinutes)}
                  </strong>
                </div>
                <div>
                  <span className="text-zinc-500 font-sans text-xs font-bold mr-1.5">Vzdálenost:</span>
                  <strong className="font-extrabold text-zinc-900 dark:text-white">
                    {act.distanceKm.toFixed(1)} km
                  </strong>
                </div>
                <div>
                  <span className="text-zinc-500 font-sans text-xs font-bold mr-1.5">TF:</span>
                  <strong className="font-extrabold text-rose-600 dark:text-rose-400">
                    {act.avgHr}
                  </strong>
                  <span className="text-zinc-500 text-xs font-bold"> / {act.maxHr} bpm</span>
                </div>
                {act.elevationGainM !== undefined && (
                  <div>
                    <span className="text-zinc-500 font-sans text-xs font-bold mr-1.5">Převýšení:</span>
                    <strong className="font-extrabold">{act.elevationGainM} m</strong>
                  </div>
                )}
              </div>

              <HeartRateSparkline series={act.hrSeries} id={act.id} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
