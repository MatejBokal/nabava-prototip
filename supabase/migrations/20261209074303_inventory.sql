-- Inventory (stocktaking) per storage. Only new tables; existing data is unchanged.
--
-- article_shelf:     where an article stands (position, e.g. "A3") and how it sits on the shelf
--                    (pack, e.g. "karton" of 6 kg). Counting is done in packs.
-- inventory_counts:  the inventory being counted now, one shared list per storage: everyone who
--                    sees the storage counts into it. "Nova inventura" saves it and clears it.
-- inventories:       saved inventories (history). Each keeps its lines as they were counted, so
--                    renamed or deleted articles do not change past inventories.

CREATE TABLE public.article_shelf (
  article_id uuid PRIMARY KEY REFERENCES public.articles(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id) ON DELETE CASCADE,
  position text NOT NULL DEFAULT '',
  pack_name text NOT NULL DEFAULT '',
  pack_size numeric,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.inventory_counts (
  organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id) ON DELETE CASCADE,
  storage_id uuid NOT NULL REFERENCES public.storage_types(id) ON DELETE CASCADE,
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  quantity numeric NOT NULL,
  updated_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (storage_id, article_id)
);

CREATE TABLE public.inventories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id) ON DELETE CASCADE,
  storage_id uuid REFERENCES public.storage_types(id) ON DELETE SET NULL,
  storage_name text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_email text NOT NULL DEFAULT '',
  -- [{ articleId, article, position, pack, packSize, quantity, unit, baseQuantity }]
  lines jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX inventories_storage_idx ON public.inventories (storage_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.article_shelf, public.inventory_counts, public.inventories TO authenticated;
GRANT ALL ON public.article_shelf, public.inventory_counts, public.inventories TO service_role;
ALTER TABLE public.article_shelf ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_counts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members all article_shelf" ON public.article_shelf FOR ALL TO authenticated
  USING (private.is_member(organization_id)) WITH CHECK (private.is_member(organization_id));
CREATE POLICY "Members all inventory_counts" ON public.inventory_counts FOR ALL TO authenticated
  USING (private.is_member(organization_id)) WITH CHECK (private.is_member(organization_id));
-- Saved inventories are history: members read and add them; only admins delete them.
CREATE POLICY "Members read inventories" ON public.inventories FOR SELECT TO authenticated
  USING (private.is_member(organization_id));
CREATE POLICY "Members insert inventories" ON public.inventories FOR INSERT TO authenticated
  WITH CHECK (private.is_member(organization_id));
CREATE POLICY "Admins delete inventories" ON public.inventories FOR DELETE TO authenticated
  USING (private.is_admin(organization_id));

ALTER PUBLICATION supabase_realtime ADD TABLE public.article_shelf;
ALTER PUBLICATION supabase_realtime ADD TABLE public.inventory_counts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.inventories;
