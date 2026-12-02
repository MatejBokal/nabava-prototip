/** How many article units one recipe unit is, when the units are the usual weights and volumes. */
const SCALE: Record<string, [string, number]> = {
  mg: ['g', 0.001], g: ['g', 1], dag: ['g', 10], kg: ['g', 1000],
  ml: ['l', 0.001], cl: ['l', 0.01], dl: ['l', 0.1], l: ['l', 1],
};

/** e.g. recipe in g, article in kg: 0.001. Unknown or different kinds (g vs kos): 1, the buyer sets it. */
export function suggestFactor(fromUnit: string, toUnit: string): number {
  const a = SCALE[fromUnit.trim().toLowerCase()];
  const b = SCALE[toUnit.trim().toLowerCase()];
  if (a && b && a[0] === b[0]) return a[1] / b[1];
  return 1;
}
