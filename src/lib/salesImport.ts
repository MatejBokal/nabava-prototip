import * as XLSX from 'xlsx';
import { normalizeText } from '@/lib/utils';

export interface SalesRow {
  name: string;
  qty: number;
}

/** Selling 1 x `salesName` uses `factor` `unit` of the article. Stored in `sales_recipes`. */
export interface SalesRecipe {
  id: string;
  salesName: string;
  articleId: string;
  factor: number;
  unit: string;
}

/** Consumption is rounded up to whole packages of `packageSize`. Stored in `article_packagings`. */
export interface Packaging {
  articleId: string;
  packageSize: number;
  unit: string;
}

/** Parses "304,00" / "1.234,5" / 12 into a number; NaN when not a number. */
export function parseSiNumber(v: unknown): number {
  if (typeof v === 'number') return v;
  if (v == null) return NaN;
  const s = String(v).trim().replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  return s === '' ? NaN : Number(s);
}

/** Key used to compare names: case-, accent- and whitespace-insensitive. */
export const nameKey = (s: string) => normalizeText(s).replace(/\s+/g, ' ').trim();

/**
 * Reads the weekly sales export (.xls): product name in column B, quantity in column L.
 * Skips headers, section titles and empty rows.
 */
export async function parseSalesFile(file: File): Promise<SalesRow[]> {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null });

  const out: SalesRow[] = [];
  for (const row of rows) {
    const name = row[1];
    const qty = parseSiNumber(row[11]);
    if (typeof name === 'string' && name.trim() && !isNaN(qty) && qty !== 0) {
      const n = name.trim();
      if (n === 'Naziv') continue;
      out.push({ name: n, qty });
    }
  }
  return out;
}

export interface ImportLine {
  articleId: string;
  consumption: number;
  consumptionUnit: string;
  packages: number;
  packageUnit: string;
}

export interface ImportResult {
  lines: ImportLine[];
  /** sales names present in the file that have no recipe yet */
  unknown: SalesRow[];
}

export function computeImport(sales: SalesRow[], recipes: SalesRecipe[], packagings: Packaging[]): ImportResult {
  const recipesByName = new Map<string, SalesRecipe[]>();
  for (const r of recipes) {
    const k = nameKey(r.salesName);
    recipesByName.set(k, [...(recipesByName.get(k) ?? []), r]);
  }
  const pkgByArticle = new Map(packagings.map(p => [p.articleId, p]));

  const consumption = new Map<string, { qty: number; unit: string }>();
  const unknown = new Map<string, SalesRow>();

  for (const row of sales) {
    const matched = recipesByName.get(nameKey(row.name));
    if (!matched) {
      const prev = unknown.get(nameKey(row.name));
      unknown.set(nameKey(row.name), { name: prev?.name ?? row.name, qty: (prev?.qty ?? 0) + row.qty });
      continue;
    }
    for (const r of matched) {
      const prev = consumption.get(r.articleId) ?? { qty: 0, unit: r.unit };
      prev.qty += row.qty * r.factor;
      if (r.unit) prev.unit = r.unit;
      consumption.set(r.articleId, prev);
    }
  }

  const lines = Array.from(consumption.entries()).map(([articleId, c]) => {
    const pkg = pkgByArticle.get(articleId);
    const pkgSize = pkg && pkg.packageSize > 0 ? pkg.packageSize : 1;
    return {
      articleId,
      consumption: Math.round(c.qty * 1000) / 1000,
      consumptionUnit: c.unit,
      packages: Math.ceil((c.qty - 1e-9) / pkgSize),
      packageUnit: pkg?.unit || c.unit,
    };
  }).filter(l => l.packages > 0);

  return { lines, unknown: [...unknown.values()] };
}

/* ─── One-off import of the old Google Sheet (downloaded as .xlsx) ─── */

export interface RecipeSheetRow { salesName: string; articleName: string; factor: number; unit: string }
export interface PackagingSheetRow { articleName: string; packageSize: number; unit: string }

/** Finds a tab by name (accent/case-insensitive), e.g. "Recepture" or "Pakiranja". */
function findSheet(wb: XLSX.WorkBook, name: string): XLSX.WorkSheet | undefined {
  const sheetName = wb.SheetNames.find(n => nameKey(n) === nameKey(name));
  return sheetName ? wb.Sheets[sheetName] : undefined;
}

const cell = (v: unknown) => (v == null ? '' : String(v).trim());

/** Parses the rows of the "Recepture" (A: sales name, B: article, C: factor, D: unit) and
 * "Pakiranja" (A: article, B: package size, C: unit) tabs. The first row of each is a header. */
export function parseRecipeRows(recipeRows: unknown[][], packagingRows: unknown[][]) {
  const recipes: RecipeSheetRow[] = recipeRows.slice(1)
    .filter(r => cell(r[0]) && cell(r[1]))
    .map(r => ({
      salesName: cell(r[0]),
      articleName: cell(r[1]),
      factor: parseSiNumber(r[2]) || 1,
      unit: cell(r[3]),
    }));
  const packagings: PackagingSheetRow[] = packagingRows.slice(1)
    .filter(r => cell(r[0]))
    .map(r => ({
      articleName: cell(r[0]),
      packageSize: parseSiNumber(r[1]) || 1,
      unit: cell(r[2]),
    }));
  return { recipes, packagings };
}

export async function parseRecipeWorkbook(file: File) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const rec = findSheet(wb, 'Recepture');
  const pak = findSheet(wb, 'Pakiranja');
  if (!rec && !pak) throw new Error('V datoteki ni zavihkov "Recepture" ali "Pakiranja".');
  const rows = (s?: XLSX.WorkSheet) => (s ? XLSX.utils.sheet_to_json<unknown[]>(s, { header: 1, defval: null }) : []);
  return parseRecipeRows(rows(rec), rows(pak));
}

/** Maps sheet article names to app article ids; rows whose article is not in the app are reported, not saved. */
export function matchRecipeRows(
  parsed: { recipes: RecipeSheetRow[]; packagings: PackagingSheetRow[] },
  articles: { id: string; name: string }[],
) {
  const idByName = new Map(articles.map(a => [nameKey(a.name), a.id]));
  const missing = new Set<string>();
  const recipes: Omit<SalesRecipe, 'id'>[] = [];
  for (const r of parsed.recipes) {
    const articleId = idByName.get(nameKey(r.articleName));
    if (!articleId) { missing.add(r.articleName); continue; }
    recipes.push({ salesName: r.salesName, articleId, factor: r.factor, unit: r.unit });
  }
  const packagings = new Map<string, Packaging>();
  for (const p of parsed.packagings) {
    const articleId = idByName.get(nameKey(p.articleName));
    if (!articleId) { missing.add(p.articleName); continue; }
    packagings.set(articleId, { articleId, packageSize: p.packageSize, unit: p.unit });
  }
  return { recipes, packagings: [...packagings.values()], missingArticles: [...missing] };
}
