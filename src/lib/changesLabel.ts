/** "1 sprememba", "2 spremembi", "3 spremembe", "5 sprememb" (Slovenian plural forms). */
export function changesLabel(n: number): string {
  const mod = n % 100;
  if (mod === 1) return `${n} sprememba čaka`;
  if (mod === 2) return `${n} spremembi čakata`;
  if (mod === 3 || mod === 4) return `${n} spremembe čakajo`;
  return `${n} sprememb čaka`;
}
