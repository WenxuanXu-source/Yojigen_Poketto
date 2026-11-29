import type { ReactNode } from 'react';
import { parseIds, type IdsNode } from '../lib/ids';

function drawNode(node: IdsNode, x: number, y: number, width: number, height: number, key: string): ReactNode {
  if (node.value) return <text key={key} x={x + width / 2} y={y + height / 2} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(width, height) * 0.78}>{node.value}</text>;
  const [a, b, c] = node.children ?? [];
  const children = (boxes: Array<[IdsNode, number, number, number, number]>) => boxes.map(([child, bx, by, bw, bh], index) => drawNode(child, bx, by, bw, bh, `${key}-${index}`));
  switch (node.operator) {
    case '⿰': return children([[a, x, y, width / 2, height], [b, x + width / 2, y, width / 2, height]]);
    case '⿱': return children([[a, x, y, width, height / 2], [b, x, y + height / 2, width, height / 2]]);
    case '⿲': return children([[a, x, y, width / 3, height], [b, x + width / 3, y, width / 3, height], [c, x + width * 2 / 3, y, width / 3, height]]);
    case '⿳': return children([[a, x, y, width, height / 3], [b, x, y + height / 3, width, height / 3], [c, x, y + height * 2 / 3, width, height / 3]]);
    case '⿴': return children([[a, x, y, width, height], [b, x + width * .28, y + height * .28, width * .44, height * .44]]);
    case '⿵': return children([[a, x, y, width, height], [b, x + width * .18, y + height * .42, width * .64, height * .48]]);
    case '⿶': return children([[a, x, y, width, height], [b, x + width * .18, y + height * .1, width * .64, height * .48]]);
    case '⿷': return children([[a, x, y, width, height], [b, x + width * .42, y + height * .18, width * .48, height * .64]]);
    case '⿸': return children([[a, x, y, width, height], [b, x + width * .35, y + height * .35, width * .6, height * .6]]);
    case '⿹': return children([[a, x, y, width, height], [b, x + width * .05, y + height * .35, width * .6, height * .6]]);
    case '⿺': return children([[a, x, y, width, height], [b, x + width * .3, y + height * .05, width * .65, height * .6]]);
    case '⿻': return children([[a, x, y, width, height], [b, x + width * .17, y + height * .17, width * .66, height * .66]]);
    default: return null;
  }
}

export default function IdsGlyph({ sequence }: { sequence: string }) {
  try {
    const tree = parseIds(sequence);
    return <svg className="ids-glyph" viewBox="-4 -4 108 108" role="img" aria-label={`${sequence} 的結構示意`}>{drawNode(tree, 0, 0, 100, 100, 'root')}</svg>;
  } catch {
    return <div className="ids-invalid">請輸入完整、有效的 IDS 序列。</div>;
  }
}
