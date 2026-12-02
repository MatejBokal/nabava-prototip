/**
 * Reads recipes from the "MERITVE PRIPRAVLJALNICE" workbook (tabs "Izdelki" and "Sestavine"),
 * downloaded from Google Sheets as .xlsx. Pure: takes the sheets as rows of cells.
 */

export interface ImportedIngredient { component: string; name: string; quantity: number; unit: string }
export interface ImportedRecipe {
  code: string;
  name: string;
  category: string;
  yieldQuantity: number;
  yieldUnit: string;
  note: string;
  ingredients: ImportedIngredient[];
}
export interface SheetRows { sheet: string; data: unknown[][] }
export interface RecipeImportResult { recipes: ImportedRecipe[]; problems: string[] }

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v)).trim();
const norm = (v: unknown) => text(v).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** "1,5", " 20 ", 13 -> number; anything else -> null. */
export function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = text(v).replace(/\s/g, '').replace(',', '.');
  if (!t || !/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

/** "kozarec (1,5 kg čebule)" -> "kozarec": the unit without the explanation in brackets. */
export function shortUnit(v: unknown): string {
  return text(v).split(' (')[0].trim();
}

function table(sheets: SheetRows[], name: string, needed: string[]) {
  const sheet = sheets.find(s => norm(s.sheet) === norm(name));
  if (!sheet) return { error: `V datoteki ni zavihka »${name}«.` };
  const header = (sheet.data[0] ?? []).map(norm);
  const col: Record<string, number> = {};
  for (const h of needed) {
    const i = header.indexOf(norm(h));
    if (i === -1) return { error: `V zavihku »${name}« ni stolpca »${h}«.` };
    col[h] = i;
  }
  return { rows: sheet.data.slice(1), col };
}

export function parseRecipeWorkbook(sheets: SheetRows[]): RecipeImportResult {
  const problems: string[] = [];
  const products = table(sheets, 'Izdelki', ['Izdelek ID', 'Izdelek', 'Kategorija', 'Osnovni batch', 'Enota batcha', 'Enota izplena', 'Pričakovan izplen (enot)']);
  const parts = table(sheets, 'Sestavine', ['Izdelek ID', 'Komponenta', 'Zap.', 'Sestavina', 'Količina (1x)', 'Enota']);
  if ('error' in products) return { recipes: [], problems: [products.error!] };
  if ('error' in parts) return { recipes: [], problems: [parts.error!] };

  const byCode = new Map<string, ImportedRecipe>();
  for (const row of products.rows!) {
    const c = products.col!;
    const code = text(row[c['Izdelek ID']]);
    const name = text(row[c['Izdelek']]);
    if (!code || !name) continue;
    if (byCode.has(code)) { problems.push(`Izdelek ID ${code} je v zavihku Izdelki dvakrat; uporabljen je prvi.`); continue; }
    const yieldQty = toNumber(row[c['Pričakovan izplen (enot)']]);
    const yieldUnit = shortUnit(row[c['Enota izplena']]);
    const batch = [text(row[c['Osnovni batch']]), text(row[c['Enota batcha']])].filter(Boolean).join(' ');
    const notes = [
      batch && `Osnovni batch: ${batch}`,
      text(row[c['Enota izplena']]) && `Enota izplena: ${text(row[c['Enota izplena']])}`,
    ].filter(Boolean);
    if (!(yieldQty && yieldQty > 0) || !yieldUnit) {
      notes.push('[DOPOLNITI] izplen: recept je zaenkrat za 1 batch.');
      problems.push(`${name}: ni izplena, recept je za 1 batch.`);
    }
    byCode.set(code, {
      code, name, category: text(row[c['Kategorija']]),
      yieldQuantity: yieldQty && yieldQty > 0 && yieldUnit ? yieldQty : 1,
      yieldUnit: yieldQty && yieldQty > 0 && yieldUnit ? yieldUnit : 'batch',
      note: notes.join('\n'),
      ingredients: [],
    });
  }

  const ordered: { recipe: ImportedRecipe; sort: number; line: ImportedIngredient }[] = [];
  parts.rows!.forEach((row, i) => {
    const c = parts.col!;
    const code = text(row[c['Izdelek ID']]);
    const name = text(row[c['Sestavina']]);
    if (!code || !name) return;
    const recipe = byCode.get(code);
    if (!recipe) { problems.push(`Sestavina »${name}« spada k izdelku ${code}, ki ga v zavihku Izdelki ni.`); return; }
    const quantity = toNumber(row[c['Količina (1x)']]);
    if (quantity === null) problems.push(`${recipe.name}: sestavina »${name}« nima količine.`);
    ordered.push({
      recipe, sort: toNumber(row[c['Zap.']]) ?? 1000 + i,
      line: { component: text(row[c['Komponenta']]), name, quantity: quantity ?? 0, unit: text(row[c['Enota']]) },
    });
  });
  ordered.sort((a, b) => a.sort - b.sort);
  for (const { recipe, line } of ordered) recipe.ingredients.push(line);
  // Keep components together, in the order they first appear.
  for (const r of byCode.values()) {
    const order = [...new Set(r.ingredients.map(x => x.component))];
    r.ingredients.sort((a, b) => order.indexOf(a.component) - order.indexOf(b.component));
    if (r.ingredients.length === 0) problems.push(`${r.name}: nima sestavin.`);
  }
  return { recipes: [...byCode.values()], problems };
}
