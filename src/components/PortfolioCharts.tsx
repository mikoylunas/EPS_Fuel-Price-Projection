import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FuelDashboardDataset, GenCoId } from '../types/fuel';
import { computeAvgMape, fmtNum, fmtPct } from '../utils/formatters';

interface PortfolioChartsProps {
  dataset: FuelDashboardDataset;
  pinnedIds: GenCoId[];
  selectedSubUnits: Record<string, string>;
  onSelectGenCo: (id: GenCoId) => void;
}

const GENCO_LINE_COLORS: Record<string, string> = {
  PEDC: '#0F766E',
  CEDC: '#1D4ED8',
  TPC1A: '#B45309',
  MGENRES: '#7C3AED',
  MORE: '#BE123C',
  PPC: '#0369A1',
};

type BenchmarkTab = 'coal' | 'oil' | 'liquid' | 'forex';

export function PortfolioCharts({
  dataset,
  pinnedIds,
  selectedSubUnits,
  onSelectGenCo,
}: PortfolioChartsProps) {
  const [benchTab, setBenchTab] = useState<BenchmarkTab>('coal');
  const [includePpcOnTrajectory, setIncludePpcOnTrajectory] = useState(false);

  const coalAndPpaGencos = dataset.gencos.filter(
    (g) => includePpcOnTrajectory || g.id !== 'PPC'
  );
  const displayGencos =
    pinnedIds.length > 0
      ? coalAndPpaGencos.filter((g) => pinnedIds.includes(g.id))
      : coalAndPpaGencos;

  // Build unified monthly timeline (Dec 2025 – Mar 2027)
  const dateMap = new Map<string, Record<string, string | number | null>>();
  for (const g of displayGencos) {
    const sub = g.subUnits.find((s) => s.id === selectedSubUnits[g.id]) ?? g.subUnits[0];
    for (const pt of sub.series) {
      if (pt.dateKey < '2025-12') continue;
      if (!dateMap.has(pt.dateKey)) {
        dateMap.set(pt.dateKey, { dateKey: pt.dateKey, label: pt.label, status: pt.status });
      }
      const row = dateMap.get(pt.dateKey)!;
      row[g.id] = pt.value;
    }
  }
  const trajectoryData = Array.from(dateMap.values()).sort((a, b) =>
    String(a.dateKey).localeCompare(String(b.dateKey))
  );

  // Fuel Mix 2026 dataset (normalize rounding so stack equals exactly 100%)
  const fuelMixData = dataset.gencos
    .filter((g) => g.fuelMix2026)
    .map((g) => {
      const gnewc = Number(((g.fuelMix2026!.gnewcPct ?? 0) * 100).toFixed(1));
      const ici4 = Number(((g.fuelMix2026!.ici4Pct ?? 0) * 100).toFixed(1));
      const others = Number(Math.max(0, 100 - gnewc - ici4).toFixed(1));
      return {
        id: g.id,
        name: g.name.replace(' (Liquid Fuel)', '').replace(' / GESC', ''),
        GNEWC: gnewc,
        ICI4: ici4,
        Others: others,
      };
    });

  // Accuracy Scorecard
  const accuracySummary = dataset.gencos
    .filter((g) => g.accuracySeries && g.accuracySeries.length > 0)
    .map((g) => {
      const stats = computeAvgMape(g.accuracySeries);
      return { id: g.id, name: g.name, ...stats };
    });

  // Liquid fuel PhP/L chart data (from PPC plants)
  const ppc = dataset.gencos.find((g) => g.id === 'PPC');
  const liquidChartData =
    ppc?.liquidPlants?.[0].points.map((pt, idx) => ({
      label: pt.label,
      nabasHfo: pt.hfo,
      newWashHfo: ppc.liquidPlants?.[1].points[idx]?.hfo ?? null,
      nabasDo: pt.do,
      newWashDo: ppc.liquidPlants?.[1].points[idx]?.do ?? null,
      nabasLfo: pt.lfo,
      newWashLfo: ppc.liquidPlants?.[1].points[idx]?.lfo ?? null,
    })) ?? [];

  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Left 7 Cols: Portfolio Fuel Cost Trajectory */}
      <div className="xl:col-span-7 bg-white border border-[#E2DFD7] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#14171A]">
              Fuel Cost Forecast Trajectory (PhP/kWh)
            </h2>
            <p className="text-xs text-[#6B7280]">
              {pinnedIds.length > 0
                ? `Comparing ${displayGencos.length} pinned GenCo(s) · Actuals through Oct '26, Estimate Nov–Dec '26, Forecast Jan–Mar '27`
                : "Actuals through Oct '26 · Nov–Dec '26 Estimates · Jan–Mar '27 Projections"}
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs text-[#4B5563] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includePpcOnTrajectory}
              onChange={(e) => setIncludePpcOnTrajectory(e.target.checked)}
              className="rounded border-[#D1D5DB] text-[#0F766E] focus:ring-[#0F766E]"
            />
            Include PPC Liquid (~₱13–22/kWh)
          </label>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trajectoryData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#5C6470' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#5C6470' }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `₱${v.toFixed(2)}`}
                domain={['auto', 'auto']}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E2DFD7',
                  borderRadius: '10px',
                  fontSize: '12px',
                }}
                formatter={(val, name) => [`₱${fmtNum(Number(val))}/kWh`, String(name)]}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <ReferenceLine
                x="Oct '26"
                stroke="#9CA3AF"
                strokeDasharray="4 4"
                label={{ value: 'Actual Cutoff', position: 'top', fontSize: 10, fill: '#6B7280' }}
              />
              {displayGencos.map((g) => (
                <Line
                  key={g.id}
                  type="monotone"
                  dataKey={g.id}
                  name={g.name}
                  stroke={GENCO_LINE_COLORS[g.id] ?? '#374151'}
                  strokeWidth={2.2}
                  dot={{ r: 2.5 }}
                  activeDot={{ r: 5 }}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Right 5 Cols: Global Commodity Benchmarks & FX */}
      <div className="xl:col-span-5 bg-white border border-[#E2DFD7] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-bold text-[#14171A]">
                Global Fuel &amp; FX Benchmarks
              </h2>
              <p className="text-xs text-[#6B7280]">Print_Sheet &amp; FMD Market Curves</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1 mb-4">
            {(
              [
                ['coal', 'Coal (GNEWC/ICI)'],
                ['oil', 'Brent & Henry Hub'],
                ['liquid', 'PPC Liquid (PhP/L)'],
                ['forex', 'BSP Forex'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setBenchTab(key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  benchTab === key
                    ? 'bg-[#14171A] text-white'
                    : 'bg-[#F3F1EB] text-[#4B5563] hover:bg-[#E7E4DA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {benchTab === 'coal' ? (
              <LineChart
                data={dataset.benchmarks.coalIndices.filter((c) => c.dateKey >= '2026-01')}
                margin={{ top: 6, right: 10, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#5C6470' }} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 10, fill: '#5C6470' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `$${v}`}
                />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2DFD7' }}
                  formatter={(v, name) => [`$${fmtNum(Number(v))}/MT`, String(name)]}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <ReferenceLine x="Oct '26" stroke="#9CA3AF" strokeDasharray="4 4" />
                <Line type="monotone" dataKey="gnewc" name="GNEWC (Nov 27)" stroke="#0F766E" strokeWidth={2.2} dot={false} />
                <Line type="monotone" dataKey="ici3" name="ICI3 5,000 GAR" stroke="#B45309" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="ici4" name="ICI4 4,200 GAR" stroke="#1D4ED8" strokeWidth={2} dot={false} />
              </LineChart>
            ) : benchTab === 'oil' ? (
              <LineChart
                data={dataset.benchmarks.oilAndGas.filter((o) => o.dateKey >= '2026-02')}
                margin={{ top: 6, right: 10, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#5C6470' }} tickLine={false} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 10, fill: '#0F766E' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `$${v}`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 10, fill: '#B45309' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `$${v.toFixed(1)}`}
                />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2DFD7' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="brent"
                  name="Brent ($/Bbl)"
                  stroke="#0F766E"
                  strokeWidth={2.2}
                  dot={{ r: 2 }}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="henryHub"
                  name="Henry Hub ($/MBtu)"
                  stroke="#B45309"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                />
              </LineChart>
            ) : benchTab === 'liquid' ? (
              <LineChart data={liquidChartData} margin={{ top: 6, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#5C6470' }} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 10, fill: '#5C6470' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `₱${v}`}
                />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2DFD7' }}
                  formatter={(v, name) => [`₱${fmtNum(Number(v))}/L`, String(name)]}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="nabasHfo" name="Nabas HFO" stroke="#0F766E" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="newWashHfo" name="New Wash HFO" stroke="#1D4ED8" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="nabasDo" name="Nabas DO" stroke="#B45309" strokeWidth={1.8} strokeDasharray="4 2" dot={false} />
                <Line type="monotone" dataKey="nabasLfo" name="Nabas LFO" stroke="#BE123C" strokeWidth={1.8} dot={false} />
              </LineChart>
            ) : (
              <LineChart
                data={dataset.benchmarks.forex}
                margin={{ top: 6, right: 10, left: -8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#5C6470' }} tickLine={false} />
                <YAxis
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 10, fill: '#5C6470' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `₱${v.toFixed(0)}`}
                />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2DFD7' }}
                  formatter={(v) => [`₱${fmtNum(Number(v), 3)} / USD`, 'BSP Forex']}
                />
                <Line
                  type="monotone"
                  dataKey="rate"
                  name="PhP / USD (BSP Avg)"
                  stroke="#0F766E"
                  strokeWidth={2.3}
                  dot={{ r: 2.5 }}
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom Row: 2026 Coal Mix % & Forecast Credibility Scorecard */}
      <div className="xl:col-span-6 bg-white border border-[#E2DFD7] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mb-3">
          <h2 className="text-base font-bold text-[#14171A]">
            % Share Fuel Mix for 2026 (Coal GenCos)
          </h2>
          <p className="text-xs text-[#6B7280]">
            Metric-ton procurement allocation across GNEWC, ICI4 &amp; Others (Semirara / Fixed)
          </p>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={fuelMixData}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" horizontal={false} />
              <XAxis
                type="number"
                domain={[0, 100]}
                tick={{ fontSize: 10, fill: '#5C6470' }}
                tickFormatter={(v: number) => `${v}%`}
              />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fontSize: 11, fill: '#14171A', fontWeight: 600 }}
                width={84}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2DFD7' }}
                formatter={(v, name) => [`${v}%`, String(name)]}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="GNEWC" stackId="mix" fill="#0F766E" radius={[0, 0, 0, 0]} />
              <Bar dataKey="ICI4" stackId="mix" fill="#1D4ED8" />
              <Bar dataKey="Others" name="Semirara / Fixed / Others" stackId="mix" fill="#D97706" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Forecast Credibility (MAPE% vs Benchmark) */}
      <div className="xl:col-span-6 bg-white border border-[#E2DFD7] rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mb-3">
          <h2 className="text-base font-bold text-[#14171A]">
            Forecast Accuracy Scorecard (MAPE% vs. Benchmark)
          </h2>
          <p className="text-xs text-[#6B7280]">
            Trailing 12-month EPS Forecast vs Actual · Click any row to open GenCo Accuracy Bridge
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E2DFD7] text-[11px] uppercase tracking-wider text-[#6B7280]">
                <th className="text-left py-2 font-semibold">GenCo</th>
                <th className="text-right py-2 font-semibold">Latest Month</th>
                <th className="text-right py-2 font-semibold">Latest MAPE</th>
                <th className="text-right py-2 font-semibold">12M Avg MAPE</th>
                <th className="text-right py-2 font-semibold">Benchmark</th>
                <th className="text-right py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F1EB]">
              {accuracySummary.map((row) => {
                const within =
                  row.avgMape !== null &&
                  row.benchmark !== null &&
                  row.avgMape <= row.benchmark;
                return (
                  <tr
                    key={row.id}
                    onClick={() => onSelectGenCo(row.id)}
                    className="hover:bg-[#FAF9F5] cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 font-semibold text-[#14171A]">{row.name}</td>
                    <td className="py-2.5 text-right text-[#6B7280] font-mono-num">
                      {row.latestMonth ?? '—'}
                    </td>
                    <td className="py-2.5 text-right font-mono-num font-medium">
                      {fmtPct(row.latestMape, 2)}
                    </td>
                    <td className="py-2.5 text-right font-mono-num font-semibold text-[#14171A]">
                      {fmtPct(row.avgMape, 2)}
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-[#6B7280]">
                      {fmtPct(row.benchmark, 2)}
                    </td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          within
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {within ? 'Within Bench' : 'Watchlist'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
