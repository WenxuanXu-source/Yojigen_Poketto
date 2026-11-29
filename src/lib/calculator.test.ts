import { describe, expect, it } from 'vitest';
import { evaluateExpression } from './calculator';

describe('evaluateExpression', () => {
  it('follows arithmetic precedence', () => {
    expect(evaluateExpression('2 + 3 × 4')).toBe(14);
    expect(evaluateExpression('(2 + 3) × 4')).toBe(20);
  });

  it('supports powers, unary signs and percentages', () => {
    expect(evaluateExpression('2^3^2')).toBe(512);
    expect(evaluateExpression('-2^2')).toBe(-4);
    expect(evaluateExpression('200 * 10%')).toBe(20);
  });

  it('avoids floating point display noise', () => {
    expect(evaluateExpression('0.1 + 0.2')).toBe(0.3);
  });

  it('rejects malformed expressions and division by zero', () => {
    expect(() => evaluateExpression('1 / 0')).toThrow('不能除以零');
    expect(() => evaluateExpression('(1 + 2')).toThrow();
    expect(() => evaluateExpression('1;alert(1)')).toThrow();
  });
});
