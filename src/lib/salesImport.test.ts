import { describe, it, expect } from 'vitest';
import { computeImport, parseRecipeRows, matchRecipeRows, parseSiNumber } from './salesImport';

describe('computeImport', () => {
  const recipes = [
    { id: '1', salesName: 'Burger', articleId: 'bun', factor: 1, unit: 'kos' },
    { id: '2', salesName: 'Burger', articleId: 'meat', factor: 0.15, unit: 'kg' },
    { id: '3', salesName: 'Čevapčiči', articleId: 'meat', factor: 0.2, unit: 'kg' },
  ];
  const packagings = [
    { articleId: 'bun', packageSize: 12, unit: 'vreča' },
    { articleId: 'meat', packageSize: 5, unit: 'karton' },
  ];

  it('sums consumption across sales names and rounds up to whole packages', () => {
    const res = computeImport([{ name: 'burger', qty: 30 }, { name: 'CEVAPCICI', qty: 10 }], recipes, packagings);
    const bun = res.lines.find(l => l.articleId === 'bun')!;
    const meat = res.lines.find(l => l.articleId === 'meat')!;
    expect(bun).toMatchObject({ consumption: 30, packages: 3, packageUnit: 'vreča' });
    expect(meat).toMatchObject({ consumption: 6.5, consumptionUnit: 'kg', packages: 2, packageUnit: 'karton' });
  });

  it('orders single units when an article has no packaging', () => {
    const res = computeImport([{ name: 'Burger', qty: 3 }], recipes, []);
    expect(res.lines.find(l => l.articleId === 'meat')).toMatchObject({ packages: 1, packageUnit: 'kg' });
  });

  it('collects unknown sales names, summing repeats', () => {
    const res = computeImport([{ name: 'Kava', qty: 2 }, { name: 'kava ', qty: 3 }], recipes, packagings);
    expect(res.lines).toEqual([]);
    expect(res.unknown).toEqual([{ name: 'Kava', qty: 5 }]);
  });
});

describe('recipe workbook import', () => {
  const parsed = parseRecipeRows(
    [
      ['Prodajni naziv', 'Artikel', 'Faktor', 'Enota'],
      ['Burger', 'Žemlja', '1', 'kos'],
      ['Burger', 'Mleto meso', '0,15', 'kg'],
      ['Pivo', 'Neobstoječ artikel', 1, 'l'],
      [null, null, null, null],
    ],
    [
      ['Artikel', 'Pakiranje', 'Enota'],
      ['zemlja', '12', 'vreča'],
    ],
  );

  it('parses Slovenian decimals and skips the header and empty rows', () => {
    expect(parsed.recipes).toHaveLength(3);
    expect(parsed.recipes[1]).toEqual({ salesName: 'Burger', articleName: 'Mleto meso', factor: 0.15, unit: 'kg' });
    expect(parsed.packagings).toEqual([{ articleName: 'zemlja', packageSize: 12, unit: 'vreča' }]);
  });

  it('matches article names accent-insensitively and reports missing ones', () => {
    const m = matchRecipeRows(parsed, [{ id: 'a1', name: 'Žemlja' }, { id: 'a2', name: 'Mleto  meso' }]);
    expect(m.recipes.map(r => r.articleId)).toEqual(['a1', 'a2']);
    expect(m.packagings).toEqual([{ articleId: 'a1', packageSize: 12, unit: 'vreča' }]);
    expect(m.missingArticles).toEqual(['Neobstoječ artikel']);
  });
});

describe('parseSiNumber', () => {
  it('handles thousands separators and decimal commas', () => {
    expect(parseSiNumber('1.234,5')).toBe(1234.5);
    expect(parseSiNumber('')).toBeNaN();
  });
});
