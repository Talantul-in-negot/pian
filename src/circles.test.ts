import { describe, expect, it } from 'vitest';
import { joinNeighbours } from './circles';

const n = (start: number, x: number, staff = 1, y = 0) => ({ start, duration: 1, staff, x, y });

describe('ovals around circled notes', () => {
  it('joins neighbours, and splits at a gap, another hand or a new row', () => {
    const sizes = joinNeighbours([n(0, 0), n(1, 20), n(3, 60), n(1, 20, 2), n(4, 5, 1, 200)]).map((g) => g.length);
    expect(sizes).toEqual([2, 1, 1, 1]);
  });
});
