const DIGITS = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function belowHundred(n: number): string {
  if (n < 10) return DIGITS[n];
  if (n < 20) return `十${n % 10 ? DIGITS[n % 10] : ''}`;
  if (n < 30) return `廿${n % 10 ? DIGITS[n % 10] : ''}`;
  return `${DIGITS[Math.floor(n / 10)]}十${n % 10 ? DIGITS[n % 10] : ''}`;
}

export function chineseNumeral(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return String(n);
  if (n < 100) return belowHundred(n);
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rest = n % 100;
    if (!rest) return `${DIGITS[hundreds]}百`;
    const tail = rest < 10 ? `〇${DIGITS[rest]}` : rest < 20 ? `一${belowHundred(rest)}` : belowHundred(rest);
    return `${DIGITS[hundreds]}百${tail}`;
  }
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  return `${DIGITS[thousands]}千${rest ? (rest < 100 ? `〇${chineseNumeral(rest)}` : chineseNumeral(rest)) : ''}`;
}

export function reignYearLabel(n: number): string {
  return n === 1 ? '元年' : `${chineseNumeral(n)}年`;
}
