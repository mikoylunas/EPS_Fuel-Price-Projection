import { Fragment } from 'react';
import { Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FuelDashboardDataset } from '../types/fuel';
import { fmtNum, fmtPct } from '../utils/formatters';

interface PrintBriefViewProps {
  dataset: FuelDashboardDataset;
  onSelectGenCo: (id: 'PEDC' | 'CEDC' | 'TPC1A' | 'MGENRES' | 'PPC' | 'MORE') => void;
}

export function PrintBriefView({ dataset, onSelectGenCo }: PrintBriefViewProps) {
  const { metadata, gencos, benchmarks } = dataset;

  const pedc = gencos.find((g) => g.id === 'PEDC')!;
  const cedc = gencos.find((g) => g.id === 'CEDC')!;
  const tpc = gencos.find((g) => g.id === 'TPC1A')!;
  const mgen = gencos.find((g) => g.id === 'MGENRES')!;
  const ppc = gencos.find((g) => g.id === 'PPC')!;

  const summaryRows = [
    { label: 'PEDC 1&2', series: pedc.subUnits.find((s) => s.id === 'PEDC_12')!.series },
    { label: 'PEDC 3', series: pedc.subUnits.find((s) => s.id === 'PEDC_3')!.series },
    { label: 'PEDC', series: pedc.primarySeries },
    { label: 'CEDC', series: cedc.primarySeries },
    { label: 'TPC1A', series: tpc.primarySeries },
    { label: 'MGEN RES (Existing)', series: mgen.subUnits.find((s) => s.id === 'MGEN_EXISTING')!.series },
    { label: 'MGEN RES (Fixed)', series: mgen.subUnits.find((s) => s.id === 'MGEN_FIXED')!.series },
  ];

  // Columns from Dec '25 to Mar '27 (matching Print_Sheet rows 202-210)
  const monthCols = pedc.primarySeries
    .filter((p) => p.dateKey >= '2025-12' && p.dateKey <= '2027-03')
    .map((p) => ({ dateKey: p.dateKey, label: p.label, status: p.status }));

  const coalTableCols = benchmarks.coalIndices.filter(
    (c) => c.dateKey >= '2026-01' && c.dateKey <= '2027-04'
  );

  const actualVsForecastPanels = [
    { id: 'PEDC' as const, title: 'PEDC', rows: pedc.accuracySeries ?? [] },
    { id: 'CEDC' as const, title: 'CEDC', rows: cedc.accuracySeries ?? [] },
    { id: 'PEDC' as const, title: 'PEDC 1&2', rows: pedc.subUnits.find((s) => s.id === 'PEDC_12')?.accuracySeries ?? [] },
    { id: 'TPC1A' as const, title: 'TPC1A', rows: tpc.accuracySeries ?? [] },
    { id: 'PEDC' as const, title: 'PEDC 3', rows: pedc.subUnits.find((s) => s.id === 'PEDC_3')?.accuracySeries ?? [] },
    { id: 'MGENRES' as const, title: 'MGEN RES / GESC', rows: mgen.accuracySeries ?? [] },
  ];

  const mixCards = [pedc, mgen, cedc, tpc].filter((g) => g.fuelMix2026);

  return (
    <div className="space-y-6">
      {/* Banner matching Print_Sheet header */}
      <div className="bg-white border border-[#D8D4C9] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 print-break-inside-avoid">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#0F766E]">
            Print_Sheet Reference Mode · Executive Briefing
          </div>
          <h2 className="font-editorial text-3xl text-[#14171A] mt-0.5">{metadata.title}</h2>
          <p className="text-xs text-[#5C6470] mt-1">
            Coal Delivery Report: {metadata.coalDeliveryDate} · BSP Spot FX: ₱{fmtNum(metadata.latestForex, 3)}/USD (as of {metadata.forexAsOfDate})
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#14171A] text-white text-xs font-semibold hover:bg-[#2A2E33] cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          Print / Save as PDF
        </button>
      </div>

      {/* Section 1: Fuel Cost Forecast Table (PhP/kWh) */}
      <section className="bg-white border border-[#D8D4C9] rounded-xl p-5 print-break-inside-avoid">
        <h3 className="text-sm font-bold uppercase tracking-wider text-[#14171A] mb-3">
          1. Fuel Cost Forecast, PhP/kWh (Dec 2025 – Mar 2027)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse font-mono-num">
            <thead>
              <tr className="border-b border-[#D8D4C9] bg-[#F8F7F4] text-[#5C6470]">
                <th className="text-left py-2 px-2 font-sans font-semibold sticky left-0 bg-[#F8F7F4]">GenCo / Unit</th>
                {monthCols.map((m) => (
                  <th key={m.dateKey} className="text-right py-1.5 px-1.5">
                    <div>{m.label}</div>
                    <div className="text-[9px] font-normal uppercase text-[#9CA3AF]">{m.status.slice(0, 3)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EEE8]">
              {summaryRows.map((r) => {
                const map = new Map(r.series.map((p) => [p.dateKey, p.value]));
                return (
                  <tr key={r.label} className="hover:bg-[#FAF9F5]">
                    <td className="py-1.5 px-2 font-sans font-semibold text-[#14171A] sticky left-0 bg-white">
                      {r.label}
                    </td>
                    {monthCols.map((m) => (
                      <td
                        key={m.dateKey}
                        className={`py-1.5 px-1.5 text-right ${
                          m.status === 'Forecast'
                            ? 'text-[#1D4ED8] font-medium'
                            : m.status === 'Estimate'
                            ? 'text-[#B45309] font-medium'
                            : 'text-[#14171A]'
                        }`}
                      >
                        {fmtNum(map.get(m.dateKey))}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Coal Index + 2026 Fuel Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 print-break-inside-avoid">
        <section className="lg:col-span-7 bg-white border border-[#D8D4C9] rounded-xl p-5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#14171A] mb-3">
            2. Coal Index (GNEWC, ICI4 &amp; ICI3 — USD/MT)
          </h3>
          <div className="h-52 w-full mb-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={coalTableCols} margin={{ top: 6, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#5C6470' }} />
                <YAxis tick={{ fontSize: 10, fill: '#5C6470' }} tickFormatter={(v: number) => `$${v}`} />
                <Tooltip formatter={(v) => [`$${fmtNum(Number(v))}/MT`, '']} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="gnewc" name="GNEWC" stroke="#0F766E" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="ici3" name="ICI3 (5,000 GAR)" stroke="#B45309" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="ici4" name="ICI4 (4,200 GAR)" stroke="#1D4ED8" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] border-collapse font-mono-num">
              <thead>
                <tr className="border-b border-[#D8D4C9] text-[#6B7280]">
                  <th className="text-left py-1 font-sans">Index</th>
                  {coalTableCols.slice(0, 10).map((c) => (
                    <th key={c.dateKey} className="text-right py-1 px-1">{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EEE8]">
                <tr>
                  <td className="py-1 font-sans font-semibold">GNEWC</td>
                  {coalTableCols.slice(0, 10).map((c) => <td key={c.dateKey} className="py-1 px-1 text-right">{fmtNum(c.gnewc)}</td>)}
                </tr>
                <tr>
                  <td className="py-1 font-sans font-semibold">ICI4 (4,200)</td>
                  {coalTableCols.slice(0, 10).map((c) => <td key={c.dateKey} className="py-1 px-1 text-right">{fmtNum(c.ici4)}</td>)}
                </tr>
                <tr>
                  <td className="py-1 font-sans font-semibold">ICI3 (5,000)</td>
                  {coalTableCols.slice(0, 10).map((c) => <td key={c.dateKey} className="py-1 px-1 text-right">{fmtNum(c.ici3)}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#D8D4C9] rounded-xl p-5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#14171A] mb-3">
            3. % Share Fuel Mix for 2026
          </h3>
          <div className="grid grid-cols-2 gap-3">
            {mixCards.map((g) => (
              <div
                key={g.id}
                onClick={() => onSelectGenCo(g.id)}
                className="border border-[#E2DFD7] rounded-lg p-3 bg-[#FAF9F5] cursor-pointer hover:border-[#0F766E]"
              >
                <div className="text-xs font-bold text-[#14171A] mb-1.5">{g.name}</div>
                <div className="space-y-1 text-[11px] font-mono-num">
                  <div className="flex justify-between">
                    <span className="text-[#0F766E] font-sans">GNEWC</span>
                    <span>{fmtPct(g.fuelMix2026?.gnewcPct)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#1D4ED8] font-sans">ICI4</span>
                    <span>{fmtPct(g.fuelMix2026?.ici4Pct)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#B45309] font-sans">Others/Fixed</span>
                    <span>{fmtPct(g.fuelMix2026?.othersPct)}</span>
                  </div>
                </div>
                <div className="text-[10px] text-[#6B7280] mt-2 pt-1.5 border-t border-[#E5E2D9]">
                  {g.fuelMix2026?.deliveries.total} deliveries in 2026
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Section 4: Liquid Fuel (PPC) + Brent & Henry Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print-break-inside-avoid">
        <section className="bg-white border border-[#D8D4C9] rounded-xl p-5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#14171A] mb-3">
            4. Liquid Fuel — PPC Nabas &amp; New Washington (PhP/L)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] border-collapse font-mono-num">
              <thead>
                <tr className="border-b border-[#D8D4C9] text-[#6B7280]">
                  <th className="text-left py-1.5 font-sans">Plant / Grade</th>
                  {ppc.liquidPlants?.[0].points.slice(-8).map((p) => (
                    <th key={p.dateKey} className="text-right py-1.5 px-1">{p.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EEE8]">
                {(['hfo', 'do', 'lfo'] as const).map((grade) => (
                  <Fragment key={grade}>
                    <tr>
                      <td className="py-1 font-sans font-semibold">Nabas {grade.toUpperCase()}</td>
                      {ppc.liquidPlants?.[0].points.slice(-8).map((p) => (
                        <td key={p.dateKey} className="py-1 px-1 text-right">{fmtNum(p[grade])}</td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-1 font-sans text-[#4B5563]">New Wash {grade.toUpperCase()}</td>
                      {ppc.liquidPlants?.[1].points.slice(-8).map((p) => (
                        <td key={p.dateKey} className="py-1 px-1 text-right">{fmtNum(p[grade])}</td>
                      ))}
                    </tr>
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-[#D8D4C9] rounded-xl p-5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#14171A] mb-3">
            5. Brent ($/Bbl) &amp; Henry Hub ($/MBtu)
          </h3>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={benchmarks.oilAndGas.filter((o) => o.dateKey >= '2026-02')}
                margin={{ top: 6, right: 10, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#5C6470' }} />
                <YAxis yAxisId="l" tick={{ fontSize: 10, fill: '#0F766E' }} />
                <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 10, fill: '#B45309' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line yAxisId="l" type="monotone" dataKey="brent" name="Brent ($/Bbl)" stroke="#0F766E" strokeWidth={2} dot={false} />
                <Line yAxisId="r" type="monotone" dataKey="henryHub" name="Henry Hub ($/MBtu)" stroke="#B45309" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Section 6: Actual vs Forecast (6-panel grid matching Print_Sheet) */}
      <section className="bg-white border border-[#D8D4C9] rounded-xl p-5 print-break-before">
        <h3 className="text-sm font-bold uppercase tracking-wider text-[#14171A] mb-4">
          6. Actual vs. Forecast (SRMC, EPS Forecast &amp; Latest Inventory Projection)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {actualVsForecastPanels.map((panel) => {
            const slice = panel.rows.slice(-10).map((r) => ({
              label: r.label,
              srmc: r.latestSrmc,
              eps: r.epsForecast,
              nov27: r.currentForecast,
              actual: r.actual,
            }));
            return (
              <div
                key={panel.title}
                onClick={() => onSelectGenCo(panel.id)}
                className="border border-[#E2DFD7] rounded-lg p-3 cursor-pointer hover:border-[#0F766E]"
              >
                <div className="text-xs font-bold text-[#14171A] mb-2">{panel.title} (PhP/kWh)</div>
                <div className="h-36 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={slice} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" />
                      <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#6B7280' }} />
                      <YAxis domain={['auto', 'auto']} tick={{ fontSize: 9, fill: '#6B7280' }} />
                      <Tooltip />
                      <Bar dataKey="srmc" name="Latest SRMC" fill="#94A3B8" />
                      <Bar dataKey="eps" name="EPS Forecast" fill="#1D4ED8" />
                      <Bar dataKey="nov27" name="Nov 27 Forecast" fill="#0F766E" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footnotes matching Print_Sheet rows 211-218 */}
      <section className="bg-white border border-[#D8D4C9] rounded-xl p-5 text-xs text-[#374151] space-y-2 print-break-inside-avoid">
        <h3 className="font-bold uppercase tracking-wider text-[#14171A]">Notes &amp; Forex Assumptions</h3>
        {metadata.printNotes.map((n, i) => (
          <p key={i}>{n}</p>
        ))}
        <div className="pt-2 border-t border-[#F0EEE8]">
          <strong className="text-[#14171A]">Assumptions on Forex:</strong>
          <ul className="list-disc pl-5 mt-1 space-y-1">
            {metadata.forexNotes.map((fn, i) => (
              <li key={i}>{fn}</li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
