import { useState } from 'react';
import { Download, FileText, Layers, Printer, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { GenCoProfile } from '../types/fuel';
import {
  computeAvgMape,
  exportGenCoToCsv,
  fmtInt,
  fmtNum,
  fmtPct,
  getLatestByStatus,
  getLatestValid,
} from '../utils/formatters';

interface GenCoDrawerProps {
  genco: GenCoProfile;
  initialSubUnitId: string;
  forexNotes: string[];
  onClose: () => void;
}

type DrawerTab = 'overview' | 'accuracy' | 'mix' | 'notes';

const MIX_COLORS = ['#0F766E', '#1D4ED8', '#D97706'];

export function GenCoDrawer({
  genco,
  initialSubUnitId,
  forexNotes,
  onClose,
}: GenCoDrawerProps) {
  const [subUnitId, setSubUnitId] = useState(initialSubUnitId);
  const [tab, setTab] = useState<DrawerTab>('overview');
  const [compareSubUnits, setCompareSubUnits] = useState(genco.subUnits.length > 1);

  const activeSub =
    genco.subUnits.find((s) => s.id === subUnitId) ?? genco.subUnits[0];
  const activeAccuracy = activeSub.accuracySeries ?? genco.accuracySeries ?? [];
  const activeNfr = activeSub.nfrSeries ?? genco.nfrSeries ?? [];
  const activeUnitCost = activeSub.unitCostSeries ?? genco.unitCostSeries ?? [];

  const latestActual = getLatestByStatus(activeSub.series, ['Actual']);
  const latestEstimate = getLatestByStatus(activeSub.series, ['Estimate']);
  const latestForecast = getLatestByStatus(activeSub.series, ['Forecast']);
  const latestNfr = getLatestValid(activeNfr);
  const latestUc = getLatestValid(activeUnitCost);
  const mapeStats = computeAvgMape(activeAccuracy);

  // Build sub-unit comparison or single-unit Actual vs Forecast chart data
  const mainChartData = (() => {
    const keys = new Set<string>();
    const bySub = new Map<string, Map<string, { label: string; status: string; value: number | null }>>();
    for (const s of genco.subUnits) {
      const m = new Map<string, { label: string; status: string; value: number | null }>();
      for (const pt of s.series) {
        if (pt.dateKey < '2025-09') continue;
        keys.add(pt.dateKey);
        m.set(pt.dateKey, { label: pt.label, status: pt.status, value: pt.value });
      }
      bySub.set(s.id, m);
    }
    const sorted = Array.from(keys).sort();
    return sorted.map((dk) => {
      const activePt = bySub.get(activeSub.id)?.get(dk);
      const row: Record<string, string | number | null> = {
        dateKey: dk,
        label: activePt?.label ?? bySub.get(genco.subUnits[0].id)?.get(dk)?.label ?? dk,
        status: activePt?.status ?? '',
      };
      if (compareSubUnits && genco.subUnits.length > 1) {
        for (const s of genco.subUnits) {
          row[s.id] = bySub.get(s.id)?.get(dk)?.value ?? null;
        }
      } else {
        const isActual = activePt?.status === 'Actual';
        row.actual = isActual ? activePt?.value ?? null : null;
        row.projected = !isActual ? activePt?.value ?? null : null;
      }
      return row;
    });
  })();

  // NFR + Unit Cost combined timeline
  const driversData = (() => {
    const map = new Map<string, { dateKey: string; label: string; nfr: number | null; unitCost: number | null }>();
    for (const pt of activeNfr) {
      if (pt.dateKey < '2025-12') continue;
      map.set(pt.dateKey, { dateKey: pt.dateKey, label: pt.label, nfr: pt.value, unitCost: null });
    }
    for (const pt of activeUnitCost) {
      if (pt.dateKey < '2025-12') continue;
      const existing = map.get(pt.dateKey) ?? { dateKey: pt.dateKey, label: pt.label, nfr: null, unitCost: null };
      existing.unitCost = pt.value;
      map.set(pt.dateKey, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  })();

  const accuracyChartData = activeAccuracy.slice(-14).map((r) => ({
    label: r.label,
    latestSrmc: r.latestSrmc,
    epsForecast: r.epsForecast,
    currentForecast: r.currentForecast,
    actual: r.actual,
    mapePct: r.mape !== null ? Number((r.mape * 100).toFixed(2)) : null,
    benchPct: r.mapeBenchmark !== null ? Number((r.mapeBenchmark * 100).toFixed(2)) : null,
  }));

  const mixPieData = genco.fuelMix2026
    ? [
        { name: 'GNEWC', value: Number((genco.fuelMix2026.gnewcPct * 100).toFixed(1)), mt: genco.fuelMix2026.gnewcMt, fob: genco.fuelMix2026.gnewcFob },
        { name: 'ICI4', value: Number((genco.fuelMix2026.ici4Pct * 100).toFixed(1)), mt: genco.fuelMix2026.ici4Mt, fob: genco.fuelMix2026.ici4Fob },
        { name: 'Others / Fixed', value: Number((genco.fuelMix2026.othersPct * 100).toFixed(1)), mt: genco.fuelMix2026.othersMt, fob: genco.fuelMix2026.othersFob },
      ]
    : [];

  const SUB_COLORS = ['#0F766E', '#1D4ED8', '#B45309'];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px] no-print">
      <div className="w-full max-w-4xl bg-[#FAF9F5] h-full shadow-2xl border-l border-[#E2DFD7] flex flex-col overflow-hidden">
        {/* Drawer Top Bar */}
        <header className="bg-white border-b border-[#E2DFD7] px-6 py-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#14171A] text-white">
                {genco.portfolio}
              </span>
              <span className="text-xs text-[#6B7280]">{genco.fuelType}</span>
            </div>
            <h2 className="text-xl font-bold text-[#14171A] mt-1">{genco.fullName}</h2>
            <p className="text-xs text-[#5C6470]">{activeSub.description}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportGenCoToCsv(genco, activeSub.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D4C9] bg-white text-xs font-semibold text-[#14171A] hover:bg-[#F3F1EB] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D4C9] bg-white text-xs font-semibold text-[#14171A] hover:bg-[#F3F1EB] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="p-1.5 rounded-lg border border-[#E2DFD7] text-[#5C6470] hover:bg-[#F3F1EB] hover:text-[#14171A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Sub-Unit / Contract Drill-Down Switcher + Drawer Tabs */}
        <div className="bg-white border-b border-[#E2DFD7] px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {genco.subUnits.length > 1 ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] mr-1">
                Unit / Contract:
              </span>
              {genco.subUnits.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSubUnitId(s.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    s.id === activeSub.id
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-[#F3F1EB] text-[#374151] hover:bg-[#E7E4DA]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="text-xs font-medium text-[#5C6470]">
              Unit View: <strong className="text-[#14171A]">{activeSub.label}</strong>
            </div>
          )}

          <div className="flex items-center gap-1">
            {(
              [
                ['overview', 'Unit Drill-Down', SlidersHorizontal],
                ['accuracy', 'SRMC & MAPE%', ShieldCheck],
                ['mix', '2026 Mix & Inv.', Layers],
                ['notes', 'Notes & Rules', FileText],
              ] as const
            ).map(([id, label, Icon]) => {
              const disabled =
                (id === 'accuracy' && activeAccuracy.length === 0) ||
                (id === 'mix' && !genco.fuelMix2026 && !genco.beginningInventory && !genco.liquidPlants);
              if (disabled) return null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    tab === id
                      ? 'bg-[#14171A] text-white'
                      : 'text-[#5C6470] hover:bg-[#F3F1EB] hover:text-[#14171A]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Drawer Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Quick GenCo KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-[#E2DFD7] rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-[#6B7280]">
                Latest Actual ({latestActual?.label ?? '—'})
              </div>
              <div className="text-lg font-bold font-mono-num text-[#14171A] mt-0.5">
                ₱{fmtNum(latestActual?.value)}
                <span className="text-[11px] font-normal text-[#6B7280] ml-1">/kWh</span>
              </div>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-[#6B7280]">
                {latestEstimate ? `Estimate (${latestEstimate.label})` : `Forecast (${latestForecast?.label ?? '—'})`}
              </div>
              <div className="text-lg font-bold font-mono-num text-[#B45309] mt-0.5">
                ₱{fmtNum(latestEstimate?.value ?? latestForecast?.value)}
                <span className="text-[11px] font-normal text-[#6B7280] ml-1">/kWh</span>
              </div>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-[#6B7280]">
                {genco.id === 'PPC' ? 'Latest HFO (Nabas)' : `NFR (${latestNfr?.label ?? '—'})`}
              </div>
              <div className="text-lg font-bold font-mono-num text-[#14171A] mt-0.5">
                {genco.id === 'PPC' && genco.liquidPlants
                  ? `₱${fmtNum(genco.liquidPlants[0].points[genco.liquidPlants[0].points.length - 1]?.hfo)}/L`
                  : latestNfr
                  ? `${fmtNum(latestNfr.value, 3)} kg`
                  : '—'}
              </div>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-[#6B7280]">
                {mapeStats.avgMape !== null ? '12M Avg MAPE%' : `Unit Cost (${latestUc?.label ?? '—'})`}
              </div>
              <div className="text-lg font-bold font-mono-num text-[#0F766E] mt-0.5">
                {mapeStats.avgMape !== null
                  ? fmtPct(mapeStats.avgMape, 2)
                  : latestUc
                  ? `₱${fmtInt(latestUc.value)}/MT`
                  : '—'}
              </div>
            </div>
          </div>

          {tab === 'overview' && (
            <>
              {/* Main Trajectory / Sub-unit comparison */}
              <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#14171A]">
                      Fuel Cost Trajectory (PhP/kWh)
                    </h3>
                    <p className="text-xs text-[#6B7280]">
                      {compareSubUnits && genco.subUnits.length > 1
                        ? 'Overlaying all units / contract structures'
                        : `${activeSub.label} — Actual vs Estimate / Forecast`}
                    </p>
                  </div>
                  {genco.subUnits.length > 1 && (
                    <label className="inline-flex items-center gap-1.5 text-xs text-[#374151] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={compareSubUnits}
                        onChange={(e) => setCompareSubUnits(e.target.checked)}
                        className="rounded border-[#D1D5DB] text-[#0F766E]"
                      />
                      Compare all sub-units
                    </label>
                  )}
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={mainChartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#5C6470' }} tickLine={false} />
                      <YAxis
                        domain={['auto', 'auto']}
                        tick={{ fontSize: 10, fill: '#5C6470' }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) => `₱${v.toFixed(2)}`}
                      />
                      <Tooltip
                        contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2DFD7' }}
                        formatter={(v, name) => [`₱${fmtNum(Number(v))}/kWh`, String(name)]}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <ReferenceLine x="Oct '26" stroke="#9CA3AF" strokeDasharray="4 4" />
                      {compareSubUnits && genco.subUnits.length > 1 ? (
                        genco.subUnits.map((s, idx) => (
                          <Line
                            key={s.id}
                            type="monotone"
                            dataKey={s.id}
                            name={s.label}
                            stroke={SUB_COLORS[idx % SUB_COLORS.length]}
                            strokeWidth={s.id === activeSub.id ? 2.6 : 1.7}
                            dot={{ r: 2 }}
                            connectNulls
                          />
                        ))
                      ) : (
                        <>
                          <Line type="monotone" dataKey="actual" name="Actual" stroke="#0F766E" strokeWidth={2.4} dot={{ r: 2.5 }} />
                          <Line type="monotone" dataKey="projected" name="Estimate / Forecast" stroke="#B45309" strokeWidth={2.4} strokeDasharray="5 3" dot={{ r: 2.5 }} />
                        </>
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Drivers Chart: NFR & Unit Cost OR PPC Liquid Fuel table */}
              {driversData.length > 0 && (
                <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
                  <h3 className="text-sm font-bold text-[#14171A] mb-1">
                    Underlying Cost Drivers: NFR (kg/kWh) &amp; Landed Unit Cost (PhP/MT)
                  </h3>
                  <p className="text-xs text-[#6B7280] mb-3">
                    Heat-rate efficiency (NFR) paired with inventory-weighted coal cost
                  </p>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={driversData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                        <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#5C6470' }} tickLine={false} />
                        <YAxis
                          yAxisId="left"
                          domain={['auto', 'auto']}
                          tick={{ fontSize: 10, fill: '#1D4ED8' }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v: number) => `₱${(v / 1000).toFixed(1)}k`}
                        />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          domain={['auto', 'auto']}
                          tick={{ fontSize: 10, fill: '#0F766E' }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v: number) => `${v.toFixed(2)}`}
                        />
                        <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2DFD7' }} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar yAxisId="left" dataKey="unitCost" name="Unit Cost (PhP/MT)" fill="#BFDBFE" radius={[3, 3, 0, 0]} />
                        <Line yAxisId="right" type="monotone" dataKey="nfr" name="NFR (kg/kWh)" stroke="#0F766E" strokeWidth={2.2} dot={{ r: 2 }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {genco.id === 'PPC' && genco.liquidPlants && (
                <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 overflow-x-auto">
                  <h3 className="text-sm font-bold text-[#14171A] mb-2">
                    PPC Plant Breakdown — HFO, DO &amp; LFO (PhP/L) and Generation Cost (PhP/kWh)
                  </h3>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2DFD7] text-[10px] uppercase tracking-wider text-[#6B7280]">
                        <th className="text-left py-2">Month</th>
                        <th className="text-right py-2">Nabas HFO</th>
                        <th className="text-right py-2">New Wash HFO</th>
                        <th className="text-right py-2">Nabas DO</th>
                        <th className="text-right py-2">Nabas LFO</th>
                        <th className="text-right py-2">Nabas PhP/kWh</th>
                        <th className="text-right py-2">New Wash PhP/kWh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F1EB] font-mono-num">
                      {genco.liquidPlants[0].points.map((pt, i) => {
                        const nw = genco.liquidPlants![1].points[i];
                        return (
                          <tr key={pt.dateKey} className="hover:bg-[#FAF9F5]">
                            <td className="py-1.5 font-sans font-medium text-[#14171A]">{pt.label}</td>
                            <td className="py-1.5 text-right">{fmtNum(pt.hfo)}</td>
                            <td className="py-1.5 text-right">{fmtNum(nw?.hfo)}</td>
                            <td className="py-1.5 text-right">{fmtNum(pt.do)}</td>
                            <td className="py-1.5 text-right">{fmtNum(pt.lfo)}</td>
                            <td className="py-1.5 text-right font-semibold text-[#0F766E]">{fmtNum(pt.phpPerKwh)}</td>
                            <td className="py-1.5 text-right font-semibold text-[#1D4ED8]">{fmtNum(nw?.phpPerKwh)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {tab === 'accuracy' && activeAccuracy.length > 0 && (
            <>
              <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
                <h3 className="text-sm font-bold text-[#14171A] mb-1">
                  Actual vs. Forecast &amp; SRMC Variance ({activeSub.label})
                </h3>
                <p className="text-xs text-[#6B7280] mb-3">
                  Comparing Latest SRMC, EPS Forecast, Nov 27 Inventory Projection &amp; Actual Finance Billing
                </p>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={accuracyChartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#5C6470' }} tickLine={false} />
                      <YAxis
                        yAxisId="left"
                        domain={['auto', 'auto']}
                        tick={{ fontSize: 10, fill: '#5C6470' }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) => `₱${v.toFixed(1)}`}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        tick={{ fontSize: 10, fill: '#B45309' }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) => `${v}%`}
                      />
                      <Tooltip contentStyle={{ borderRadius: '8px', fontSize: '12px', border: '1px solid #E2DFD7' }} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar yAxisId="right" dataKey="mapePct" name="MAPE %" fill="#FDE68A" radius={[3, 3, 0, 0]} />
                      <Line yAxisId="left" type="monotone" dataKey="actual" name="Actual" stroke="#14171A" strokeWidth={2.3} dot={{ r: 2.5 }} />
                      <Line yAxisId="left" type="monotone" dataKey="latestSrmc" name="Latest SRMC" stroke="#0F766E" strokeWidth={2} dot={false} />
                      <Line yAxisId="left" type="monotone" dataKey="epsForecast" name="EPS Forecast" stroke="#1D4ED8" strokeWidth={1.8} strokeDasharray="4 2" dot={false} />
                      <Line yAxisId="left" type="monotone" dataKey="currentForecast" name="Nov 27 Forecast" stroke="#BE123C" strokeWidth={1.8} dot={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 overflow-x-auto">
                <h3 className="text-sm font-bold text-[#14171A] mb-2">Monthly Variance Table (PhP/kWh)</h3>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2DFD7] text-[10px] uppercase tracking-wider text-[#6B7280]">
                      <th className="text-left py-2">Month</th>
                      <th className="text-right py-2">Latest SRMC</th>
                      <th className="text-right py-2">VOM</th>
                      <th className="text-right py-2">EPS Forecast</th>
                      <th className="text-right py-2">Nov 27 Proj.</th>
                      <th className="text-right py-2">Actual</th>
                      <th className="text-right py-2">MAPE%</th>
                      <th className="text-right py-2">Benchmark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F1EB] font-mono-num">
                    {activeAccuracy.slice(-14).map((r) => {
                      const within =
                        r.mape !== null && r.mapeBenchmark !== null && r.mape <= r.mapeBenchmark;
                      return (
                        <tr key={r.dateKey} className="hover:bg-[#FAF9F5]">
                          <td className="py-1.5 font-sans font-medium text-[#14171A]">{r.label}</td>
                          <td className="py-1.5 text-right">{fmtNum(r.latestSrmc, 3)}</td>
                          <td className="py-1.5 text-right text-[#6B7280]">{fmtNum(r.vom, 3)}</td>
                          <td className="py-1.5 text-right">{fmtNum(r.epsForecast, 3)}</td>
                          <td className="py-1.5 text-right font-medium text-[#0F766E]">{fmtNum(r.currentForecast, 3)}</td>
                          <td className="py-1.5 text-right font-semibold">{fmtNum(r.actual, 3)}</td>
                          <td className={`py-1.5 text-right font-semibold ${r.mape === null ? 'text-[#9CA3AF]' : within ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {fmtPct(r.mape, 2)}
                          </td>
                          <td className="py-1.5 text-right text-[#6B7280]">{fmtPct(r.mapeBenchmark, 2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'mix' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {genco.fuelMix2026 && (
                <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
                  <h3 className="text-sm font-bold text-[#14171A] mb-1">2026 Coal Mix &amp; Deliveries</h3>
                  <p className="text-xs text-[#6B7280] mb-3">
                    {genco.fuelMix2026.deliveries.total} total scheduled/actual coal shipments in 2026
                  </p>
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={mixPieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={45}
                          outerRadius={75}
                          paddingAngle={2}
                        >
                          {mixPieData.map((_, i) => (
                            <Cell key={i} fill={MIX_COLORS[i % MIX_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(val) => [`${val}%`, 'Share']} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs border-t border-[#F0EEE8] pt-3">
                    {mixPieData.map((m, i) => (
                      <div key={m.name} className="flex items-center justify-between font-mono-num">
                        <span className="font-sans font-medium flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: MIX_COLORS[i] }} />
                          {m.name}
                        </span>
                        <span>
                          {m.value}% · {fmtInt(m.mt)} MT · ${fmtNum(m.fob)}/MT FOB
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-4 gap-2 mt-4 pt-3 border-t border-[#F0EEE8] text-center text-[11px]">
                    <div className="bg-[#FAF9F5] rounded p-1.5">
                      <div className="text-[#6B7280]">GNEWC</div>
                      <div className="font-bold font-mono-num">{genco.fuelMix2026.deliveries.gnewc}</div>
                    </div>
                    <div className="bg-[#FAF9F5] rounded p-1.5">
                      <div className="text-[#6B7280]">ICI4</div>
                      <div className="font-bold font-mono-num">{genco.fuelMix2026.deliveries.ici4}</div>
                    </div>
                    <div className="bg-[#FAF9F5] rounded p-1.5">
                      <div className="text-[#6B7280]">COMBI</div>
                      <div className="font-bold font-mono-num">{genco.fuelMix2026.deliveries.combi}</div>
                    </div>
                    <div className="bg-[#FAF9F5] rounded p-1.5">
                      <div className="text-[#6B7280]">OTHERS</div>
                      <div className="font-bold font-mono-num">{genco.fuelMix2026.deliveries.others}</div>
                    </div>
                  </div>
                </div>
              )}

              {genco.beginningInventory && (
                <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
                  <h3 className="text-sm font-bold text-[#14171A] mb-1">
                    Beginning Coal Inventory (2022–2026)
                  </h3>
                  <p className="text-xs text-[#6B7280] mb-3">
                    Carried-over inventory volume (MT) and book value (PhP) from 1. Input
                  </p>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={genco.beginningInventory} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                        <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#5C6470' }} />
                        <YAxis tick={{ fontSize: 10, fill: '#5C6470' }} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
                        <Tooltip formatter={(v) => [`${fmtInt(Number(v))} MT`, 'Volume']} />
                        <Bar dataKey="mt" name="Inventory (MT)" fill="#0F766E" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <table className="w-full text-xs mt-3 border-collapse font-mono-num">
                    <thead>
                      <tr className="border-b border-[#E2DFD7] text-[10px] uppercase text-[#6B7280]">
                        <th className="text-left py-1.5 font-sans">Year</th>
                        <th className="text-right py-1.5">Volume (MT)</th>
                        <th className="text-right py-1.5">Value (PhP M)</th>
                        <th className="text-right py-1.5">Implied PhP/MT</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F1EB]">
                      {genco.beginningInventory.map((inv) => (
                        <tr key={inv.year}>
                          <td className="py-1.5 font-sans font-medium">{inv.year}</td>
                          <td className="py-1.5 text-right">{fmtInt(inv.mt)}</td>
                          <td className="py-1.5 text-right">₱{fmtNum(inv.php / 1e6, 1)}M</td>
                          <td className="py-1.5 text-right">
                            {inv.mt > 0 ? `₱${fmtInt(inv.php / inv.mt)}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'notes' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#E2DFD7] rounded-xl p-5">
                <h3 className="text-sm font-bold text-[#14171A] mb-3">
                  Plant &amp; Billing Notes ({genco.name})
                </h3>
                <ul className="space-y-2 text-xs text-[#374151] list-disc pl-5">
                  {genco.notes.map((n, idx) => (
                    <li key={idx} className="leading-relaxed">{n}</li>
                  ))}
                </ul>
              </div>
              <div className="bg-white border border-[#E2DFD7] rounded-xl p-5">
                <h3 className="text-sm font-bold text-[#14171A] mb-3">
                  Macro &amp; Forex Assumptions (Workbook-Wide)
                </h3>
                <ul className="space-y-2 text-xs text-[#374151] list-disc pl-5">
                  {forexNotes.map((n, idx) => (
                    <li key={idx} className="leading-relaxed">{n}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
