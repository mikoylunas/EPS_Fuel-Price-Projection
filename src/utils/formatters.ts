import type { AccuracyRow, GenCoProfile, MonthlyPoint } from '../types/fuel';

export function fmtNum(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtInt(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return Math.round(val).toLocaleString('en-US');
}

export function fmtPct(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${(val * 100).toFixed(decimals)}%`;
}

export function getLatestByStatus(
  series: MonthlyPoint[],
  statuses: string[]
): MonthlyPoint | undefined {
  const filtered = series.filter(
    (p) => p.value !== null && statuses.some((s) => p.status.toLowerCase() === s.toLowerCase())
  );
  return filtered[filtered.length - 1];
}

export function getFirstByStatus(
  series: MonthlyPoint[],
  statuses: string[]
): MonthlyPoint | undefined {
  return series.find(
    (p) => p.value !== null && statuses.some((s) => p.status.toLowerCase() === s.toLowerCase())
  );
}

export function getLatestValid(series: MonthlyPoint[]): MonthlyPoint | undefined {
  const valid = series.filter((p) => p.value !== null);
  return valid[valid.length - 1];
}

export function getPrevValid(series: MonthlyPoint[], beforeDateKey: string): MonthlyPoint | undefined {
  const valid = series.filter((p) => p.value !== null && p.dateKey < beforeDateKey);
  return valid[valid.length - 1];
}

export function computeAvgMape(rows?: AccuracyRow[]): { avgMape: number | null; benchmark: number | null; latestMape: number | null; latestMonth: string | null } {
  if (!rows || rows.length === 0) {
    return { avgMape: null, benchmark: null, latestMape: null, latestMonth: null };
  }
  const valid = rows.filter((r) => r.mape !== null && r.actual !== null);
  if (valid.length === 0) {
    return { avgMape: null, benchmark: null, latestMape: null, latestMonth: null };
  }
  // Last 12 months actuals for executive accuracy view
  const recent = valid.slice(-12);
  const avgMape = recent.reduce((sum, r) => sum + (r.mape ?? 0), 0) / recent.length;
  const latest = valid[valid.length - 1];
  return {
    avgMape,
    benchmark: latest.mapeBenchmark ?? null,
    latestMape: latest.mape ?? null,
    latestMonth: latest.label,
  };
}

export function exportGenCoToCsv(genco: GenCoProfile, subUnitId?: string): void {
  const sub = genco.subUnits.find((s) => s.id === subUnitId) ?? genco.subUnits[0];
  const lines: string[] = [];
  lines.push(`"Generation Company","${genco.name} (${genco.fullName})"`);
  lines.push(`"Unit / Contract View","${sub.label}"`);
  lines.push(`"Fuel Type","${genco.fuelType}"`);
  lines.push('');

  lines.push('"Month","Date Key","Status","Fuel Cost (PhP/kWh)","NFR (kg/kWh)","Unit Cost (PhP/MT)"');
  const nfrByDate = new Map((sub.nfrSeries ?? genco.nfrSeries ?? []).map((p) => [p.dateKey, p.value]));
  const unitByDate = new Map((sub.unitCostSeries ?? genco.unitCostSeries ?? []).map((p) => [p.dateKey, p.value]));

  for (const pt of sub.series) {
    if (pt.value === null) continue;
    const nfr = nfrByDate.get(pt.dateKey);
    const uc = unitByDate.get(pt.dateKey);
    lines.push(
      `"${pt.label}","${pt.dateKey}","${pt.status}",${pt.value ?? ''},${nfr ?? ''},${uc ?? ''}`
    );
  }

  const acc = sub.accuracySeries ?? genco.accuracySeries;
  if (acc && acc.length > 0) {
    lines.push('');
    lines.push('"Accuracy & SRMC Comparison"');
    lines.push('"Month","Latest SRMC","VOM","SRMC+VOM","EPS Forecast","Nov 27 Forecast","Actual","MAPE %","MAPE Benchmark %"');
    for (const r of acc) {
      lines.push(
        `"${r.label}",${r.latestSrmc ?? ''},${r.vom ?? ''},${r.srmcPlusVom ?? ''},${r.epsForecast ?? ''},${r.currentForecast ?? ''},${r.actual ?? ''},${r.mape !== null ? (r.mape * 100).toFixed(2) : ''},${r.mapeBenchmark !== null ? (r.mapeBenchmark * 100).toFixed(2) : ''}`
      );
    }
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${genco.id}_${sub.id}_Fuel_Projection.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
