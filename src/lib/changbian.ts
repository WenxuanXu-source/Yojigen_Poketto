export interface ChangbianSegment {
  v: number;
  e: string;
  a: string[];
}

export interface ChangbianYear {
  y: number;
  e: string;
  n: string;
  s: ChangbianSegment[];
}

export interface ChangbianGap {
  from: number;
  to: number;
  text: string;
}

export interface ChangbianMeta {
  note: string;
  min: number;
  max: number;
  years: number[];
  empty: number[];
  gaps: ChangbianGap[];
  missing: number[];
  missingByYear: Record<string, number[]>;
  source: string;
  count: { years: number; lines: number; vols: number; punctVols: number };
}

export const CHANGBIAN_MIN = 960;
export const CHANGBIAN_MAX = 1100;

const base = `${import.meta.env.BASE_URL}data/changbian/`;

let metaPromise: Promise<ChangbianMeta> | null = null;
const yearCache = new Map<number, Promise<ChangbianYear | null>>();

export function loadChangbianMeta(): Promise<ChangbianMeta> {
  if (!metaPromise) {
    metaPromise = fetch(`${base}meta.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ChangbianMeta>;
      })
      .catch((error) => {
        metaPromise = null;
        throw error;
      });
  }
  return metaPromise;
}

export function loadChangbianYear(y: number): Promise<ChangbianYear | null> {
  let promise = yearCache.get(y);
  if (!promise) {
    promise = fetch(`${base}y${y}.json`)
      .then((res) => {
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ChangbianYear>;
      })
      .catch((error) => {
        yearCache.delete(y);
        throw error;
      });
    yearCache.set(y, promise);
  }
  return promise;
}
