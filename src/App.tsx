import { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Filter,
  LayoutGrid,
  Printer,
  RotateCcw,
  Upload,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import defaultDatasetJson from './data/defaultDataset.json';
import { GenCoCard } from './components/GenCoCard';
import { GenCoDrawer } from './components/GenCoDrawer';
import { KpiStrip } from './components/KpiStrip';
import { PortfolioCharts } from './components/PortfolioCharts';
import { PrintBriefView } from './components/PrintBriefView';
import type { FuelDashboardDataset, GenCoId, GenCoProfile } from './types/fuel';
import { fmtNum } from './utils/formatters';
import { parseFuelWorkbook } from './utils/parseWorkbook';

const defaultDataset = defaultDatasetJson as FuelDashboardDataset;

type ViewMode = 'executive' | 'print';
type PortfolioFilter = 'ALL' | GenCoProfile['portfolio'];

export function App() {
  const [dataset, setDataset] = useState<FuelDashboardDataset>(defaultDataset);
  const [viewMode, setViewMode] = useState<ViewMode>('executive');
  const [portfolioFilter, setPortfolioFilter] = useState<PortfolioFilter>('ALL');
  const [pinnedIds, setPinnedIds] = useState<GenCoId[]>([]);
  const [selectedSubUnits, setSelectedSubUnits] = useState<Record<string, string>>(() =>
    Object.fromEntries(defaultDataset.gencos.map((g) => [g.id, g.subUnits[0].id]))
  );
  const [drawerState, setDrawerState] = useState<{
    gencoId: GenCoId;
    subUnitId: string;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const isCustomLoaded =
    dataset.metadata.sourceFileName !== defaultDataset.metadata.sourceFileName ||
    dataset !== defaultDataset;

  const handleFile = async (file: File) => {
    setUploadError(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const parsed = parseFuelWorkbook(wb, file.name);
      setDataset(parsed);
      setSelectedSubUnits(
        Object.fromEntries(parsed.gencos.map((g) => [g.id, g.subUnits[0].id]))
      );
      setDrawerState(null);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? `Could not parse "${file.name}": ${err.message}`
          : `Could not parse "${file.name}". Please ensure it follows the EPS Fuel Price Projection workbook layout.`
      );
    }
  };

  const togglePin = (id: GenCoId) => {
    setPinnedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const filteredGencos =
    portfolioFilter === 'ALL'
      ? dataset.gencos
      : dataset.gencos.filter((g) => g.portfolio === portfolioFilter);

  const activeDrawerGenco = drawerState
    ? dataset.gencos.find((g) => g.id === drawerState.gencoId) ?? null
    : null;

  return (
    <div
      className="min-h-screen bg-[#F6F5F0] text-[#14171A] relative"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const f = e.dataTransfer.files?.[0];
        if (f) void handleFile(f);
      }}
    >
      {/* Drag-and-drop overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 bg-[#0F766E]/15 backdrop-blur-xs border-4 border-dashed border-[#0F766E] flex items-center justify-center pointer-events-none">
          <div className="bg-white rounded-2xl px-8 py-6 shadow-xl border border-[#0F766E] text-center">
            <FileSpreadsheet className="w-10 h-10 text-[#0F766E] mx-auto mb-2" />
            <div className="text-base font-bold text-[#14171A]">
              Drop Weekly EPS Fuel Price Workbook (.xlsm / .xlsx)
            </div>
            <p className="text-xs text-[#5C6470] mt-1">
              All GenCo cards, benchmarks, and Print_Sheet tables will refresh immediately
            </p>
          </div>
        </div>
      )}

      {/* Top Executive Masthead */}
      <header className="bg-white border-b border-[#E2DFD7] sticky top-0 z-30 no-print">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#14171A] text-white flex items-center justify-center font-editorial text-lg font-bold">
              E
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#14171A]">
                  EPS Fuel Price Projection
                </h1>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F3F1EB] text-[#374151] border border-[#E2DFD7]">
                  As of {dataset.metadata.asOfLabel}
                </span>
                <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                  BSP FX: ₱{fmtNum(dataset.metadata.latestForex, 3)}/$
                </span>
              </div>
              <p className="text-[11px] text-[#6B7280]">
                Source: {dataset.metadata.sourceFileName} · Finance Actuals: Oct &apos;26 · Coal Delivery Report: {dataset.metadata.coalDeliveryDate}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle */}
            <div className="inline-flex rounded-lg bg-[#F3F1EB] p-0.5 border border-[#E2DFD7]">
              <button
                type="button"
                onClick={() => setViewMode('executive')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'executive'
                    ? 'bg-white text-[#14171A] shadow-xs'
                    : 'text-[#5C6470] hover:text-[#14171A]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Executive View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('print')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'print'
                    ? 'bg-white text-[#14171A] shadow-xs'
                    : 'text-[#5C6470] hover:text-[#14171A]'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                Print_Sheet Brief
              </button>
            </div>

            {/* Workbook Upload */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsm,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0B5B55] transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Refresh .xlsm
            </button>

            {isCustomLoaded && (
              <button
                type="button"
                onClick={() => {
                  setDataset(defaultDataset);
                  setSelectedSubUnits(
                    Object.fromEntries(defaultDataset.gencos.map((g) => [g.id, g.subUnits[0].id]))
                  );
                  setUploadError(null);
                }}
                title="Reset to built-in Nov 27, 2026 snapshot"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D8D4C9] bg-white text-xs font-medium text-[#4B5563] hover:bg-[#F3F1EB] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        {uploadError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs flex items-center justify-between">
            <span>{uploadError}</span>
            <button
              type="button"
              onClick={() => setUploadError(null)}
              className="font-semibold underline ml-4 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {viewMode === 'print' ? (
          <PrintBriefView
            dataset={dataset}
            onSelectGenCo={(id) =>
              setDrawerState({
                gencoId: id,
                subUnitId: selectedSubUnits[id] ?? dataset.gencos.find((g) => g.id === id)!.subUnits[0].id,
              })
            }
          />
        ) : (
          <>
            {/* 1. Executive KPI Strip */}
            <KpiStrip dataset={dataset} />

            {/* 2. Generation Companies Interactive Grid */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#14171A]">
                    Generation Companies — Interactive Portfolio Actions
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Switch sub-units/contracts inline, pin GenCos to compare, export CSV, or open Deep-Dive Drill-Down
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-[#6B7280] mr-1" />
                  {(
                    [
                      ['ALL', `All (${dataset.gencos.length})`],
                      ['MThermal Coal', 'MThermal Coal'],
                      ['MGEN RES', 'MGEN RES'],
                      ['Liquid Fuel', 'PPC Liquid'],
                      ['Distribution PPA', 'MORE PPA'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPortfolioFilter(key)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                        portfolioFilter === key
                          ? 'bg-[#14171A] text-white'
                          : 'bg-white text-[#4B5563] border border-[#E2DFD7] hover:bg-[#EFECE4]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}

                  {pinnedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPinnedIds([])}
                      className="px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 cursor-pointer ml-1"
                    >
                      Clear Pinned ({pinnedIds.length})
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredGencos.map((genco) => {
                  const subId = selectedSubUnits[genco.id] ?? genco.subUnits[0].id;
                  return (
                    <GenCoCard
                      key={genco.id}
                      genco={genco}
                      selectedSubUnitId={subId}
                      onSelectSubUnit={(nextId) =>
                        setSelectedSubUnits((prev) => ({ ...prev, [genco.id]: nextId }))
                      }
                      isPinned={pinnedIds.includes(genco.id)}
                      onTogglePin={() => togglePin(genco.id)}
                      onOpenDrillDown={(openSubId) =>
                        setDrawerState({ gencoId: genco.id, subUnitId: openSubId })
                      }
                    />
                  );
                })}
              </div>
            </section>

            {/* 3. Portfolio Charts, Benchmarks & Accuracy Scorecard */}
            <PortfolioCharts
              dataset={dataset}
              pinnedIds={pinnedIds}
              selectedSubUnits={selectedSubUnits}
              onSelectGenCo={(id) =>
                setDrawerState({
                  gencoId: id,
                  subUnitId: selectedSubUnits[id] ?? dataset.gencos.find((g) => g.id === id)!.subUnits[0].id,
                })
              }
            />
          </>
        )}
      </main>

      {/* GenCo Deep-Dive Slide-Over Drawer */}
      {activeDrawerGenco && drawerState && (
        <GenCoDrawer
          genco={activeDrawerGenco}
          initialSubUnitId={drawerState.subUnitId}
          forexNotes={dataset.metadata.forexNotes}
          onClose={() => setDrawerState(null)}
        />
      )}
    </div>
  );
}

export default App;
