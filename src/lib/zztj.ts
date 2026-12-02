export interface ZztjEvent {
  s: number;
  e: number;
  v: number;
  era: string;
  y: string;
  gz: string;
  ml: string;
  a: number;
  t: string;
}

export interface ZztjMeta {
  min: number;
  span: number;
  buckets: number;
  vols: Record<string, string>;
}

const base = `${import.meta.env.BASE_URL}data/zztj/`;

let metaPromise: Promise<ZztjMeta> | null = null;
const bucketCache = new Map<number, Promise<ZztjEvent[]>>();

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export function loadZztjMeta(): Promise<ZztjMeta> {
  if (!metaPromise) metaPromise = fetchJson<ZztjMeta>(`${base}meta.json`);
  return metaPromise;
}

function loadBucket(meta: ZztjMeta, index: number): Promise<ZztjEvent[]> {
  if (index < 0 || index >= meta.buckets) return Promise.resolve([]);
  let promise = bucketCache.get(index);
  if (!promise) {
    promise = fetchJson<ZztjEvent[]>(`${base}b${index}.json`).catch((error) => {
      bucketCache.delete(index);
      throw error;
    });
    bucketCache.set(index, promise);
  }
  return promise;
}

export async function loadEventsRange(from: number, to: number): Promise<{ meta: ZztjMeta; events: ZztjEvent[] }> {
  const meta = await loadZztjMeta();
  const clamp = (v: number) => Math.min(Math.max(v, 0), meta.buckets - 1);
  const b0 = clamp(Math.floor((from - meta.min) / meta.span));
  const b1 = clamp(Math.floor((to - meta.min) / meta.span));
  const lists = await Promise.all([loadBucket(meta, b0), b0 === b1 ? Promise.resolve([] as ZztjEvent[]) : loadBucket(meta, b1)]);
  const events = lists
    .flat()
    .filter((event) => event.e >= from && event.s <= to)
    .sort((x, y) => x.s - y.s || x.v - y.v);
  return { meta, events };
}

export function loadEventsAround(jdn: number, radius: number): Promise<{ meta: ZztjMeta; events: ZztjEvent[] }> {
  return loadEventsRange(jdn - radius, jdn + radius);
}
