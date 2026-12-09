import { supabase } from '@/integrations/supabase/client';
import { queryClient } from './sync';
import { keys } from './tables';
import { linksKey, organizationKey, requestsKey } from './departments';
import { recipesKey } from './recipes';
import { categoriesKey } from './members';
import { countsKey, historyKey, shelfKey } from './inventory';

/** Which cached query each table's changes (by other people) should reload. */
const TABLES: Record<string, readonly string[]> = {
  suppliers: keys.suppliers,
  articles: keys.articles,
  user_orders: keys.orders,
  email_templates: keys.emailTemplates,
  storage_types: keys.storageTypes,
  article_recipes: keys.recipes,
  recipe_exclusions: keys.recipes,
  departments: organizationKey,
  department_requests: requestsKey,
  department_request_lines: requestsKey,
  department_request_reviews: requestsKey,
  recipes: recipesKey,
  recipe_ingredients: recipesKey,
  article_shelf: shelfKey,
  inventory_counts: countsKey,
  inventories: historyKey,
};

let started = false;

/**
 * One realtime channel for the whole app. A bulk change fires one event per row, so reloads
 * are bunched per query. Reloads keep still-unsaved local changes on top (see withPending).
 */
export function startRealtime(): void {
  if (started) return;
  started = true;
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const schedule = (key: readonly string[]) => {
    const id = key.join('/');
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => queryClient.invalidateQueries({ queryKey: key }), 300));
  };
  let channel = supabase.channel(`nabava-changes-${Date.now()}-${Math.random()}`);
  for (const [table, key] of Object.entries(TABLES)) {
    channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => schedule(key));
  }
  channel.subscribe();
}
