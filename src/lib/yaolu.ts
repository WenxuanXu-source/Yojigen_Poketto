export interface YaoluSegment {
  v: number;
  e: string;
  a: string[];
}

export interface YaoluYear {
  y: number;
  e: string;
  n: string;
  s: YaoluSegment[];
}

export interface YaoluGap {
  from: number;
  to: number;
  text: string;
}

export interface YaoluMeta {
  note: string;
  min: number;
  max: number;
  years: number[];
  empty: number[];
  gaps: YaoluGap[];
  missing: number[];
  missingByYear: Record<string, number[]>;
  source: string;
  count: { years: number; lines: number; vols: number; punctVols: number };
}

export const YAOLU_MIN = 1127;
export const YAOLU_MAX = 1162;

const base = `${import.meta.env.BASE_URL}data/yaolu/`;

let metaPromise: Promise<YaoluMeta> | null = null;
const yearCache = new Map<number, Promise<YaoluYear | null>>();

export function loadYaoluMeta(): Promise<YaoluMeta> {
  if (!metaPromise) {
    metaPromise = fetch(`${base}meta.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<YaoluMeta>;
      })
      .catch((error) => {
        metaPromise = null;
        throw error;
      });
  }
  return metaPromise;
}

export function loadYaoluYear(y: number): Promise<YaoluYear | null> {
  let promise = yearCache.get(y);
  if (!promise) {
    promise = fetch(`${base}y${y}.json`)
      .then((res) => {
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<YaoluYear>;
      })
      .catch((error) => {
        yearCache.delete(y);
        throw error;
      });
    yearCache.set(y, promise);
  }
  return promise;
}
