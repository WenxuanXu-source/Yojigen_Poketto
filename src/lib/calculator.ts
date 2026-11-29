type Token = { type: 'number'; value: number } | { type: 'operator' | 'left' | 'right'; value: string };

function tokenize(expression: string): Token[] {
  const normalized = expression.replace(/[×✕]/g, '*').replace(/÷/g, '/').replace(/[−–—]/g, '-');
  const tokens: Token[] = [];
  let index = 0;
  while (index < normalized.length) {
    const rest = normalized.slice(index);
    const whitespace = rest.match(/^\s+/);
    if (whitespace) { index += whitespace[0].length; continue; }
    const number = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
    if (number) {
      tokens.push({ type: 'number', value: Number(number[0]) });
      index += number[0].length;
      continue;
    }
    const char = normalized[index];
    if ('+-*/^%'.includes(char)) tokens.push({ type: 'operator', value: char });
    else if (char === '(') tokens.push({ type: 'left', value: char });
    else if (char === ')') tokens.push({ type: 'right', value: char });
    else throw new Error('無法辨識的符號');
    index += 1;
  }
  return tokens;
}

export function evaluateExpression(expression: string): number {
  const tokens = tokenize(expression);
  if (!tokens.length) throw new Error('請輸入算式');
  let position = 0;

  const peek = (value?: string) => {
    const token = tokens[position];
    return token && (!value || token.value === value) ? token : undefined;
  };

  const primary = (): number => {
    const token = tokens[position];
    if (!token) throw new Error('算式不完整');
    if (token.type === 'number') { position += 1; return token.value; }
    if (token.type === 'left') {
      position += 1;
      const value = additive();
      if (!peek(')')) throw new Error('括號未閉合');
      position += 1;
      return value;
    }
    throw new Error('算式不完整');
  };

  const postfix = (): number => {
    let value = primary();
    while (peek('%')) { position += 1; value /= 100; }
    return value;
  };

  const power = (): number => {
    const left = postfix();
    if (peek('^')) { position += 1; return left ** unary(); }
    return left;
  };

  const unary = (): number => {
    if (peek('+')) { position += 1; return unary(); }
    if (peek('-')) { position += 1; return -unary(); }
    return power();
  };

  const multiplicative = (): number => {
    let value = unary();
    while (peek('*') || peek('/')) {
      const operator = tokens[position++].value;
      const right = unary();
      if (operator === '/' && right === 0) throw new Error('不能除以零');
      value = operator === '*' ? value * right : value / right;
    }
    return value;
  };

  const additive = (): number => {
    let value = multiplicative();
    while (peek('+') || peek('-')) {
      const operator = tokens[position++].value;
      const right = multiplicative();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  };

  const result = additive();
  if (position !== tokens.length) throw new Error('算式有誤');
  if (!Number.isFinite(result)) throw new Error('結果超出範圍');
  return Number.parseFloat(result.toPrecision(12));
}

export function formatCalculation(value: number) {
  if (Object.is(value, -0)) return '0';
  return String(value);
}
