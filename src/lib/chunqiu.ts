export interface ChunqiuYear {
  g: string;
  n: number;
  y: number;
  jing: string;
  zuo: string;
  gy: string;
  gl: string;
}

export interface ChunqiuData {
  note: string;
  min: number;
  max: number;
  epochs: Record<string, number>;
  years: Record<string, ChunqiuYear>;
}

export const CHUNQIU_MIN = -721;
export const CHUNQIU_MAX = -463;

const base = `${import.meta.env.BASE_URL}data/chunqiu.json`;

let promise: Promise<ChunqiuData> | null = null;

export function loadChunqiu(): Promise<ChunqiuData> {
  if (!promise) {
    promise = fetch(base)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ChunqiuData>;
      })
      .catch((error) => {
        promise = null;
        throw error;
      });
  }
  return promise;
}

export function chunqiuForYear(data: ChunqiuData, astro: number): ChunqiuYear | null {
  return data.years[String(astro)] ?? null;
}

export function chunqiuYearLabel(rec: Pick<ChunqiuYear, 'g' | 'n'>): string {
  return `${rec.g}公${rec.n === 1 ? '元年' : `${rec.n}年`}`;
}
