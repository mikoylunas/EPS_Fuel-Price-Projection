import * as XLSX from 'xlsx';
import type {
  AccuracyRow,
  BeginningInventoryRow,
  CoalIndexPoint,
  ForexPoint,
  FuelDashboardDataset,
  FuelMix2026,
  GenCoProfile,
  LiquidPlantRates,
  MonthlyPoint,
  OilGasPoint,
} from '../types/fuel';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function excelSerialToDate(serial: number): Date {
  // Excel epoch is 1899-12-30 (accounts for 1900 leap year bug)
  const utcMs = Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000;
  return new Date(utcMs);
}

function formatMonthMeta(raw: unknown): { dateKey: string; label: string } | null {
  if (typeof raw === 'number' && raw > 30000 && raw < 70000) {
    const d = excelSerialToDate(raw);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    return {
      dateKey: `${y}-${String(m + 1).padStart(2, '0')}`,
      label: `${MONTHS_SHORT[m]} '${String(y).slice(-2)}`,
    };
  }
  if (raw instanceof Date) {
    const y = raw.getFullYear();
    const m = raw.getMonth();
    return {
      dateKey: `${y}-${String(m + 1).padStart(2, '0')}`,
      label: `${MONTHS_SHORT[m]} '${String(y).slice(-2)}`,
    };
  }
  return null;
}

