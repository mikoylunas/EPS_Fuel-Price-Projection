import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { parseFuelWorkbook } from '../src/utils/parseWorkbook.ts';

const xlsmPath = 'c:\\Users\\dell\\OneDrive\\Desktop\\EPS_Fuel Price Projection_Nov 27, 2026_Internal.xlsm';
const outPath = path.resolve('src/data/defaultDataset.json');

const buf = fs.readFileSync(xlsmPath);
const wb = XLSX.read(buf, { type: 'buffer' });
const dataset = parseFuelWorkbook(wb, path.basename(xlsmPath));

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2), 'utf8');

console.log('Extracted dataset successfully:', {
  title: dataset.metadata.title,
  asOf: dataset.metadata.asOfLabel,
  latestForex: dataset.metadata.latestForex,
  gencos: dataset.gencos.map((g) => ({
    id: g.id,
    points: g.primarySeries.length,
    subUnits: g.subUnits.length,
    accRows: g.accuracySeries?.length ?? 0,
    mix: g.fuelMix2026
      ? {
          gnewc: Number((g.fuelMix2026.gnewcPct * 100).toFixed(1)),
          ici4: Number((g.fuelMix2026.ici4Pct * 100).toFixed(1)),
          others: Number((g.fuelMix2026.othersPct * 100).toFixed(1)),
        }
      : null,
  })),
  coalPoints: dataset.benchmarks.coalIndices.length,
  oilPoints: dataset.benchmarks.oilAndGas.length,
  forexPoints: dataset.benchmarks.forex.length,
});
