export interface RenwuStats {
  persons: number;
  curated: number;
  mined: number;
  passages: number;
  mentions: number;
  docs: number;
  chars: number;
  builtAt: string;
}

export interface RenwuDocMeta {
  id: string;
  name: string;
  cat: string;
  chapters: string[];
  passages: number;
  chars: number;
  persons: number;
}

export interface RenwuMeta {
  stats: RenwuStats;
  cats: string[];
  docs: RenwuDocMeta[];
}

export type PersonRow = [number, string, string, string, number, number, string];

export interface PersonDetail {
  i: number;
  n: string;
  a: string[];
  e: string;
  s: string;
  dc: number;
  pc: number;
  r: Record<string, Record<string, number>>;
}

export interface RenwuDocPersons {
  n: string;
  cat: string;
  p: Array<[number, string, number]>;
}

export interface RenwuChapter {
  t: string;
  p: Array<[string, number[]]>;
}

const base = `${import.meta.env.BASE_URL}data/renwu/`;

let metaPromise: Promise<RenwuMeta> | null = null;
let personsPromise: Promise<PersonRow[]> | null = null;
const personCache = new Map<number, Promise<PersonDetail>>();
const docCache = new Map<string, Promise<RenwuDocPersons>>();
const chapterCache = new Map<string, Promise<RenwuChapter>>();

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export function loadRenwuMeta(): Promise<RenwuMeta> {
  if (!metaPromise) {
    metaPromise = fetchJson<RenwuMeta>(`${base}meta.json`).catch((error) => {
      metaPromise = null;
      throw error;
    });
  }
  return metaPromise;
}

export function loadRenwuPersons(): Promise<PersonRow[]> {
  if (!personsPromise) {
    personsPromise = fetchJson<{ v: number; total: number; p: PersonRow[] }>(`${base}persons.json`)
      .then((payload) => payload.p)
      .catch((error) => {
        personsPromise = null;
        throw error;
      });
  }
  return personsPromise;
}

export function loadRenwuPerson(id: number): Promise<PersonDetail> {
  let promise = personCache.get(id);
  if (!promise) {
    promise = fetchJson<PersonDetail>(`${base}p/${id}.json`).catch((error) => {
      personCache.delete(id);
      throw error;
    });
    personCache.set(id, promise);
  }
  return promise;
}

export function loadRenwuDoc(id: string): Promise<RenwuDocPersons> {
  let promise = docCache.get(id);
  if (!promise) {
    promise = fetchJson<RenwuDocPersons>(`${base}d/${id}.json`).catch((error) => {
      docCache.delete(id);
      throw error;
    });
    docCache.set(id, promise);
  }
  return promise;
}

export function loadRenwuChapter(docId: string, index: number): Promise<RenwuChapter> {
  const key = `${docId}/${index}`;
  let promise = chapterCache.get(key);
  if (!promise) {
    promise = fetchJson<RenwuChapter>(`${base}t/${docId}/${index}.json`).catch((error) => {
      chapterCache.delete(key);
      throw error;
    });
    chapterCache.set(key, promise);
  }
  return promise;
}

export function formatNum(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, '')} 萬`;
  return String(n);
}
