import { reignsForYear } from './nianbiao';
import { samgukKingTitle, samgukReignYear } from './samguk';
import { koreanKingYears } from './korean';
import { secondaryChineseEras } from './zhSecondary';
import {
  eraLabel,
  japanEras,
  japanPolity,
  japanSovereigns,
  japanSovereignTitle,
  koreanEras,
  vietnamEras,
  zhEraForYear,
} from './eras';
import { reignYearLabel } from './numeral';

export interface CoevalLabel {
  label: string;
  note?: string;
}

export interface CoevalYear {
  primary: CoevalLabel | null;
  secondary: CoevalLabel[];
}

const RULER_TITLE_RE = /^(.{1,3}?(?:公|侯|伯|子|男|王|帝))(?=[^年])/;

function compactReignLabel(label: string): string {
  const match = label.match(/^(.*?)(元|[一二三四五六七八九十百]+)年$/);
  if (!match) return label;
  const title = match[1].match(RULER_TITLE_RE);
  const ruler = title && title[1].length >= 2 ? title[1] : match[1];
  return `${ruler}${match[2] === '元' ? '元年' : `${match[2]}年`}`;
}

export function coevalForYear(astroYear: number): CoevalYear {
  const reigns = reignsForYear(astroYear) ?? [];
  const zhEra = zhEraForYear(astroYear);
  const zhou = reigns.find((entry) => entry.state === '周') ?? null;
  const qin = reigns.find((entry) => entry.state === '秦') ?? null;

  let primary: CoevalLabel | null = null;
  if (zhEra) primary = { label: zhEra };
  else if (zhou) primary = { label: `周 ${compactReignLabel(zhou.label)}` };
  else if (qin) primary = { label: `秦 ${compactReignLabel(qin.label)}` };

  const secondary: CoevalLabel[] = [];
  for (const entry of reigns) {
    if (entry === zhou && !zhEra) continue;
    if (entry === qin && (zhEra || !zhou)) continue;
    secondary.push({ label: `${entry.state} ${compactReignLabel(entry.label)}` });
  }

  for (const label of secondaryChineseEras(astroYear)) {
    if (zhEra && (zhEra.includes(label) || label.includes(zhEra))) continue;
    secondary.push({ label });
  }

  const jpHits = japanEras(astroYear);
  if (jpHits.length) {
    secondary.push({ label: `${japanPolity(astroYear)} ${jpHits.map(eraLabel).join('／')}` });
  } else {
    const sovereigns = japanSovereigns(astroYear);
    if (sovereigns.length) {
      const title = japanSovereignTitle(astroYear);
      secondary.push({
        label: `${japanPolity(astroYear)}${sovereigns
          .map((entry) => `${entry.name}${title}${reignYearLabel(entry.ordinal)}`)
          .join('，')}`,
      });
    }
  }

  const vnHits = vietnamEras(astroYear);
  if (vnHits.length) secondary.push({ label: `越南 ${vnHits.map(eraLabel).join('／')}` });

  const korean = new Map<string, string[]>();
  for (const row of samgukReignYear(astroYear)) {
    const state = row.state === '新羅' && astroYear >= 668 ? '統一新羅' : row.state;
    const parts = korean.get(state) ?? [];
    parts.push(`${samgukKingTitle(row.king)}${reignYearLabel(row.ordinal)}`);
    korean.set(state, parts);
  }
  for (const row of koreanKingYears(astroYear)) {
    const parts = korean.get(row.state) ?? [];
    parts.push(`${row.name}${reignYearLabel(row.ordinal)}`);
    korean.set(row.state, parts);
  }
  for (const [state, parts] of korean) {
    let label = `${state}${parts.join('，')}`;
    if (state === '朝鮮' || state === '大韓帝國') {
      const eras = koreanEras(astroYear);
      if (eras.length) label += `（${eras.map(eraLabel).join('／')}）`;
    }
    secondary.push({ label });
  }

  return { primary, secondary };
}
