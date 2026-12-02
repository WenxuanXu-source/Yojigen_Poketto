import { reignsForYear } from './nianbiao';
import { samgukReignYear } from './samguk';
import { eraLabel, japanEras, koreanEras, vietnamEras, zhEraForYear } from './eras';

export interface CoevalLabel {
  label: string;
  note?: string;
}

export interface CoevalYear {
  primary: CoevalLabel | null;
  secondary: CoevalLabel[];
}

export function coevalForYear(astroYear: number): CoevalYear {
  const reigns = reignsForYear(astroYear) ?? [];
  const zhEra = zhEraForYear(astroYear);
  const zhou = reigns.find((entry) => entry.state === '周') ?? null;
  const qin = reigns.find((entry) => entry.state === '秦') ?? null;

  let primary: CoevalLabel | null = null;
  if (zhEra) primary = { label: zhEra };
  else if (zhou) primary = { label: `周 ${zhou.label}` };
  else if (qin) primary = { label: `秦 ${qin.label}` };

  const secondary: CoevalLabel[] = [];
  for (const entry of reigns) {
    if (entry === zhou && !zhEra) continue;
    if (entry === qin && (zhEra || !zhou)) continue;
    secondary.push({ label: `${entry.state} ${entry.label}` });
  }

  for (const entry of samgukReignYear(astroYear)) {
    secondary.push({
      label: `${entry.state} ${entry.king}${entry.ordinal === 1 ? '元年' : `${entry.ordinal}年`}`,
    });
  }
  for (const hit of koreanEras(astroYear)) {
    secondary.push({ label: `朝鮮 ${eraLabel(hit)}`, note: hit.monarch });
  }
  for (const hit of japanEras(astroYear)) {
    secondary.push({ label: `日本 ${eraLabel(hit)}`, note: hit.monarch });
  }
  for (const hit of vietnamEras(astroYear)) {
    secondary.push({ label: `越南 ${eraLabel(hit)}`, note: hit.monarch });
  }

  return { primary, secondary };
}
