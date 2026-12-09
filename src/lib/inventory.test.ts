import { describe, expect, it } from 'vitest';
import readXlsxFile from 'read-excel-file/node';
import {
  buildLines, EMPTY_SHELF, exportFileName, exportRows, packLabel, parseLines, sortShelfToList, toBaseQuantity, toCsv, toXlsx,
  type Shelf,
} from './inventory';
import { columnName, sheetName } from './xlsx';

const art = (id: string, name: string, storageSortOrder = 0, unit = 'kg') => ({ id, name, unit, storageSortOrder });
const shelves = (list: Partial<Shelf>[]) => {
  const m = new Map(list.map(s => [s.articleId!, { ...EMPTY_SHELF(s.articleId!), ...s }]));
  return (id: string) => m.get(id) ?? EMPTY_SHELF(id);
};

describe('inventory', () => {
  it('keeps the order of the storage on the purchase list, positions do not change it', () => {
    const sorted = sortShelfToList([art('x', 'X', 2), art('a', 'B', 0), art('b', 'A', 0), art('c', 'C', 1)]);
    expect(sorted.map(a => a.id)).toEqual(['b', 'a', 'c', 'x']);
    const shelfOf = shelves([{ articleId: 'x', position: 'A1' }]);
    expect(buildLines([art('x', 'X', 2), art('c', 'C', 1)], shelfOf, () => null).map(l => l.articleId)).toEqual(['c', 'x']);
  });

  it('converts packs to the base unit', () => {
    expect(toBaseQuantity(4, { ...EMPTY_SHELF('a'), packName: 'karton', packSize: 6 })).toBe(24);
    expect(toBaseQuantity(1.5, EMPTY_SHELF('a'))).toBe(1.5);
    expect(toBaseQuantity(2, { ...EMPTY_SHELF('a'), packName: 'karton', packSize: null })).toBeNull();
    expect(packLabel({ ...EMPTY_SHELF('a'), packName: 'karton', packSize: 0.5 }, 'kg')).toBe('karton (0,5 kg)');
    expect(packLabel(EMPTY_SHELF('a'), 'kos')).toBe('kos');
  });

  it('builds lines with uncounted articles as null', () => {
    const shelfOf = shelves([{ articleId: 'a', position: 'A1', packName: 'karton', packSize: 6 }]);
    const lines = buildLines([art('a', 'Moka'), art('b', 'Sol')], shelfOf, id => (id === 'a' ? 3 : null));
    expect(lines).toEqual([
      { articleId: 'a', article: 'Moka', position: 'A1', pack: 'karton (6 kg)', packSize: 6, quantity: 3, unit: 'kg', baseQuantity: 18 },
      { articleId: 'b', article: 'Sol', position: '', pack: 'kg', packSize: null, quantity: null, unit: 'kg', baseQuantity: null },
    ]);
    expect(parseLines(JSON.parse(JSON.stringify(lines)))).toEqual(lines);
    expect(parseLines('x')).toEqual([]);
  });

  it('writes CSV for Slovenian Excel', () => {
    const csv = toCsv([['a;b', 1.5, null], ['"x"', 2, 'č']]);
    expect(csv).toBe('﻿"a;b";1,5;\r\n"""x""";2;č\r\n');
  });

  it('writes an xlsx Excel can read', async () => {
    const lines = buildLines([art('a', 'Moka & <sol>')], shelves([{ articleId: 'a', position: 'A1', packName: 'karton', packSize: 6 }]), () => 2);
    const rows = exportRows(lines, { storageName: 'Hladilnik', category: 'Hrana', date: new Date(2026, 11, 9) });
    const sheets = await readXlsxFile(Buffer.from(toXlsx(rows, 'Hladilnik')));
    const data = (Array.isArray(sheets[0]) ? sheets : (sheets as unknown as { data: unknown[][] }[])[0].data) as unknown[][];
    expect(data[0][0]).toBe('Skladišče');
    expect(data[1].slice(2, 8)).toEqual(['A1', 'Moka & <sol>', 'karton (6 kg)', 2, 12, 'kg']);
  });

  it('names columns, sheets and files safely', () => {
    expect([columnName(0), columnName(25), columnName(26)]).toEqual(['A', 'Z', 'AA']);
    expect(sheetName('a/b:c')).toBe('a b c');
    expect(exportFileName('Suho/Klet', new Date(2026, 0, 5), 'csv')).toBe('Inventura Suho-Klet 2026-01-05.csv');
  });
});
