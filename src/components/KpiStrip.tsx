import { ArrowDownRight, ArrowUpRight, Flame, Fuel, Gauge, Globe2, TrendingUp } from 'lucide-react';
import type { FuelDashboardDataset } from '../types/fuel';
import { computeAvgMape, fmtNum, fmtPct, getLatestByStatus, getPrevValid } from '../utils/formatters';

interface KpiStripProps {
  dataset: FuelDashboardDataset;
}

function DeltaBadge({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  const up = pct >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold font-mono-num ${
        up ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
      }`}
    >
      {up ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
      {up ? '+' : ''}
      {pct.toFixed(1)}%
    </span>
  );
}

export function KpiStrip({ dataset }: KpiStripProps) {
  const { gencos, benchmarks, metadata } = dataset;

  // Coal portfolio average (PEDC, CEDC, TPC1A, MGENRES Existing) at latest Estimate/Actual
  const coalIds = new Set(['PEDC', 'CEDC', 'TPC1A', 'MGENRES']);
  const coalGencos = gencos.filter((g) => coalIds.has(g.id));
  const latestEstVals: number[] = [];
  const prevActualVals: number[] = [];
  let latestMonthLabel = "Nov '26";

  for (const g of coalGencos) {
    const est = getLatestByStatus(g.primarySeries, ['Estimate', 'Actual']);
    if (est && est.value !== null) {
      latestEstVals.push(est.value);
      latestMonthLabel = est.label;
      const prev = getPrevValid(g.primarySeries, est.dateKey);
      if (prev && prev.value !== null) prevActualVals.push(prev.value);
    }
  }
  const coalAvg = latestEstVals.length
    ? latestEstVals.reduce((a, b) => a + b, 0) / latestEstVals.length
    : null;
  const coalPrevAvg = prevActualVals.length
    ? prevActualVals.reduce((a, b) => a + b, 0) / prevActualVals.length
    : null;
  const coalDeltaPct =
    coalAvg !== null && coalPrevAvg ? ((coalAvg - coalPrevAvg) / coalPrevAvg) * 100 : null;

  // Latest Coal Benchmarks (Nov '26 or latest Estimate/Forecast near spot)
  const nov26Coal =
    benchmarks.coalIndices.find((c) => c.dateKey === '2026-11') ??
    benchmarks.coalIndices.find((c) => c.status === 'Forecast') ??
    benchmarks.coalIndices[benchmarks.coalIndices.length - 1];
  const oct26Coal = benchmarks.coalIndices.find((c) => c.dateKey === '2026-10');
  const gnewcDelta =
    nov26Coal?.gnewc && oct26Coal?.gnewc
      ? ((nov26Coal.gnewc - oct26Coal.gnewc) / oct26Coal.gnewc) * 100
      : null;
  const ici4Delta =
    nov26Coal?.ici4 && oct26Coal?.ici4
      ? ((nov26Coal.ici4 - oct26Coal.ici4) / oct26Coal.ici4) * 100
      : null;

  // Brent + Forex
  const nov26Oil =
    benchmarks.oilAndGas.find((o) => o.dateKey === '2026-11') ??
    benchmarks.oilAndGas[benchmarks.oilAndGas.length - 1];
  const fxDeltaPct = metadata.prevForex
    ? ((metadata.latestForex - metadata.prevForex) / metadata.prevForex) * 100
    : null;

  // Accuracy summary across Coal GenCos
  const mapeStats = coalGencos
    .map((g) => computeAvgMape(g.accuracySeries))
    .filter((m) => m.avgMape !== null);
  const portfolioAvgMape = mapeStats.length
    ? mapeStats.reduce((s, m) => s + (m.avgMape ?? 0), 0) / mapeStats.length
    : null;
  const withinBenchCount = mapeStats.filter(
    (m) => m.avgMape !== null && m.benchmark !== null && m.avgMape <= m.benchmark
  ).length;

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      {/* KPI 1 */}
      <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex items-center justify-between text-xs font-medium text-[#5C6470] mb-2">
          <span className="uppercase tracking-wider">Coal Fleet Avg</span>
          <TrendingUp className="w-4 h-4 text-[#0F766E]" />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-2xl font-bold text-[#14171A] font-mono-num">
            ₱{fmtNum(coalAvg)}
            <span className="text-xs font-normal text-[#6B7280] ml-1">/kWh</span>
          </div>
          <DeltaBadge pct={coalDeltaPct} />
        </div>
        <p className="text-[11px] text-[#6B7280] mt-2">
          {latestMonthLabel} est. avg across PEDC, CEDC, TPC1A &amp; MGEN RES
        </p>
      </div>

      {/* KPI 2 */}
      <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex items-center justify-between text-xs font-medium text-[#5C6470] mb-2">
          <span className="uppercase tracking-wider">GNEWC Benchmark</span>
          <Flame className="w-4 h-4 text-[#B45309]" />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-2xl font-bold text-[#14171A] font-mono-num">
            ${fmtNum(nov26Coal?.gnewc)}
            <span className="text-xs font-normal text-[#6B7280] ml-1">/MT</span>
          </div>
          <DeltaBadge pct={gnewcDelta} />
        </div>
        <p className="text-[11px] text-[#6B7280] mt-2">
          {nov26Coal?.label} curve · Peak $155.00 in Dec &apos;26
        </p>
      </div>

      {/* KPI 3 */}
      <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex items-center justify-between text-xs font-medium text-[#5C6470] mb-2">
          <span className="uppercase tracking-wider">ICI4 (4,200 GAR)</span>
          <Fuel className="w-4 h-4 text-[#1D4ED8]" />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-2xl font-bold text-[#14171A] font-mono-num">
            ${fmtNum(nov26Coal?.ici4)}
            <span className="text-xs font-normal text-[#6B7280] ml-1">/MT</span>
          </div>
          <DeltaBadge pct={ici4Delta} />
        </div>
        <p className="text-[11px] text-[#6B7280] mt-2">
          {nov26Coal?.label} · Forward eases to $60.00 by Apr &apos;27
        </p>
      </div>

      {/* KPI 4 */}
      <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex items-center justify-between text-xs font-medium text-[#5C6470] mb-2">
          <span className="uppercase tracking-wider">BSP FX &amp; Brent</span>
          <Globe2 className="w-4 h-4 text-[#0F766E]" />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-2xl font-bold text-[#14171A] font-mono-num">
            ₱{fmtNum(metadata.latestForex, 3)}
            <span className="text-xs font-normal text-[#6B7280] ml-1">/$</span>
          </div>
          <DeltaBadge pct={fxDeltaPct} />
        </div>
        <p className="text-[11px] text-[#6B7280] mt-2">
          vs ₱{fmtNum(metadata.prevForex, 3)} Nov 27 · Brent ${fmtNum(nov26Oil?.brent)}/bbl
        </p>
      </div>

      {/* KPI 5 */}
      <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex items-center justify-between text-xs font-medium text-[#5C6470] mb-2">
          <span className="uppercase tracking-wider">12M Forecast MAPE</span>
          <Gauge className="w-4 h-4 text-[#6D28D9]" />
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-2xl font-bold text-[#14171A] font-mono-num">
            {fmtPct(portfolioAvgMape, 2)}
          </div>
          <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]">
            {withinBenchCount}/{mapeStats.length} ≤ Bench
          </span>
        </div>
        <p className="text-[11px] text-[#6B7280] mt-2">
          EPS Forecast vs Actual SRMC trailing 12 months
        </p>
      </div>
    </section>
  );
}
