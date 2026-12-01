export interface DiffSegment {
  text: string;
  changed: boolean;
  original?: string;
}

interface Edit {
  op: 'equal' | 'insert' | 'delete';
  text: string;
}

interface Budget {
  steps: number;
}

const WORK_LIMIT = 1_500_000;

export function diffText(before: string, after: string): DiffSegment[] {
  if (before === after) return after ? [{ text: after, changed: false }] : [];

  const a = Array.from(before);
  const b = Array.from(after);
  const budget: Budget = { steps: 0 };
  const edits = computeEdits(a, b, budget) ?? coarseEdits(a, b);

  const segments: DiffSegment[] = [];
  let pendingOriginal = '';

  const push = (text: string, changed: boolean) => {
    if (!text) return;
    const last = segments[segments.length - 1];
    if (last && last.changed === changed) last.text += text;
    else segments.push({ text, changed });
  };

  for (const edit of edits) {
    if (edit.op === 'equal') {
      push(edit.text, false);
      pendingOriginal = '';
    } else if (edit.op === 'delete') {
      pendingOriginal += edit.text;
    } else {
      const last = segments[segments.length - 1];
      if (last && last.changed) {
        last.text += edit.text;
        if (pendingOriginal) last.original = (last.original ?? '') + pendingOriginal;
      } else {
        segments.push(pendingOriginal ? { text: edit.text, changed: true, original: pendingOriginal } : { text: edit.text, changed: true });
      }
      pendingOriginal = '';
    }
  }

  return segments;
}

export function countChangedCharacters(segments: DiffSegment[]): number {
  return segments.reduce((total, segment) => (segment.changed ? total + Array.from(segment.text).length : total), 0);
}

function computeEdits(a: string[], b: string[], budget: Budget): Edit[] | null {
  if (a.length === 0 && b.length === 0) return [];

  const minLength = Math.min(a.length, b.length);
  let start = 0;
  while (start < minLength && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const prefix = a.slice(0, start).join('');
  const suffix = a.slice(endA).join('');
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);

  const result: Edit[] = [];
  if (prefix) result.push({ op: 'equal', text: prefix });

  if (midA.length === 0) {
    if (midB.length) result.push({ op: 'insert', text: midB.join('') });
  } else if (midB.length === 0) {
    result.push({ op: 'delete', text: midA.join('') });
  } else {
    const split = bisect(midA, midB, budget);
    if (!split || (split[0] === 0 && split[1] === 0) || (split[0] === midA.length && split[1] === midB.length)) {
      return null;
    }
    const left = computeEdits(midA.slice(0, split[0]), midB.slice(0, split[1]), budget);
    if (!left) return null;
    const right = computeEdits(midA.slice(split[0]), midB.slice(split[1]), budget);
    if (!right) return null;
    result.push(...left, ...right);
  }

  if (suffix) result.push({ op: 'equal', text: suffix });
  return result;
}

function coarseEdits(a: string[], b: string[]): Edit[] {
  if (a.length !== b.length) {
    return [
      { op: 'delete', text: a.join('') },
      { op: 'insert', text: b.join('') },
    ];
  }

  const edits: Edit[] = [];
  let index = 0;
  while (index < a.length) {
    const equal = a[index] === b[index];
    let next = index + 1;
    while (next < a.length && (a[next] === b[next]) === equal) next++;
    const textA = a.slice(index, next).join('');
    if (equal) {
      edits.push({ op: 'equal', text: textA });
    } else {
      edits.push({ op: 'delete', text: textA });
      edits.push({ op: 'insert', text: b.slice(index, next).join('') });
    }
    index = next;
  }
  return edits;
}

// Myers bisect (O(ND)) over code points, adapted from the diff-match-patch approach.
function bisect(a: string[], b: string[], budget: Budget): [number, number] | null {
  const n = a.length;
  const m = b.length;
  const maxD = Math.ceil((n + m) / 2);
  const vOffset = maxD;
  const vLength = 2 * maxD;
  const v1 = new Int32Array(vLength).fill(-1);
  const v2 = new Int32Array(vLength).fill(-1);
  v1[vOffset + 1] = 0;
  v2[vOffset + 1] = 0;

  const delta = n - m;
  const front = delta % 2 !== 0;
  let k1start = 0;
  let k1end = 0;
  let k2start = 0;
  let k2end = 0;

  for (let d = 0; d < maxD; d++) {
    for (let k1 = -d + k1start; k1 <= d - k1end; k1 += 2) {
      if (++budget.steps > WORK_LIMIT) return null;
      const k1Offset = vOffset + k1;
      let x1 = k1 === -d || (k1 !== d && v1[k1Offset - 1] < v1[k1Offset + 1]) ? v1[k1Offset + 1] : v1[k1Offset - 1] + 1;
      let y1 = x1 - k1;
      while (x1 < n && y1 < m && a[x1] === b[y1]) {
        x1++;
        y1++;
        budget.steps++;
      }
      if (budget.steps > WORK_LIMIT) return null;
      v1[k1Offset] = x1;
      if (x1 > n) k1end += 2;
      else if (y1 > m) k1start += 2;
      else if (front) {
        const k2Offset = vOffset + delta - k1;
        if (k2Offset >= 0 && k2Offset < vLength && v2[k2Offset] !== -1) {
          const x2 = n - v2[k2Offset];
          if (x1 >= x2) return [x1, y1];
        }
      }
    }
    for (let k2 = -d + k2start; k2 <= d - k2end; k2 += 2) {
      if (++budget.steps > WORK_LIMIT) return null;
      const k2Offset = vOffset + k2;
      let x2 = k2 === -d || (k2 !== d && v2[k2Offset - 1] < v2[k2Offset + 1]) ? v2[k2Offset + 1] : v2[k2Offset - 1] + 1;
      let y2 = x2 - k2;
      while (x2 < n && y2 < m && a[n - x2 - 1] === b[m - y2 - 1]) {
        x2++;
        y2++;
        budget.steps++;
      }
      if (budget.steps > WORK_LIMIT) return null;
      v2[k2Offset] = x2;
      if (x2 > n) k2end += 2;
      else if (y2 > m) k2start += 2;
      else if (!front) {
        const k1Offset = vOffset + delta - k2;
        if (k1Offset >= 0 && k1Offset < vLength && v1[k1Offset] !== -1) {
          const x1 = v1[k1Offset];
          const y1 = vOffset + x1 - k1Offset;
          if (x1 >= n - x2) return [x1, y1];
        }
      }
    }
  }
  return null;
}
