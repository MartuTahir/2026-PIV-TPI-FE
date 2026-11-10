import {
  fitGridColumns,
  marketCardPageSizeOptions,
  marketPageSizeOptions,
} from './market-page-size';

describe('marketPageSizeOptions', () => {
  it('offers the default, double and four times the default', () => {
    expect(marketPageSizeOptions(6)).toEqual([6, 12, 24]);
    expect(marketPageSizeOptions(10)).toEqual([10, 20, 40]);
  });
});

describe('marketCardPageSizeOptions', () => {
  it('offers whole rows of the grid: 2, 4 and 8 rows', () => {
    expect(marketCardPageSizeOptions(4)).toEqual([8, 16, 32]);
    expect(marketCardPageSizeOptions(3)).toEqual([6, 12, 24]);
    expect(marketCardPageSizeOptions(1)).toEqual([2, 4, 8]);
  });

  it('fills every row of every option, whatever the columns', () => {
    for (const columns of [1, 2, 3, 4, 5, 6]) {
      for (const size of marketCardPageSizeOptions(columns)) {
        expect(size % columns).toBe(0);
      }
    }
  });
});

describe('fitGridColumns', () => {
  it('fits the tracks and the gaps between them, and never fewer than one column', () => {
    // 4 tracks of 320px and 3 gaps of 16px.
    expect(fitGridColumns(1328, 320, 16)).toBe(4);
    expect(fitGridColumns(1327, 320, 16)).toBe(3);
    expect(fitGridColumns(100, 320, 16)).toBe(1);
    expect(fitGridColumns(0, 320, 16)).toBe(1);
  });
});
