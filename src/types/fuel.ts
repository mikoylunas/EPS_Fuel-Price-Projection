export type GenCoId = 'PEDC' | 'CEDC' | 'TPC1A' | 'MGENRES' | 'PPC' | 'MORE';

export interface MonthlyPoint {
  dateKey: string; // e.g. "2026-10"
  label: string; // e.g. "Oct '26"
  status: string; // "Actual" | "Estimate" | "Forecast"
  value: number | null;
}

export interface AccuracyRow {
  dateKey: string;
  label: string;
  latestSrmc: number | null;
  vom: number | null;
  srmcPlusVom: number | null;
  epsForecast: number | null;
  currentForecast: number | null;
  fixedForecast?: number | null;
  actual: number | null;
  mape: number | null;
  mapeBenchmark: number | null;
}

export interface FuelMix2026 {
  gnewcPct: number;
  ici4Pct: number;
  othersPct: number;
  gnewcMt: number;
  ici4Mt: number;
  othersMt: number;
  gnewcFob: number;
  ici4Fob: number;
  othersFob: number;
  deliveries: {
    gnewc: number;
    ici4: number;
    combi: number;
    others: number;
    total: number;
  };
}

export interface SubUnitSeries {
  id: string;
  label: string;
  description: string;
  unitLabel: string;
  series: MonthlyPoint[];
  nfrSeries?: MonthlyPoint[];
  unitCostSeries?: MonthlyPoint[];
  accuracySeries?: AccuracyRow[];
}

export interface LiquidPlantRates {
  plant: 'Nabas' | 'New Washington';
  points: {
    dateKey: string;
    label: string;
    status: string;
    hfo: number | null;
    do: number | null;
    lfo: number | null;
    phpPerKwh: number | null;
  }[];
}

export interface BeginningInventoryRow {
  year: string;
  mt: number;
  php: number;
}

export interface GenCoProfile {
  id: GenCoId;
  name: string;
  fullName: string;
  portfolio: 'MThermal Coal' | 'MGEN RES' | 'Liquid Fuel' | 'Distribution PPA';
  fuelType: string;
  unitLabel: string;
  primarySeries: MonthlyPoint[];
  subUnits: SubUnitSeries[];
  nfrSeries?: MonthlyPoint[];
  unitCostSeries?: MonthlyPoint[];
  accuracySeries?: AccuracyRow[];
  fuelMix2026?: FuelMix2026;
  liquidPlants?: LiquidPlantRates[];
  beginningInventory?: BeginningInventoryRow[];
  notes: string[];
}

export interface CoalIndexPoint {
  dateKey: string;
  label: string;
  status: string;
  gnewc: number | null;
  gnewcNov20?: number | null;
  gnewcOct16?: number | null;
  gnewcMore?: number | null;
  ici4: number | null;
  ici4Nov20?: number | null;
  ici4Oct16?: number | null;
  ici4More?: number | null;
  ici3: number | null;
  ici3Nov20?: number | null;
  ici3Oct16?: number | null;
}

export interface OilGasPoint {
  dateKey: string;
  label: string;
  status: string;
  brent: number | null;
  brentPrev?: number | null;
  brentSep?: number | null;
  henryHub: number | null;
  henryHubPrev?: number | null;
  henryHubSep?: number | null;
}

export interface ForexPoint {
  dateKey: string;
  label: string;
  rate: number;
}

export interface ReportMetadata {
  title: string;
  asOfLabel: string;
  sourceFileName: string;
  coalDeliveryDate: string;
  prevWeekDate: string;
  prevMonthDate: string;
  financeActualDate: string;
  forexAsOfDate: string;
  latestForex: number;
  prevForex: number;
  printNotes: string[];
  forexNotes: string[];
}

export interface FuelDashboardDataset {
  metadata: ReportMetadata;
  gencos: GenCoProfile[];
  benchmarks: {
    coalIndices: CoalIndexPoint[];
    oilAndGas: OilGasPoint[];
    forex: ForexPoint[];
  };
}
