import { describe, expect, it } from 'vitest';
import { parseMoney, toMoneyInput } from './money';

describe('parseMoney', () => {
  it('accepts a comma or a point', () => {
    expect(parseMoney('6,50')).toBe(6.5);
    expect(parseMoney('6.50')).toBe(6.5);
    expect(parseMoney('6,5')).toBe(6.5);
    expect(parseMoney(' 6 ')).toBe(6);
    expect(parseMoney('1234,05')).toBe(1234.05);
    expect(parseMoney(',5')).toBe(0.5);
    expect(parseMoney('6,')).toBe(6);
    expect(parseMoney('0')).toBe(0);
  });

  it('rejects an empty field', () => {
    for (const text of ['', ' ', ',', '.']) expect(parseMoney(text)).toBeNull();
  });

  it('rejects negatives and anything unclear instead of guessing', () => {
    for (const text of ['-5', '1.234', '1,234', '1.234,50', '6,5,0', '1e3', 'abc', '6 50']) expect(parseMoney(text)).toBeNull();
  });
});

describe('toMoneyInput', () => {
  it('round-trips with parseMoney', () => {
    expect(toMoneyInput(6)).toBe('6,00');
    for (const n of [0, 0.5, 6, 12.34, 1234.05]) expect(parseMoney(toMoneyInput(n))).toBe(n);
  });
});
