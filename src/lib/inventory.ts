/**
 * Inventory (stocktaking) per storage, counted "shelf to list": the list follows the shelves
 * (by position), and every quantity is typed in the unit it sits on the shelf in (its pack).
 * Pure functions: sorting, conversion to the article's own unit, and the export tables.
 */
import { buildXlsx, type Cell } from './xlsx';

/** Where an article stands and how it sits on the shelf. */
export interface Shelf {
  articleId: string;
  /** e.g. "A3"; empty when not set. */
  position: string;
  /** e.g. "karton"; empty: counted in the article's own unit. */
  packName: string;
  /** How many of the article's units one pack holds (e.g. 6 kg in a karton); null: unknown. */
  packSize: number | null;
}

export interface Count { storageId: string; articleId: string; quantity: number }

/** One line of an inventory, as counted. Saved inventories keep these as they were. */
export interface InventoryLine {
  articleId: string;
  article: string;
  position: string;
  /** What was counted, e.g. "karton (6 kg)" or "kg". */
  pack: string;
  packSize: number | null;
  /** In packs; null: not counted. */
  quantity: number | null;
  /** The article's own unit. */
  unit: string;
  /** quantity in the article's own unit; null when not counted or the pack size is unknown. */
  baseQuantity: number | null;
}

export interface SavedInventory {
  id: string;
  organizationId?: string;
  storageId: string | null;
  storageName: string;
  category: string;
  createdAt: string;
  createdByEmail: string;
  lines: InventoryLine[];
}

interface ArticleLike { id: string; name: string; unit: string; storageSortOrder: number }

export const EMPTY_SHELF = (articleId: string): Shelf => ({ articleId, position: '', packName: '', packSize: null });

const round = (n: number) => Math.round(n * 1000) / 1000;

/** The unit a quantity is typed in on the shelf. */
export function countUnit(shelf: Shelf, unit: string): string {
  return shelf.packName.trim() || unit;
}

/** "karton (6 kg)", "karton" or, without a pack, the article's unit. */
export function packLabel(shelf: Shelf, unit: string): string {
  const name = shelf.packName.trim();
  if (!name) return unit;
  return shelf.packSize ? `${name} (${fmt(shelf.packSize)} ${unit})` : name;
}

/** Packs counted -> the article's own unit; null when the pack size is unknown. */
export function toBaseQuantity(quantity: number, shelf: Shelf): number | null {
  if (!shelf.packName.trim()) return round(quantity);
  return shelf.packSize ? round(quantity * shelf.packSize) : null;
}

/** "A3" before "A10"; articles without a position last, in their order in the storage. */
export function compareShelf<T extends ArticleLike>(a: T, b: T, shelfOf: (id: string) => Shelf): number {
  const pa = shelfOf(a.id).position.trim();
  const pb = shelfOf(b.id).position.trim();
  if (pa && !pb) return -1;
  if (!pa && pb) return 1;
  if (pa !== pb) return pa.localeCompare(pb, 'sl', { numeric: true, sensitivity: 'base' });
  return a.storageSortOrder - b.storageSortOrder || a.name.localeCompare(b.name, 'sl');
}

export function sortShelfToList<T extends ArticleLike>(articles: T[], shelfOf: (id: string) => Shelf): T[] {
  return [...articles].sort((a, b) => compareShelf(a, b, shelfOf));
}

export function buildLines(articles: ArticleLike[], shelfOf: (id: string) => Shelf, quantityOf: (id: string) => number | null): InventoryLine[] {
  return sortShelfToList(articles, shelfOf).map(a => {
    const shelf = shelfOf(a.id);
    const quantity = quantityOf(a.id);
    return {
      articleId: a.id,
      article: a.name,
      position: shelf.position.trim(),
      pack: packLabel(shelf, a.unit),
      packSize: shelf.packName.trim() ? shelf.packSize : null,
      quantity,
      unit: a.unit,
      baseQuantity: quantity === null ? null : toBaseQuantity(quantity, shelf),
    };
  });
}

/** 1.5 -> "1,5" */
export function fmt(n: number): string {
  return String(round(n)).replace('.', ',');
}

export const EXPORT_HEADER = ['Skladišče', 'Področje', 'Pozicija', 'Artikel', 'Pakiranje', 'Količina', 'Količina v osnovni enoti', 'Osnovna enota', 'Datum'];

export interface ExportInfo { storageName: string; category: string; date: Date }

export function exportRows(lines: InventoryLine[], info: ExportInfo): Cell[][] {
  const date = info.date.toLocaleDateString('sl-SI');
  return [
    EXPORT_HEADER,
    ...lines.map(l => [info.storageName, info.category, l.position, l.article, l.pack, l.quantity, l.baseQuantity, l.unit, date]),
  ];
}

/** CSV for Excel in Slovenian settings: ";" between columns, decimal comma, BOM for č/š/ž. */
export function toCsv(rows: Cell[][]): string {
  const cell = (v: Cell) => {
    if (v === null) return '';
    const s = typeof v === 'number' ? fmt(v) : v;
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + rows.map(r => r.map(cell).join(';')).join('\r\n') + '\r\n';
}

export function toXlsx(rows: Cell[][], sheet: string): Uint8Array {
  return buildXlsx(sheet, rows);
}

/** "Inventura Hladilnik 2026-12-09.xlsx" without characters file systems refuse. */
export function exportFileName(storageName: string, date: Date, ext: 'xlsx' | 'csv'): string {
  const d = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const name = `Inventura ${storageName} ${d}`.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim();
  return `${name}.${ext}`;
}

/** Quick summary for the list: how many articles are counted. */
export function countedSummary(lines: InventoryLine[]): { counted: number; total: number } {
  return { counted: lines.filter(l => l.quantity !== null).length, total: lines.length };
}

/** Lines saved by the database may be missing fields (older shapes); fill them in safely. */
export function parseLines(raw: unknown): InventoryLine[] {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  return raw.filter(x => x && typeof x === 'object').map(x => {
    const o = x as Record<string, unknown>;
    return {
      articleId: str(o.articleId), article: str(o.article), position: str(o.position), pack: str(o.pack),
      packSize: num(o.packSize), quantity: num(o.quantity), unit: str(o.unit), baseQuantity: num(o.baseQuantity),
    };
  });
}
