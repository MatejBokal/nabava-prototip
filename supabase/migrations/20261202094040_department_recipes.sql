-- Recipes of a department (docs/plans/recepti-pripravljalnice-2026-12-02.md).
-- Recipes are visible only to their department and admins: the buyer gets computed raw materials
-- (department_request_needs) and links each one to an article once (ingredient_links).
-- Touches only tables added since 20261201111231_organizations.sql; existing data is unchanged.

-- ── Recipes ──────────────────────────────────────────────────────────────────────────────────
CREATE TABLE public.recipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  department_id uuid NOT NULL,
  code text,                               -- "Izdelek ID" from the measurement sheet, for re-imports
  name text NOT NULL,
  category text NOT NULL DEFAULT '',
  yield_quantity numeric NOT NULL DEFAULT 1 CHECK (yield_quantity > 0),  -- the recipe makes this many units
  yield_unit text NOT NULL DEFAULT 'kos',
  target_stock numeric CHECK (target_stock >= 0),
  current_stock numeric CHECK (current_stock >= 0),
  note text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, department_id),
  FOREIGN KEY (department_id, organization_id) REFERENCES public.departments(id, organization_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX recipes_code_idx ON public.recipes (department_id, code) WHERE code IS NOT NULL;

-- A line is a raw material (name + unit) or another recipe of the same department.
CREATE TABLE public.recipe_ingredients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id uuid NOT NULL,
  department_id uuid NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  component text NOT NULL DEFAULT '',
  name text NOT NULL DEFAULT '',
  quantity numeric NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit text NOT NULL DEFAULT '',
  sub_recipe_id uuid,
  FOREIGN KEY (recipe_id, department_id) REFERENCES public.recipes(id, department_id) ON DELETE CASCADE,
  FOREIGN KEY (sub_recipe_id, department_id) REFERENCES public.recipes(id, department_id) ON DELETE CASCADE
);
CREATE INDEX recipe_ingredients_recipe_idx ON public.recipe_ingredients (recipe_id);

ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_ingredients ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.recipes, public.recipe_ingredients FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recipes, public.recipe_ingredients TO authenticated;
GRANT ALL ON public.recipes, public.recipe_ingredients TO service_role;
CREATE POLICY "Department manages recipes" ON public.recipes FOR ALL TO authenticated
  USING (private.in_department(department_id) OR private.is_admin(organization_id))
  WITH CHECK (private.in_department(department_id) OR private.is_admin(organization_id));
CREATE POLICY "Department manages recipe_ingredients" ON public.recipe_ingredients FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.recipes r WHERE r.id = recipe_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.recipes r WHERE r.id = recipe_id));

-- ── Requests for a recipe (plan) instead of an article ─────────────────────────────────────────
ALTER TABLE public.department_requests ALTER COLUMN article_id DROP NOT NULL;
ALTER TABLE public.department_requests ADD COLUMN recipe_id uuid REFERENCES public.recipes(id) ON DELETE CASCADE;
ALTER TABLE public.department_requests ADD CONSTRAINT department_requests_one_target
  CHECK ((article_id IS NULL) <> (recipe_id IS NULL));
CREATE UNIQUE INDEX department_requests_open_recipe_idx ON public.department_requests (department_id, recipe_id)
  WHERE status <> 'ordered' AND recipe_id IS NOT NULL;

DROP POLICY "Department inserts department_requests" ON public.department_requests;
CREATE POLICY "Department inserts department_requests" ON public.department_requests FOR INSERT TO authenticated
  WITH CHECK (status <> 'ordered'
    AND (private.in_department(department_id) OR private.is_admin(organization_id))
    AND (article_id IS NULL OR EXISTS (SELECT 1 FROM public.articles a
      WHERE a.id = article_id AND a.organization_id = department_requests.organization_id))
    AND (recipe_id IS NULL OR EXISTS (SELECT 1 FROM public.recipes r
      WHERE r.id = recipe_id AND r.department_id = department_requests.department_id)));

CREATE OR REPLACE FUNCTION private.guard_department_request() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.department_id IS DISTINCT FROM OLD.department_id OR NEW.article_id IS DISTINCT FROM OLD.article_id
     OR NEW.recipe_id IS DISTINCT FROM OLD.recipe_id THEN
    RAISE EXCEPTION 'A request cannot be moved' USING ERRCODE = '42501';
  END IF;
  IF (NEW.status = 'ordered' OR OLD.status = 'ordered')
     AND (NEW.quantity IS DISTINCT FROM OLD.quantity
       OR NEW.submitted_quantity IS DISTINCT FROM OLD.submitted_quantity) THEN
    RAISE EXCEPTION 'An ordered request cannot be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

-- Raw materials a submitted recipe request needs, computed by the department at "Oddaj".
-- `ingredient_key` is the normalized name, so "Gorčica" and "gorčica " are one ingredient.
CREATE TABLE public.department_request_needs (
  request_id uuid NOT NULL REFERENCES public.department_requests(id) ON DELETE CASCADE,
  ingredient_key text NOT NULL,
  unit text NOT NULL DEFAULT '',
  name text NOT NULL,
  quantity numeric NOT NULL CHECK (quantity >= 0),
  PRIMARY KEY (request_id, ingredient_key, unit)
);
ALTER TABLE public.department_request_needs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.department_request_needs FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.department_request_needs TO authenticated;
GRANT ALL ON public.department_request_needs TO service_role;
-- Visible to whoever sees the request; written by the department while it is not ordered.
CREATE POLICY "Read department_request_needs" ON public.department_request_needs FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.department_requests r WHERE r.id = request_id));
CREATE POLICY "Department writes department_request_needs" ON public.department_request_needs FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.department_requests r WHERE r.id = request_id AND r.status <> 'ordered'
    AND (private.in_department(r.department_id) OR private.is_admin(r.organization_id))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.department_requests r WHERE r.id = request_id AND r.status <> 'ordered'
    AND (private.in_department(r.department_id) OR private.is_admin(r.organization_id))));

-- ── Which article a raw material means, set once by the buyer ──────────────────────────────────
-- `factor`: article units per one ingredient unit (e.g. ingredient in g, article in kg: 0.001).
CREATE TABLE public.ingredient_links (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ingredient_key text NOT NULL,
  unit text NOT NULL DEFAULT '',
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  factor numeric NOT NULL DEFAULT 1 CHECK (factor > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, ingredient_key, unit)
);
ALTER TABLE public.ingredient_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ingredient_links FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ingredient_links TO authenticated;
GRANT ALL ON public.ingredient_links TO service_role;
CREATE POLICY "Buyer manages ingredient_links" ON public.ingredient_links FOR ALL TO authenticated
  USING (private.can_do(organization_id, 'send') OR private.can_do(organization_id, 'edit'))
  WITH CHECK ((private.can_do(organization_id, 'send') OR private.can_do(organization_id, 'edit'))
    AND EXISTS (SELECT 1 FROM public.articles a WHERE a.id = article_id AND a.organization_id = ingredient_links.organization_id));

ALTER PUBLICATION supabase_realtime ADD TABLE public.recipes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.recipe_ingredients;
ALTER PUBLICATION supabase_realtime ADD TABLE public.department_request_needs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.ingredient_links;
