import { describe, it, expect } from 'vitest';
import { parseRecipeWorkbook, shortUnit, toNumber } from './recipeImport';

// Same shape as the real tabs (headers as in MERITVE PRIPRAVLJALNICE); made-up products.
const izdelki = [
  ['Izdelek ID', 'Izdelek', 'Kategorija', 'Osnovni batch', 'Enota batcha', 'Enota izplena', 'Pričakovan izplen (enot)', 'Rok uporabe (dni)'],
  ['OMA', 'Testna omaka', 'Omake', '10', 'kg omake', 'bidon 1 l (folija + pokrov)', '9', '60'],
  ['PIS', 'Testni piškot', 'Sladice', '1', 'batch (dvojni recept)', 'kos (16/vrečko)', '', ''],
  ['', '', '', '', '', '', '', ''],
];
const sestavine = [
  ['Izdelek ID', 'Komponenta', 'Zap.', 'Sestavina', 'Količina (1x)', 'Enota', 'Alergen'],
  ['OMA', '', '2', 'Med', '2370', 'g', ''],
  ['OMA', '', '1', 'Gorčica', '920,5', 'g', 'gorčica'],
  ['PIS', 'Testo', '1', 'Moka', 8800, 'g', 'gluten'],
  ['PIS', 'Nadev', '1', 'Čokolada', '', 'g', ''],
  ['XXX', '', '1', 'Sol', '1', 'g', ''],
];
const sheets = [{ sheet: 'Izdelki', data: izdelki }, { sheet: 'Sestavine', data: sestavine }, { sheet: 'Meritve', data: [] }];

describe('recipe import', () => {
  it('reads products with yield and ingredients in order', () => {
    const { recipes } = parseRecipeWorkbook(sheets);
    expect(recipes.map(r => r.code)).toEqual(['OMA', 'PIS']);
    const oma = recipes[0];
    expect(oma).toMatchObject({ name: 'Testna omaka', category: 'Omake', yieldQuantity: 9, yieldUnit: 'bidon 1 l' });
    expect(oma.note).toContain('Osnovni batch: 10 kg omake');
    expect(oma.ingredients).toEqual([
      { component: '', name: 'Gorčica', quantity: 920.5, unit: 'g' },
      { component: '', name: 'Med', quantity: 2370, unit: 'g' },
    ]);
  });
  it('makes a recipe without yield a 1-batch recipe and says so', () => {
    const { recipes, problems } = parseRecipeWorkbook(sheets);
    expect(recipes[1]).toMatchObject({ yieldQuantity: 1, yieldUnit: 'batch' });
    expect(recipes[1].note).toContain('[DOPOLNITI]');
    expect(recipes[1].ingredients.map(i => i.component)).toEqual(['Testo', 'Nadev']);
    expect(problems).toEqual(expect.arrayContaining([
      expect.stringContaining('Testni piškot: ni izplena'),
      expect.stringContaining('»Čokolada« nima količine'),
      expect.stringContaining('izdelku XXX'),
    ]));
  });
  it('explains a wrong file', () => {
    expect(parseRecipeWorkbook([{ sheet: 'List1', data: [] }]).problems).toEqual(['V datoteki ni zavihka »Izdelki«.']);
    expect(parseRecipeWorkbook([{ sheet: 'izdelki', data: [['Izdelek']] }, { sheet: 'Sestavine', data: [] }]).problems[0]).toContain('ni stolpca »Izdelek ID«');
  });
  it('reads numbers and units the way they are typed', () => {
    expect(toNumber('1,5')).toBe(1.5);
    expect(toNumber(' 20 ')).toBe(20);
    expect(toNumber('cca 3')).toBeNull();
    expect(shortUnit('kozarec (1,5 kg čebule)')).toBe('kozarec');
  });
});
