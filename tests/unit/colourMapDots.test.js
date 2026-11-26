import * as d3 from 'd3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveColours } from '../../src/utils/colourMapDots.js';

describe('resolveColours', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ['CBblue', 'interpolateBlues'],
    ['CBpurple', 'interpolatePurples'],
    ['BuPu', 'interpolateBuPu'],
    ['PuBuGn', 'interpolatePuBuGn'],
    ['YlGn', 'interpolateYlGn'],
    ['YlOrRd', 'interpolateYlOrRd']
  ])('uses the %s ColorBrewer gradient', (colourScale, interpolatorName) => {
    vi.stubGlobal('d3', d3);

    const records = resolveColours([{ val: 1 }, { val: 2 }], 'none', colourScale);

    expect(records.map(({ colour }) => colour)).toEqual([
      d3[interpolatorName](0),
      d3[interpolatorName](1)
    ]);
  });

  it.each(['blue', 'purple'])('keeps the web colour %s as a solid colour', (colour) => {
    vi.stubGlobal('d3', d3);

    const records = resolveColours([{ val: 1 }, { val: 2 }], 'none', colour);

    expect(records.map(({ colour: recordColour }) => recordColour)).toEqual([colour, colour]);
  });
});
