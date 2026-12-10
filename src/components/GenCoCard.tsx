import { ArrowDownRight, ArrowUpRight, Download, Maximize2, Pin, PinOff } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { GenCoProfile } from '../types/fuel';
import {
  computeAvgMape,
  exportGenCoToCsv,
  fmtNum,
  fmtPct,
  getFirstByStatus,
  getLatestByStatus,
  getLatestValid,
} from '../utils/formatters';

interface GenCoCardProps {
  genco: GenCoProfile;
  selectedSubUnitId: string;
  onSelectSubUnit: (subUnitId: string) => void;
  isPinned: boolean;
  onTogglePin: () => void;
  onOpenDrillDown: (subUnitId: string) => void;
}

const PORTFOLIO_COLORS: Record<GenCoProfile['portfolio'], string> = {
  'MThermal Coal': 'bg-teal-50 text-teal-800 border-teal-200',
  'MGEN RES': 'bg-blue-50 text-blue-800 border-blue-200',
  'Liquid Fuel': 'bg-amber-50 text-amber-800 border-amber-200',
  'Distribution PPA': 'bg-purple-50 text-purple-800 border-purple-200',
};

export function GenCoCard({
  genco,
  selectedSubUnitId,
  onSelectSubUnit,
  isPinned,
  onTogglePin,
  onOpenDrillDown,
}: GenCoCardProps) {
  const activeSub =
    genco.subUnits.find((s) => s.id === selectedSubUnitId) ?? genco.subUnits[0];

  const validPoints = activeSub.series.filter((p) => p.value !== null && p.dateKey >= '2025-12');
  const latestActual = getLatestByStatus(activeSub.series, ['Actual']);
  const latestEstimate = getLatestByStatus(activeSub.series, ['Estimate']);
  const nextForecast = getFirstByStatus(activeSub.series, ['Forecast']);
  const latestAny = getLatestValid(activeSub.series);

  const headlinePoint = latestEstimate ?? latestAny;
  const compareBase =
    latestEstimate && latestActual
      ? latestActual
      : validPoints.length >= 2
      ? validPoints[validPoints.length - 2]
      : undefined;

  const deltaPct =
    headlinePoint?.value && compareBase?.value
      ? ((headlinePoint.value - compareBase.value) / compareBase.value) * 100
      : null;

  const activeAccuracy = activeSub.accuracySeries ?? genco.accuracySeries;
  const mapeStats = computeAvgMape(activeAccuracy);
  const mapeWithinBench =
    mapeStats.avgMape !== null &&
    mapeStats.benchmark !== null &&
    mapeStats.avgMape <= mapeStats.benchmark;

  const latestNfr = getLatestValid(activeSub.nfrSeries ?? genco.nfrSeries ?? []);

  // Build chart data with separate actual & projection lines for crisp visual distinction
  const chartData = validPoints.map((pt, idx) => {
    const isProjected = pt.status !== 'Actual';
    const nextPt = validPoints[idx + 1];
    const bridgePoint = !isProjected && nextPt && nextPt.status !== 'Actual';
    return {
      label: pt.label,
      status: pt.status,
      actual: !isProjected ? pt.value : null,
      projected: isProjected || bridgePoint ? pt.value : null,
    };
  });

  return (
    <article
      className={`bg-white rounded-xl border transition-all duration-150 flex flex-col justify-between shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:shadow-[0_6px_20px_rgba(0,0,0,0.06)] ${
        isPinned ? 'border-[#0F766E] ring-1 ring-[#0F766E]/25' : 'border-[#E2DFD7] hover:border-[#C5C0B4]'
      }`}
    >
      <div className="p-4 pb-3">
        {/* Top Row: Name + Portfolio Tag + Pin */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-[#14171A] tracking-tight">{genco.name}</h3>
              <span
                className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${PORTFOLIO_COLORS[genco.portfolio]}`}
              >
                {genco.portfolio}
              </span>
            </div>
            <p className="text-[11px] text-[#6B7280] mt-0.5 line-clamp-1">{genco.fullName}</p>
          </div>

          <button
            type="button"
            onClick={onTogglePin}
            title={isPinned ? 'Unpin from comparison' : 'Pin to comparison chart'}
            className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
              isPinned
                ? 'bg-[#0F766E] text-white border-[#0F766E]'
                : 'bg-[#F9F8F5] text-[#5C6470] border-[#E2DFD7] hover:bg-[#EFECE4]'
            }`}
          >
            {isPinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Interactive Sub-unit / Contract Selector Pills */}
        {genco.subUnits.length > 1 && (
          <div className="flex flex-wrap gap-1 mb-3">
            {genco.subUnits.map((sub) => {
              const active = sub.id === activeSub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSelectSubUnit(sub.id)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#14171A] text-white'
                      : 'bg-[#F3F1EB] text-[#4B5563] hover:bg-[#E7E4DA]'
                  }`}
                >
                  {sub.label.replace(`${genco.name} `, '').replace('MGEN RES ', '').replace('PPC ', '').replace('MORE ', '')}
                </button>
              );
            })}
          </div>
        )}

        {/* Headline Metric + Delta */}
        <div className="flex items-end justify-between gap-2 py-2 border-y border-[#F0EEE8]">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#6B7280] font-medium">
              {headlinePoint ? `${headlinePoint.label} (${headlinePoint.status})` : 'Latest Rate'}
            </div>
            <div className="text-2xl font-bold text-[#14171A] font-mono-num leading-tight mt-0.5">
              ₱{fmtNum(headlinePoint?.value)}
              <span className="text-xs font-normal text-[#6B7280] ml-1">/kWh</span>
            </div>
          </div>

          <div className="text-right">
            {deltaPct !== null && (
              <span
                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold font-mono-num ${
                  deltaPct >= 0
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {deltaPct >= 0 ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : (
                  <ArrowDownRight className="w-3 h-3" />
                )}
                {deltaPct >= 0 ? '+' : ''}
                {deltaPct.toFixed(1)}%
              </span>
            )}
            <div className="text-[11px] text-[#6B7280] font-mono-num mt-1">
              {nextForecast
                ? `Next (${nextForecast.label}): ₱${fmtNum(nextForecast.value)}`
                : latestActual
                ? `Act (${latestActual.label}): ₱${fmtNum(latestActual.value)}`
                : 'Actual Series'}
            </div>
          </div>
        </div>

        {/* Inline Mini Trajectory Chart */}
        <div className="h-28 w-full mt-3">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
              <XAxis
                dataKey="label"
                tick={{ fontSize: 9, fill: '#6B7280' }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                minTickGap={26}
              />
              <YAxis
                domain={['auto', 'auto']}
                tick={{ fontSize: 9, fill: '#6B7280' }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `${v.toFixed(1)}`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E2DFD7',
                  borderRadius: '8px',
                  fontSize: '11px',
                  padding: '6px 8px',
                }}
                formatter={(val, name) => [
                  `₱${fmtNum(Number(val))}/kWh`,
                  name === 'actual' ? 'Actual' : 'Est / Forecast',
                ]}
              />
              <Line
                type="monotone"
                dataKey="actual"
                stroke="#0F766E"
                strokeWidth={2}
                dot={false}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="projected"
                stroke="#B45309"
                strokeWidth={2}
                strokeDasharray="4 3"
                dot={false}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Metadata Pills: Fuel Mix 2026 OR PPC Rates + NFR + MAPE% */}
        <div className="mt-2 space-y-2">
          {genco.fuelMix2026 && (
            <div>
              <div className="flex items-center justify-between text-[10px] text-[#5C6470] mb-1">
                <span className="font-medium uppercase tracking-wider">2026 Coal Mix</span>
                <span className="font-mono-num">
                  GNEWC {fmtPct(genco.fuelMix2026.gnewcPct, 0)} · ICI4{' '}
                  {fmtPct(genco.fuelMix2026.ici4Pct, 0)} · Oth{' '}
                  {fmtPct(genco.fuelMix2026.othersPct, 0)}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[#F3F1EB]">
                <div
                  className="bg-[#0F766E]"
                  style={{ width: `${genco.fuelMix2026.gnewcPct * 100}%` }}
                  title={`GNEWC: ${fmtPct(genco.fuelMix2026.gnewcPct)}`}
                />
                <div
                  className="bg-[#1D4ED8]"
                  style={{ width: `${genco.fuelMix2026.ici4Pct * 100}%` }}
                  title={`ICI4: ${fmtPct(genco.fuelMix2026.ici4Pct)}`}
                />
                <div
                  className="bg-[#D97706]"
                  style={{ width: `${genco.fuelMix2026.othersPct * 100}%` }}
                  title={`Others/Semirara/Fixed: ${fmtPct(genco.fuelMix2026.othersPct)}`}
                />
              </div>
            </div>
          )}

          {genco.id === 'PPC' && genco.liquidPlants && (
            <div className="grid grid-cols-3 gap-1.5 text-[10px] bg-[#FAF9F6] border border-[#EDEAE2] rounded-lg p-2">
              {(() => {
                const plant =
                  selectedSubUnitId === 'PPC_NEWWASH'
                    ? genco.liquidPlants[1]
                    : genco.liquidPlants[0];
                const lastPt = plant.points[plant.points.length - 1];
                return (
                  <>
                    <div>
                      <span className="text-[#6B7280] block">HFO ({lastPt?.label})</span>
                      <span className="font-semibold font-mono-num">₱{fmtNum(lastPt?.hfo)}/L</span>
                    </div>
                    <div>
                      <span className="text-[#6B7280] block">DO</span>
                      <span className="font-semibold font-mono-num">₱{fmtNum(lastPt?.do)}/L</span>
                    </div>
                    <div>
                      <span className="text-[#6B7280] block">LFO</span>
                      <span className="font-semibold font-mono-num">₱{fmtNum(lastPt?.lfo)}/L</span>
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-[#5C6470] pt-1">
            <span>
              NFR:{' '}
              <strong className="text-[#14171A] font-mono-num">
                {latestNfr ? `${fmtNum(latestNfr.value, 3)} kg/kWh` : '—'}
              </strong>
            </span>
            <span>
              MAPE:{' '}
              {mapeStats.avgMape !== null ? (
                <strong
                  className={`font-mono-num ${
                    mapeWithinBench ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {fmtPct(mapeStats.avgMape, 1)}
                  {mapeStats.benchmark !== null ? ` / ${fmtPct(mapeStats.benchmark, 1)}` : ''}
                </strong>
              ) : (
                <strong className="text-[#9CA3AF]">—</strong>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Card Action Footer */}
      <div className="px-4 py-2.5 bg-[#FAF9F5] border-t border-[#ECE9E0] rounded-b-xl flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenDrillDown(activeSub.id)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:text-[#0B5B55] cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          Deep-Dive &amp; Drill-Down
        </button>

        <button
          type="button"
          onClick={() => exportGenCoToCsv(genco, activeSub.id)}
          title="Export unit series & accuracy to CSV"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5C6470] hover:text-[#14171A] px-2 py-1 rounded hover:bg-[#EFECE4] transition-colors cursor-pointer"
        >
          <Download className="w-3 h-3" />
          CSV
        </button>
      </div>
    </article>
  );
}