function formatFullDate(raw: unknown): string {
  if (typeof raw === 'number' && raw > 30000 && raw < 70000) {
    const d = excelSerialToDate(raw);
    return `${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  }
  if (typeof raw === 'string') return raw.trim();
  return '';
}

function num(val: unknown, zeroAsNull = false): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return null;
    if (zeroAsNull && val === 0) return null;
    return val;
  }
  if (typeof val === 'string') {
    if (val.startsWith('#')) return null;
    const parsed = Number(val.replace(/,/g, ''));
    if (!Number.isFinite(parsed)) return null;
    if (zeroAsNull && parsed === 0) return null;
    return parsed;
  }
  return null;
}

function str(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function cell(ws: XLSX.WorkSheet | undefined, addr: string): unknown {
  if (!ws) return undefined;
  return ws[addr]?.v;
}

function rc(ws: XLSX.WorkSheet | undefined, r: number, c: number): unknown {
  if (!ws) return undefined;
  const addr = XLSX.utils.encode_cell({ r: r - 1, c: c - 1 });
  return ws[addr]?.v;
}

function normalizeStatus(raw: string): string {
  const low = raw.toLowerCase();
  if (low.includes('actual')) return 'Actual';
  if (low.includes('est')) return 'Estimate';
  if (low.includes('fore')) return 'Forecast';
  return raw || 'Actual';
}

function readRowSeries(
  ws: XLSX.WorkSheet | undefined,
  dateRow: number,
  statusRow: number,
  dataRow: number,
  startCol: number,
  endCol: number,
  zeroAsNull = true,
  statusOverrides?: Map<string, string>
): MonthlyPoint[] {
  const out: MonthlyPoint[] = [];
  for (let c = startCol; c <= endCol; c++) {
    const meta = formatMonthMeta(rc(ws, dateRow, c));
    if (!meta) continue;
    const rawStatus = normalizeStatus(str(rc(ws, statusRow, c)));
    const status = statusOverrides?.get(meta.dateKey) || rawStatus;
    out.push({
      dateKey: meta.dateKey,
      label: meta.label,
      status,
      value: num(rc(ws, dataRow, c), zeroAsNull),
    });
  }
  return out;
}

function extractFuelMix(
  ws: XLSX.WorkSheet | undefined,
  cols: {
    mtGnewc: string;
    mtIci4: string;
    mtOthers: string;
    fobGnewc: string;
    fobIci4: string;
    fobOthers: string;
    pctGnewc: string;
    pctIci4: string;
    pctOthers: string;
    delivCol: string;
  }
): FuelMix2026 | undefined {
  if (!ws) return undefined;
  const gnewcPct = num(cell(ws, cols.pctGnewc)) ?? 0;
  const ici4Pct = num(cell(ws, cols.pctIci4)) ?? 0;
  const othersPct = num(cell(ws, cols.pctOthers)) ?? 0;
  return {
    gnewcPct,
    ici4Pct,
    othersPct,
    gnewcMt: num(cell(ws, cols.mtGnewc)) ?? 0,
    ici4Mt: num(cell(ws, cols.mtIci4)) ?? 0,
    othersMt: num(cell(ws, cols.mtOthers)) ?? 0,
    gnewcFob: num(cell(ws, cols.fobGnewc)) ?? 0,
    ici4Fob: num(cell(ws, cols.fobIci4)) ?? 0,
    othersFob: num(cell(ws, cols.fobOthers)) ?? 0,
    deliveries: {
      gnewc: num(cell(ws, `${cols.delivCol}13`)) ?? 0,
      ici4: num(cell(ws, `${cols.delivCol}14`)) ?? 0,
      combi: num(cell(ws, `${cols.delivCol}15`)) ?? 0,
      others: num(cell(ws, `${cols.delivCol}16`)) ?? 0,
      total: num(cell(ws, `${cols.delivCol}17`)) ?? 0,
    },
  };
}

function extractAccuracyTable(
  ws: XLSX.WorkSheet | undefined,
  startCol: number,
  isMgenRes = false
): AccuracyRow[] {
  if (!ws) return [];
  const rows: AccuracyRow[] = [];
  for (let r = 6; r <= 40; r++) {
    const meta = formatMonthMeta(rc(ws, r, 1));
    if (!meta) continue;
    const latestSrmc = num(rc(ws, r, startCol));
    const vom = num(rc(ws, r, startCol + 1));
    const srmcPlusVom = num(rc(ws, r, startCol + 2));
    const epsForecast = num(rc(ws, r, startCol + 3));
    const currentForecast = num(rc(ws, r, startCol + 4));
    const fixedForecast = isMgenRes ? num(rc(ws, r, startCol + 5)) : undefined;
    const actual = num(rc(ws, r, startCol + (isMgenRes ? 6 : 5)));
    const mape = num(rc(ws, r, startCol + (isMgenRes ? 7 : 6)));
    const mapeBenchmark = num(rc(ws, r, startCol + (isMgenRes ? 8 : 7)));

    if (
      latestSrmc === null &&
      epsForecast === null &&
      currentForecast === null &&
      actual === null
    ) {
      continue;
    }

    rows.push({
      dateKey: meta.dateKey,
      label: meta.label,
      latestSrmc,
      vom,
      srmcPlusVom,
      epsForecast,
      currentForecast,
      fixedForecast,
      actual,
      mape,
      mapeBenchmark,
    });
  }
  return rows;
}

function extractBeginningInventory(
  wsInput: XLSX.WorkSheet | undefined,
  mtRow: number,
  phpRow: number
): BeginningInventoryRow[] {
  if (!wsInput) return [];
  const years = ['2022', '2023', '2024', '2025', '2026'];
  const cols = [2, 3, 4, 5, 6]; // B..F
  return cols.map((c, idx) => {
    const headerMeta = formatMonthMeta(rc(wsInput, 10, c));
    const yr = headerMeta ? headerMeta.dateKey.slice(0, 4) : years[idx];
    return {
      year: yr,
      mt: num(rc(wsInput, mtRow, c)) ?? 0,
      php: num(rc(wsInput, phpRow, c)) ?? 0,
    };
  });
}

export function parseFuelWorkbook(
  wb: XLSX.WorkBook,
  sourceFileName = 'EPS_Fuel Price Projection_Nov 27, 2026_Internal.xlsm'
): FuelDashboardDataset {
  const wsPrint = wb.Sheets['Print_Sheet'];
  const wsInput = wb.Sheets['1. Input'];
  const wsChart = wb.Sheets['A. Chart Summary'];
  const wsLiq = wb.Sheets['B. Summary_LiqFuel'];
  const wsCoal = wb.Sheets['C. Summary_CoalFuel'];
  const wsAcc = wb.Sheets['D. Summary_Fuel Cost'];
  const wsCedc = wb.Sheets['MThermal_CEDC'];
  const wsTpc = wb.Sheets['MThermal_TPC1A'];
  const wsPedc = wb.Sheets['MThermal_PEDC'];
  const wsMgenExisting = wb.Sheets['MGENRES_Existing'];
  const wsMgenBlended = wb.Sheets['MGENRES_Blended'];

  // Status overrides from Print_Sheet summary table (rows 202-203: actual / estimate / forecast)
  const statusMap = new Map<string, string>();
  for (let c = 3; c <= 18; c++) {
    const meta = formatMonthMeta(rc(wsPrint, 202, c));
    if (meta) {
      statusMap.set(meta.dateKey, normalizeStatus(str(rc(wsPrint, 203, c))));
    }
  }

  // Metadata
  const rawTitle = str(cell(wsPrint, 'T4')) || 'Weekly Fuel Price Projection as of November 27, 2026';
  const asOfMatch = rawTitle.match(/as of\s+(.+)$/i);
  const asOfLabel = asOfMatch ? asOfMatch[1].trim() : formatFullDate(cell(wsInput, 'B3'));

  const printNotes: string[] = [];
  for (const addr of ['C211', 'C212', 'C217', 'C218']) {
    const t = str(cell(wsPrint, addr));
    if (t) printNotes.push(t);
  }

  const forexNotes: string[] = [];
  for (const addr of ['C214', 'C215', 'C216']) {
    const t = str(cell(wsPrint, addr));
    if (t) forexNotes.push(t.replace(/^>\s*/, ''));
  }

  // Forex series from 1. Input rows 26-27
  const forex: ForexPoint[] = [];
  for (let c = 2; c <= 26; c++) {
    const meta = formatMonthMeta(rc(wsInput, 26, c));
    const rate = num(rc(wsInput, 27, c));
    if (meta && rate !== null) {
      forex.push({ dateKey: meta.dateKey, label: meta.label, rate });
    }
  }
  const latestForex = num(cell(wsInput, 'C28')) ?? (forex[forex.length - 1]?.rate || 64.063);
  const prevForexMatch = forexNotes.join(' ').match(/from\s+([\d.]+)\s+PhP\/USD/i);
  const prevForex = prevForexMatch ? Number(prevForexMatch[1]) : 63.682;

  // Coal Indices from C. Summary_CoalFuel (rows 5..64) & Print_Sheet (rows 82..88)
  const coalStatusMap = new Map<string, string>();
  for (let c = 3; c <= 18; c++) {
    const meta = formatMonthMeta(rc(wsPrint, 82, c));
    if (meta) coalStatusMap.set(meta.dateKey, normalizeStatus(str(rc(wsPrint, 83, c))));
  }

  const coalIndices: CoalIndexPoint[] = [];
  for (let r = 5; r <= 64; r++) {
    const meta = formatMonthMeta(rc(wsCoal, r, 1));
    if (!meta) continue;
    // Keep from Jan 2025 onward so charts stay focused & executive
    if (meta.dateKey < '2025-01' || meta.dateKey > '2027-06') continue;
    const gnewcActual = num(rc(wsCoal, r, 5));
    const gnewcNov27 = num(rc(wsCoal, r, 4));
    const ici4Actual = num(rc(wsCoal, r, 10));
    const ici4Nov27 = num(rc(wsCoal, r, 9));
    const ici3Actual = num(rc(wsCoal, r, 15));
    const ici3Nov27 = num(rc(wsCoal, r, 14));

    const inferredStatus =
      coalStatusMap.get(meta.dateKey) ||
      (gnewcActual !== null ? 'Actual' : 'Forecast');

    coalIndices.push({
      dateKey: meta.dateKey,
      label: meta.label,
      status: inferredStatus,
      gnewc: gnewcNov27 ?? gnewcActual,
      gnewcNov20: num(rc(wsCoal, r, 3)),
      gnewcOct16: num(rc(wsCoal, r, 2)),
      gnewcMore: num(rc(wsCoal, r, 6)),
      ici4: ici4Nov27 ?? ici4Actual,
      ici4Nov20: num(rc(wsCoal, r, 8)),
      ici4Oct16: num(rc(wsCoal, r, 7)),
      ici4More: num(rc(wsCoal, r, 11)),
      ici3: ici3Nov27 ?? ici3Actual,
      ici3Nov20: num(rc(wsCoal, r, 13)),
      ici3Oct16: num(rc(wsCoal, r, 12)),
    });
  }

  // Brent & Henry Hub from C. Summary_CoalFuel (rows 72..143)
  const oilStatusMap = new Map<string, string>();
  for (let c = 4; c <= 17; c++) {
    const meta = formatMonthMeta(rc(wsPrint, 154, c));
    if (meta) oilStatusMap.set(meta.dateKey, normalizeStatus(str(rc(wsPrint, 155, c))));
  }
  const oilAndGas: OilGasPoint[] = [];
  for (let r = 72; r <= 143; r++) {
    const meta = formatMonthMeta(rc(wsCoal, r, 1));
    if (!meta || meta.dateKey < '2025-09' || meta.dateKey > '2027-06') continue;
    const brentActual = num(rc(wsCoal, r, 6));
    const brentNov10 = num(rc(wsCoal, r, 4));
    const hhActual = num(rc(wsCoal, r, 11));
    const hhNov10 = num(rc(wsCoal, r, 9));
    oilAndGas.push({
      dateKey: meta.dateKey,
      label: meta.label,
      status: oilStatusMap.get(meta.dateKey) || (brentActual !== null ? 'Actual' : 'Forecast'),
      brent: brentNov10 ?? brentActual,
      brentPrev: num(rc(wsCoal, r, 3)),
      brentSep: num(rc(wsCoal, r, 2)),
      henryHub: hhNov10 ?? hhActual,
      henryHubPrev: num(rc(wsCoal, r, 8)),
      henryHubSep: num(rc(wsCoal, r, 7)),
    });
  }

  // Fuel Cost (PhP/kWh), NFR (kg/kWh), Unit Cost (PhP/MT) from A. Chart Summary (cols C..S = 3..19)
  // Plus Print_Sheet row 210 (MGEN RES Fixed extends to Mar 2027 in Print_Sheet col R!)
  const mergeWithPrintRow = (chartSeries: MonthlyPoint[], printRow: number): MonthlyPoint[] => {
    const byKey = new Map<string, MonthlyPoint>();
    for (const pt of chartSeries) byKey.set(pt.dateKey, pt);
    for (let c = 3; c <= 18; c++) {
      const meta = formatMonthMeta(rc(wsPrint, 202, c));
      if (!meta) continue;
      const val = num(rc(wsPrint, printRow, c), true);
      const st = normalizeStatus(str(rc(wsPrint, 203, c)));
      const existing = byKey.get(meta.dateKey);
      if (existing) {
        existing.status = st || existing.status;
        if (existing.value === null && val !== null) existing.value = val;
      } else {
        byKey.set(meta.dateKey, { dateKey: meta.dateKey, label: meta.label, status: st, value: val });
      }
    }
    return Array.from(byKey.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  };

  const pedc12Fuel = mergeWithPrintRow(readRowSeries(wsChart, 25, 26, 27, 3, 19, true, statusMap), 204);
  const pedc3Fuel = mergeWithPrintRow(readRowSeries(wsChart, 25, 26, 28, 3, 19, true, statusMap), 205);
  const pedcFuel = mergeWithPrintRow(readRowSeries(wsChart, 25, 26, 29, 3, 19, true, statusMap), 206);
  const cedcFuel = mergeWithPrintRow(readRowSeries(wsChart, 25, 26, 30, 3, 19, true, statusMap), 207);
  const tpc1aFuel = mergeWithPrintRow(readRowSeries(wsChart, 25, 26, 31, 3, 19, true, statusMap), 208);
  const mgenBlendedFuel = readRowSeries(wsChart, 25, 26, 32, 3, 19, true, statusMap);
  const mgenExistingFuel = mergeWithPrintRow(readRowSeries(wsChart, 25, 26, 33, 3, 19, true, statusMap), 209);
  const mgenFixedFuel = mergeWithPrintRow(readRowSeries(wsChart, 25, 26, 34, 3, 19, true, statusMap), 210);
  const moreFormulaFuel = readRowSeries(wsChart, 25, 26, 35, 3, 19, true, statusMap);
  const moreCapFuel = readRowSeries(wsChart, 25, 26, 36, 3, 19, true, statusMap);

  const pedc12Nfr = readRowSeries(wsChart, 41, 42, 43, 3, 19, true, statusMap);
  const pedc3Nfr = readRowSeries(wsChart, 41, 42, 44, 3, 19, true, statusMap);
  const pedcNfr = readRowSeries(wsChart, 41, 42, 45, 3, 19, true, statusMap);
  const cedcNfr = readRowSeries(wsChart, 41, 42, 46, 3, 19, true, statusMap);
  const tpc1aNfr = readRowSeries(wsChart, 41, 42, 47, 3, 19, true, statusMap);
  const mgenExistingNfr = readRowSeries(wsChart, 41, 42, 48, 3, 19, true, statusMap);
  const mgenFixedNfr = readRowSeries(wsChart, 41, 42, 49, 3, 19, true, statusMap);
  const moreFormulaNfr = readRowSeries(wsChart, 41, 42, 50, 3, 19, true, statusMap);
  const moreCapNfr = readRowSeries(wsChart, 41, 42, 51, 3, 19, true, statusMap);

  const pedc12Unit = readRowSeries(wsChart, 65, 66, 67, 3, 19, true, statusMap);
  const pedc3Unit = readRowSeries(wsChart, 65, 66, 68, 3, 19, true, statusMap);
  const pedcUnit = readRowSeries(wsChart, 65, 66, 69, 3, 19, true, statusMap);
  const cedcUnit = readRowSeries(wsChart, 65, 66, 70, 3, 19, true, statusMap);
  const tpc1aUnit = readRowSeries(wsChart, 65, 66, 71, 3, 19, true, statusMap);
  const mgenExistingUnit = readRowSeries(wsChart, 65, 66, 72, 3, 19, true, statusMap);
  const mgenFixedUnit = readRowSeries(wsChart, 65, 66, 73, 3, 19, true, statusMap);

  // Accuracy tables (D. Summary_Fuel Cost)
  const pedcAcc = extractAccuracyTable(wsAcc, 2); // B..I
  const pedc12Acc = extractAccuracyTable(wsAcc, 10); // J..Q
  const pedc3Acc = extractAccuracyTable(wsAcc, 18); // R..Y
  const cedcAcc = extractAccuracyTable(wsAcc, 26); // Z..AG
  const tpc1aAcc = extractAccuracyTable(wsAcc, 34); // AH..AO
  const mgenAcc = extractAccuracyTable(wsAcc, 42, true); // AP..AX

  // Fuel Mix 2026 per Coal GenCo
  const pedcMix = extractFuelMix(wsPedc, {
    mtGnewc: 'BO6', mtIci4: 'BP6', mtOthers: 'BQ6',
    fobGnewc: 'BY8', fobIci4: 'BZ8', fobOthers: 'CA8',
    pctGnewc: 'BY10', pctIci4: 'BZ10', pctOthers: 'CA10',
    delivCol: 'CA',
  });
  const cedcMix = extractFuelMix(wsCedc, {
    mtGnewc: 'BI6', mtIci4: 'BJ6', mtOthers: 'BK6',
    fobGnewc: 'BS8', fobIci4: 'BT8', fobOthers: 'BU8',
    pctGnewc: 'BS10', pctIci4: 'BT10', pctOthers: 'BU10',
    delivCol: 'BU',
  });
  const tpcMix = extractFuelMix(wsTpc, {
    mtGnewc: 'BI6', mtIci4: 'BJ6', mtOthers: 'BK6',
    fobGnewc: 'BS8', fobIci4: 'BT8', fobOthers: 'BU8',
    pctGnewc: 'BS10', pctIci4: 'BT10', pctOthers: 'BU10',
    delivCol: 'BU',
  });
  const mgenMix = extractFuelMix(wsMgenBlended ?? wsMgenExisting, {
    mtGnewc: 'BO6', mtIci4: 'BP6', mtOthers: 'BQ6',
    fobGnewc: 'BY8', fobIci4: 'BZ8', fobOthers: 'CA8',
    pctGnewc: 'BY10', pctIci4: 'BZ10', pctOthers: 'CA10',
    delivCol: 'CA',
  });

  // Liquid Fuel (PPC Nabas & New Washington) from Print_Sheet (127..137) + B. Summary_LiqFuel (72..140)
  const liqPhpKwhByDate = new Map<string, { ppc: number | null; nabas: number | null; newWash: number | null }>();
  for (let r = 72; r <= 145; r++) {
    const meta = formatMonthMeta(rc(wsLiq, r, 1));
    if (!meta) continue;
    liqPhpKwhByDate.set(meta.dateKey, {
      ppc: num(rc(wsLiq, r, 2), true),
      nabas: num(rc(wsLiq, r, 3), true),
      newWash: num(rc(wsLiq, r, 4), true),
    });
  }

  const nabasPoints: LiquidPlantRates['points'] = [];
  const newWashPoints: LiquidPlantRates['points'] = [];
  const ppcCombinedSeries: MonthlyPoint[] = [];
  const nabasKwhSeries: MonthlyPoint[] = [];
  const newWashKwhSeries: MonthlyPoint[] = [];

  for (let c = 4; c <= 17; c++) {
    const meta = formatMonthMeta(rc(wsPrint, 127, c));
    if (!meta) continue;
    const status = normalizeStatus(str(rc(wsPrint, 128, c)));
    const nabasHfo = num(rc(wsPrint, 130, c), true);
    const newWashHfo = num(rc(wsPrint, 131, c), true);
    const nabasDo = num(rc(wsPrint, 133, c), true);
    const newWashDo = num(rc(wsPrint, 134, c), true);
    const nabasLfo = num(rc(wsPrint, 136, c), true);
    const newWashLfo = num(rc(wsPrint, 137, c), true);

    const kwh = liqPhpKwhByDate.get(meta.dateKey);
    const nabasKwh = kwh?.nabas ?? null;
    const newWashKwh = kwh?.newWash ?? null;
    const avgKwh =
      kwh?.ppc ??
      (nabasKwh !== null && newWashKwh !== null
        ? (nabasKwh + newWashKwh) / 2
        : nabasKwh ?? newWashKwh);

    nabasPoints.push({
      dateKey: meta.dateKey,
      label: meta.label,
      status,
      hfo: nabasHfo,
      do: nabasDo,
      lfo: nabasLfo,
      phpPerKwh: nabasKwh,
    });
    newWashPoints.push({
      dateKey: meta.dateKey,
      label: meta.label,
      status,
      hfo: newWashHfo,
      do: newWashDo,
      lfo: newWashLfo,
      phpPerKwh: newWashKwh,
    });

    ppcCombinedSeries.push({ dateKey: meta.dateKey, label: meta.label, status, value: avgKwh });
    nabasKwhSeries.push({ dateKey: meta.dateKey, label: meta.label, status, value: nabasKwh });
    newWashKwhSeries.push({ dateKey: meta.dateKey, label: meta.label, status, value: newWashKwh });
  }

  const mgenNote1 = str(cell(wsChart, 'B37'));
  const mgenNote2 = str(cell(wsChart, 'B38'));
  const pedcOutageNote = str(cell(wsChart, 'B39')) || str(cell(wsPrint, 'C218'));
  const liqNote = str(cell(wsPrint, 'C138'));

  const gencos: GenCoProfile[] = [
    {
      id: 'PEDC',
      name: 'PEDC',
      fullName: 'Panay Energy Development Corp.',
      portfolio: 'MThermal Coal',
      fuelType: 'Coal (GNEWC / ICI4 / Semirara)',
      unitLabel: 'PhP/kWh',
      primarySeries: pedcFuel,
      nfrSeries: pedcNfr,
      unitCostSeries: pedcUnit,
      accuracySeries: pedcAcc,
      fuelMix2026: pedcMix,
      beginningInventory: extractBeginningInventory(wsInput, 11, 18),
      subUnits: [
        {
          id: 'PEDC_ALL',
          label: 'PEDC Combined (1&2 + 3)',
          description: 'Weighted portfolio across Units 1, 2 & 3',
          unitLabel: 'PhP/kWh',
          series: pedcFuel,
          nfrSeries: pedcNfr,
          unitCostSeries: pedcUnit,
          accuracySeries: pedcAcc,
        },
        {
          id: 'PEDC_12',
          label: 'PEDC 1&2',
          description: 'Units 1 & 2 baseload coal (2 x 83.7 MW)',
          unitLabel: 'PhP/kWh',
          series: pedc12Fuel,
          nfrSeries: pedc12Nfr,
          unitCostSeries: pedc12Unit,
          accuracySeries: pedc12Acc,
        },
        {
          id: 'PEDC_3',
          label: 'PEDC 3',
          description: 'Unit 3 CFB coal plant (150 MW)',
          unitLabel: 'PhP/kWh',
          series: pedc3Fuel,
          nfrSeries: pedc3Nfr,
          unitCostSeries: pedc3Unit,
          accuracySeries: pedc3Acc,
        },
      ],
      notes: [
        pedcOutageNote,
        'Nov 2026 estimates based on Energy Trading simulation reports (Nov 25 & Dec 2, 2026).',
      ].filter(Boolean),
    },
    {
      id: 'CEDC',
      name: 'CEDC',
      fullName: 'Cebu Energy Development Corp.',
      portfolio: 'MThermal Coal',
      fuelType: 'Coal (GNEWC / ICI4 / Semirara)',
      unitLabel: 'PhP/kWh',
      primarySeries: cedcFuel,
      nfrSeries: cedcNfr,
      unitCostSeries: cedcUnit,
      accuracySeries: cedcAcc,
      fuelMix2026: cedcMix,
      beginningInventory: extractBeginningInventory(wsInput, 13, 20),
      subUnits: [
        {
          id: 'CEDC_ALL',
          label: 'CEDC Plant Complex',
          description: '3 x 82 MW CFB coal units in Toledo, Cebu',
          unitLabel: 'PhP/kWh',
          series: cedcFuel,
          nfrSeries: cedcNfr,
          unitCostSeries: cedcUnit,
          accuracySeries: cedcAcc,
        },
      ],
      notes: [
        'Actual Fuel Prices & Unit Costs sourced from MThermal Finance as of October 2026.',
        '2026 coal supply anchored 55.3% on ICI4, 31.5% on GNEWC, and 13.1% Semirara/Others.',
      ],
    },
    {
      id: 'TPC1A',
      name: 'TPC1A',
      fullName: 'Toledo Power Company — Unit 1A',
      portfolio: 'MThermal Coal',
      fuelType: 'Coal (GNEWC / ICI4 / Fixed)',
      unitLabel: 'PhP/kWh',
      primarySeries: tpc1aFuel,
      nfrSeries: tpc1aNfr,
      unitCostSeries: tpc1aUnit,
      accuracySeries: tpc1aAcc,
      fuelMix2026: tpcMix,
      beginningInventory: extractBeginningInventory(wsInput, 14, 21),
      subUnits: [
        {
          id: 'TPC1A_ALL',
          label: 'TPC 1A',
          description: '82 MW coal expansion unit in Toledo, Cebu',
          unitLabel: 'PhP/kWh',
          series: tpc1aFuel,
          nfrSeries: tpc1aNfr,
          unitCostSeries: tpc1aUnit,
          accuracySeries: tpc1aAcc,
        },
      ],
      notes: [
        'Balanced coal procurement: 41.3% GNEWC, 41.5% ICI4, 17.3% Fixed/Others in 2026.',
        'Lowest NFR volatility among MThermal coal plants (~0.72–0.73 kg/kWh forecast).',
      ],
    },
    {
      id: 'MGENRES',
      name: 'MGEN RES / GESC',
      fullName: 'Meralco PowerGen RES / Global Energy Supply Corp.',
      portfolio: 'MGEN RES',
      fuelType: 'Coal (Indexed Pass-Through & Fixed)',
      unitLabel: 'PhP/kWh',
      primarySeries: mgenExistingFuel,
      nfrSeries: mgenExistingNfr,
      unitCostSeries: mgenExistingUnit,
      accuracySeries: mgenAcc,
      fuelMix2026: mgenMix,
      beginningInventory: extractBeginningInventory(wsInput, 15, 22),
      subUnits: [
        {
          id: 'MGEN_EXISTING',
          label: 'MGEN RES (Existing)',
          description: 'Coal-indexed inventories for pass-through contracts',
          unitLabel: 'PhP/kWh',
          series: mgenExistingFuel,
          nfrSeries: mgenExistingNfr,
          unitCostSeries: mgenExistingUnit,
          accuracySeries: mgenAcc,
        },
        {
          id: 'MGEN_FIXED',
          label: 'MGEN RES (Fixed)',
          description: 'Fixed coal inventories (Galaxy Fixed & LX International)',
          unitLabel: 'PhP/kWh',
          series: mgenFixedFuel,
          nfrSeries: mgenFixedNfr,
          unitCostSeries: mgenFixedUnit,
        },
        {
          id: 'MGEN_BLENDED',
          label: 'MGEN RES (Blended)',
          description: 'Combined Existing + Fixed + EPPA supply profile',
          unitLabel: 'PhP/kWh',
          series: mgenBlendedFuel,
        },
      ],
      notes: [mgenNote1, mgenNote2].filter(Boolean),
    },
    {
      id: 'PPC',
      name: 'PPC (Liquid Fuel)',
      fullName: 'Panay Power Corporation — Nabas & New Washington',
      portfolio: 'Liquid Fuel',
      fuelType: 'HFO / Diesel (DO) / Light Fuel Oil (LFO)',
      unitLabel: 'PhP/kWh',
      primarySeries: ppcCombinedSeries,
      liquidPlants: [
        { plant: 'Nabas', points: nabasPoints },
        { plant: 'New Washington', points: newWashPoints },
      ],
      subUnits: [
        {
          id: 'PPC_COMBINED',
          label: 'PPC Average (Nabas & New Wash)',
          description: 'Composite actual liquid fuel generation cost (PhP/kWh)',
          unitLabel: 'PhP/kWh',
          series: ppcCombinedSeries,
        },
        {
          id: 'PPC_NABAS',
          label: 'PPC Nabas',
          description: 'Nabas diesel/bunker plant (HFO, DO, LFO)',
          unitLabel: 'PhP/kWh',
          series: nabasKwhSeries,
        },
        {
          id: 'PPC_NEWWASH',
          label: 'PPC New Washington',
          description: 'New Washington plant (HFO, DO, LFO)',
          unitLabel: 'PhP/kWh',
          series: newWashKwhSeries,
        },
      ],
      notes: [
        liqNote || 'Actual liquid fuel prices based on Fuel Cost per Plant (through Oct 2026).',
        'Tracked across Heavy Fuel Oil (HFO), Diesel Oil (DO), and Light Fuel Oil (LFO) in PhP/L and PhP/kWh.',
      ],
    },
    {
      id: 'MORE',
      name: 'MORE Power',
      fullName: 'MORE Electric and Power Corporation (PPA Benchmarks)',
      portfolio: 'Distribution PPA',
      fuelType: 'Coal PPA (Formula vs. Landed + NFR Cap)',
      unitLabel: 'PhP/kWh',
      primarySeries: moreFormulaFuel,
      nfrSeries: moreFormulaNfr,
      subUnits: [
        {
          id: 'MORE_FORMULA',
          label: 'MORE (Formula)',
          description: 'Contracted index-based formula rate (last Friday of month)',
          unitLabel: 'PhP/kWh',
          series: moreFormulaFuel,
          nfrSeries: moreFormulaNfr,
        },
        {
          id: 'MORE_CAP',
          label: 'MORE (Landed + NFR Cap)',
          description: 'Landed coal cost subject to NFR ceiling',
          unitLabel: 'PhP/kWh',
          series: moreCapFuel,
          nfrSeries: moreCapNfr,
        },
      ],
      notes: [
        'GNEWC and ICI used for MORE Power are anchored on the last Friday of each calendar month.',
        'Landed + NFR Cap tracks ~₱0.60–0.70/kWh below Formula rate across 2026–2027 forecast.',
      ],
    },
  ];

  return {
    metadata: {
      title: rawTitle,
      asOfLabel,
      sourceFileName,
      coalDeliveryDate: formatFullDate(cell(wsInput, 'B3')) || 'Nov 27, 2026',
      prevWeekDate: formatFullDate(cell(wsInput, 'B4')) || 'Nov 20, 2026',
      prevMonthDate: formatFullDate(cell(wsInput, 'B5')) || 'Oct 16, 2026',
      financeActualDate: formatFullDate(cell(wsInput, 'B6')) || 'Oct 2026',
      forexAsOfDate: formatFullDate(cell(wsInput, 'B28')) || 'Dec 7, 2026',
      latestForex,
      prevForex,
      printNotes,
      forexNotes,
    },
    gencos,
    benchmarks: {
      coalIndices,
      oilAndGas,
      forex,
    },
  };
}
