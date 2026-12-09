-- New member action "inventory": who may do inventories. Admins always may; an admin gives it to
-- other members in Settings → Members. No existing member gets it automatically.

-- Allow the new value in organization_members.actions (existing values and rows are unchanged).
DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT con.conname FROM pg_constraint con
    WHERE con.conrelid = 'public.organization_members'::regclass AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) LIKE '%actions%'
  LOOP
    EXECUTE format('ALTER TABLE public.organization_members DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE public.organization_members ADD CONSTRAINT organization_members_actions_check
  CHECK (actions <@ ARRAY['stock', 'send', 'edit', 'templates', 'new_order', 'inventory']::text[]);

-- The inventory tables (added in 20261209074303_inventory.sql) are only for those who do inventories.
DROP POLICY "Members all inventory_counts" ON public.inventory_counts;
CREATE POLICY "Inventory all inventory_counts" ON public.inventory_counts FOR ALL TO authenticated
  USING (private.can_do(organization_id, 'inventory')) WITH CHECK (private.can_do(organization_id, 'inventory'));

DROP POLICY "Members read inventories" ON public.inventories;
DROP POLICY "Members insert inventories" ON public.inventories;
CREATE POLICY "Inventory read inventories" ON public.inventories FOR SELECT TO authenticated
  USING (private.can_do(organization_id, 'inventory'));
CREATE POLICY "Inventory insert inventories" ON public.inventories FOR INSERT TO authenticated
  WITH CHECK (private.can_do(organization_id, 'inventory'));

-- Positions and packs: every member reads them; those who do inventories or edit articles set them.
DROP POLICY "Members all article_shelf" ON public.article_shelf;
CREATE POLICY "Members read article_shelf" ON public.article_shelf FOR SELECT TO authenticated
  USING (private.is_member(organization_id));
CREATE POLICY "Inventory insert article_shelf" ON public.article_shelf FOR INSERT TO authenticated
  WITH CHECK (private.can_do(organization_id, 'inventory') OR private.can_do(organization_id, 'edit'));
CREATE POLICY "Inventory update article_shelf" ON public.article_shelf FOR UPDATE TO authenticated
  USING (private.can_do(organization_id, 'inventory') OR private.can_do(organization_id, 'edit'))
  WITH CHECK (private.can_do(organization_id, 'inventory') OR private.can_do(organization_id, 'edit'));
CREATE POLICY "Inventory delete article_shelf" ON public.article_shelf FOR DELETE TO authenticated
  USING (private.can_do(organization_id, 'inventory') OR private.can_do(organization_id, 'edit'));
