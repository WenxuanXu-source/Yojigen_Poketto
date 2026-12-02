export interface XianshuoEntry {
  v: string;
  t: string;
  d: string;
  x: string;
}

export interface XianshuoData {
  note: string;
  min: number;
  max: number;
  years: Record<string, XianshuoEntry[]>;
}

export const GUOYU_MIN = -779;
export const GUOYU_MAX = -472;
export const ZHANGUOCE_MIN = -452;
export const ZHANGUOCE_MAX = -250;

const GUOYU_URL = `${import.meta.env.BASE_URL}data/guoyu_years.json`;
const ZHANGUOCE_URL = `${import.meta.env.BASE_URL}data/zhanguoce_years.json`;

let guoyuPromise: Promise<XianshuoData> | null = null;
let zhanguocePromise: Promise<XianshuoData> | null = null;

function fetchData(url: string): Promise<XianshuoData> {
  return fetch(url).then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json() as Promise<XianshuoData>;
  });
}

export function loadGuoyu(): Promise<XianshuoData> {
  if (!guoyuPromise) guoyuPromise = fetchData(GUOYU_URL);
  return guoyuPromise;
}

export function loadZhanguoce(): Promise<XianshuoData> {
  if (!zhanguocePromise) zhanguocePromise = fetchData(ZHANGUOCE_URL);
  return zhanguocePromise;
}

export function xianshuoForYear(data: XianshuoData, astro: number): XianshuoEntry[] | null {
  const list = data.years[String(astro)];
  return list && list.length ? list : null;
}
