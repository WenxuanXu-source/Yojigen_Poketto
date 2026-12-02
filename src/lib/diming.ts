export interface DimingStats {
  places: number;
  jun: number;
  counties: number;
  quotes: number;
  mined: number;
  han: { jun: number; counties: number };
  houhan: { jun: number; counties: number };
  builtAt: string;
}

export interface DimingMeta {
  stats: DimingStats;
  zhou: string[];
  works: string[];
}

// [id, 名, 類別, 前漢屬郡, 後漢屬郡, 州, 時代, 別名, 引證數]
export type PlaceRow = [
  number,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  number,
];

export interface DimingCounty {
  n: string;
  k: string;
  mang: string;
  id: number;
}

export interface DimingRec {
  era: string;
  lvl: string;
  jun: string;
  zhou: string;
  note?: string;
  mang?: string;
  ren?: string;
  old?: string;
  parent?: string;
  counties?: DimingCounty[];
}

export interface DimingQuote {
  w: string;
  h: string;
  t: string;
}

export interface DimingMined {
  t: string;
  w: string;
  q: string;
}

export interface DimingPlace {
  v: number;
  n: string;
  t: string[];
  era: string;
  recs: DimingRec[];
  aliases: string[];
  quotes: DimingQuote[];
  mined: DimingMined[];
}

const base = `${import.meta.env.BASE_URL}data/diming/`;

let metaPromise: Promise<DimingMeta> | null = null;
let indexPromise: Promise<PlaceRow[]> | null = null;
const placeCache = new Map<number, Promise<DimingPlace>>();

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export function loadDimingMeta(): Promise<DimingMeta> {
  if (!metaPromise) {
    metaPromise = fetchJson<DimingMeta>(`${base}meta.json`).catch((error) => {
      metaPromise = null;
      throw error;
    });
  }
  return metaPromise;
}

export function loadDimingIndex(): Promise<PlaceRow[]> {
  if (!indexPromise) {
    indexPromise = fetchJson<{ v: number; total: number; p: PlaceRow[] }>(`${base}index.json`)
      .then((payload) => payload.p)
      .catch((error) => {
        indexPromise = null;
        throw error;
      });
  }
  return indexPromise;
}

export function loadDimingPlace(id: number): Promise<DimingPlace> {
  let promise = placeCache.get(id);
  if (!promise) {
    promise = fetchJson<DimingPlace>(`${base}g/${id}.json`).catch((error) => {
      placeCache.delete(id);
      throw error;
    });
    placeCache.set(id, promise);
  }
  return promise;
}
