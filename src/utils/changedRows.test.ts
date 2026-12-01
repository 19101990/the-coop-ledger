import { describe, expect, it } from 'vitest';
import { requireChanged } from './changedRows';

describe('requireChanged', () => {
  it('accepts changed rows', () => {
    expect(() => requireChanged([{ id: 1 }])).not.toThrow();
  });

  it('throws when nothing was changed', () => {
    expect(() => requireChanged([])).toThrow('nothing was changed');
    expect(() => requireChanged(null)).toThrow('nothing was changed');
  });
});
