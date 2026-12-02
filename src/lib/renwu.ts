export interface RenwuStats {
  persons: number;
  curated: number;
  mined: number;
  wiki?: number;
  dated?: number;
  passages: number;
  mentions: number;
  docs: number;
  chars: number;
  uncertain?: number;
  uncertainNames?: number;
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

// [id, 名, 別名, 時代, 文獻數, 段數, 來源, 生年, 卒年, 職業, 身份類, 維基標題, 簡介]
export type PersonRow = [
  number,
  string,
  string,
  string,
  number,
  number,
  string,
  number | null,
  number | null,
  string,
  string,
  string | null,
  string,
];

export type RelType = 'f' | 'm' | 'sp' | 'c' | 'sib' | 'g' | 't' | 'st' | 'lord' | 'sub';

// [pid | null, 名, 見證次數(0=僅維基), zhwiki 標題, wikidata QID]
export type RelEntry = [number | null, string, number, string | null, string | null];

export interface PersonDetail {
  i: number;
  n: string;
  a: string[];
  e: string;
  s: string;
  dc: number;
  pc: number;
  r: Record<string, Record<string, number>>;
  b?: number;
  d?: number;
  g?: string;
  w?: string;
  oc?: string[];
  tg?: string[];
  rel?: Partial<Record<RelType, RelEntry[]>>;
  co?: Array<[number, string, number]>;
  q?: UncertainRow[];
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

export type UncertainKind = 'succ' | 'court' | 'gen' | 'gated' | 'drop';

// [文獻, 章序, 段序, 可能指向人物 ids, 存疑類型, 稱謂原文]
export type UncertainRow = [string, number, number, number[], UncertainKind, string];

export interface UncertainIndex {
  v: number;
  total: number;
  u: Array<[number, string, number]>;
}

export interface UncertainEntry {
  n: string;
  r: UncertainRow[];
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

let uncertainIndexPromise: Promise<UncertainIndex> | null = null;
const uncertainCache = new Map<number, Promise<UncertainEntry>>();

export function loadRenwuUncertainIndex(): Promise<UncertainIndex> {
  if (!uncertainIndexPromise) {
    uncertainIndexPromise = fetchJson<UncertainIndex>(`${base}uncertain.json`).catch((error) => {
      uncertainIndexPromise = null;
      throw error;
    });
  }
  return uncertainIndexPromise;
}

export function loadRenwuUncertain(uid: number): Promise<UncertainEntry> {
  let promise = uncertainCache.get(uid);
  if (!promise) {
    promise = fetchJson<UncertainEntry>(`${base}u/${uid}.json`).catch((error) => {
      uncertainCache.delete(uid);
      throw error;
    });
    uncertainCache.set(uid, promise);
  }
  return promise;
}

export function formatNum(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, '')} 萬`;
  return String(n);
}

export function formatYear(y: number | null | undefined): string {
  if (y == null) return '';
  return y < 0 ? `前${-y}` : `公元${y}`;
}

export function formatLife(b?: number | null, d?: number | null): string {
  if (b != null && d != null) return `${formatYear(b)}—${formatYear(d)}`;
  if (b != null) return `${formatYear(b)}生`;
  if (d != null) return `${formatYear(d)}卒`;
  return '';
}

export function wikiUrl(title: string): string {
  return `https://zh.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}

export function wikidataUrl(qid: string): string {
  return `https://www.wikidata.org/wiki/${qid}`;
}
