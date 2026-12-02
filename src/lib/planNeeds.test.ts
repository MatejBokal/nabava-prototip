import { describe, it, expect } from 'vitest';
import { computePlanNeeds, ingredientKey, type PlanLine, type PlanRecipe } from './planNeeds';

// Sauce: 10 bidons from 6.5 kg mayo + 2370 g honey. Mayo: 5 kg from 4 l oil.
const recipes = (mayoStock: number | null = null): PlanRecipe[] => [
  { id: 'sauce', yieldQuantity: 10, currentStock: null },
  { id: 'mayo', yieldQuantity: 5, currentStock: mayoStock },
];
const line = (recipeId: string, name: string, quantity: number, unit: string, subRecipeId: string | null = null): PlanLine =>
  ({ recipeId, name, quantity, unit, subRecipeId });
const lines = [line('sauce', 'Majoneza', 6.5, 'kg', 'mayo'), line('sauce', ' Med ', 2370, 'g'), line('mayo', 'Olje', 4, 'l')];
const flat = (m: Map<string, { name: string; unit: string; quantity: number }[]>, req: string) =>
  Object.fromEntries((m.get(req) ?? []).map(n => [`${n.name} ${n.unit}`, n.quantity]));

describe('plan to raw materials', () => {
  it('scales by batches and goes through semi-products', () => {
    const needs = computePlanNeeds(recipes(), lines, [{ requestId: 'r', recipeId: 'sauce', quantity: 20 }]);
    // 20 bidons = 2 batches: 13 kg mayo (= 2.6 mayo batches = 10.4 l oil) + 4740 g honey
    expect(flat(needs, 'r')).toEqual({ 'Med g': 4740, 'Olje l': 10.4 });
  });
  it('uses semi-products in stock first', () => {
    const needs = computePlanNeeds(recipes(8), lines, [{ requestId: 'r', recipeId: 'sauce', quantity: 20 }]);
    expect(flat(needs, 'r')['Olje l']).toBe(4); // 13 kg needed, 8 in stock -> 5 kg = 1 batch
    const enough = computePlanNeeds(recipes(20), lines, [{ requestId: 'r', recipeId: 'sauce', quantity: 20 }]);
    expect(flat(enough, 'r')).toEqual({ 'Med g': 4740 });
  });
  it('shares the stock between requests that use the same semi-product', () => {
    const needs = computePlanNeeds(recipes(6.5), lines, [
      { requestId: 'a', recipeId: 'sauce', quantity: 10 }, { requestId: 'b', recipeId: 'sauce', quantity: 10 },
    ]);
    expect(flat(needs, 'a')['Olje l'] + flat(needs, 'b')['Olje l']).toBe(5.2); // 13 - 6.5 = 6.5 kg mayo
  });
  it('a planned semi-product is made as asked, on top of what other products need', () => {
    const needs = computePlanNeeds(recipes(100), lines, [
      { requestId: 'm', recipeId: 'mayo', quantity: 5 }, { requestId: 's', recipeId: 'sauce', quantity: 10 },
    ]);
    expect(flat(needs, 'm')).toEqual({ 'Olje l': 4 });
    expect(flat(needs, 's')).toEqual({ 'Med g': 2370 });
  });
  it('stops at a recipe that leads back to itself', () => {
    const loop = [line('sauce', 'Majoneza', 1, 'kg', 'mayo'), line('mayo', 'Omaka', 1, 'kos', 'sauce'), line('mayo', 'Olje', 1, 'l')];
    const needs = computePlanNeeds(recipes(), loop, [{ requestId: 'r', recipeId: 'sauce', quantity: 10 }]);
    expect(flat(needs, 'r')).toEqual({ 'Omaka kos': 0.2, 'Olje l': 0.2 });
  });
  it('treats names with different spacing or capitals as one raw material', () => {
    expect(ingredientKey('  Gorčica   dijon ')).toBe(ingredientKey('gorčica dijon'));
    const twice = [line('sauce', 'Sol', 10, 'g'), line('sauce', 'sol ', 5, 'g')];
    expect(computePlanNeeds(recipes(), twice, [{ requestId: 'r', recipeId: 'sauce', quantity: 10 }]).get('r')).toHaveLength(1);
  });
});
