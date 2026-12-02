-- A department's list shows the articles of the storages an admin picks for it (e.g. "Pripravljalnica").
-- New table only; existing tables and their policies stay as they are.
CREATE TABLE public.department_storages (
  organization_id uuid NOT NULL,
  department_id uuid NOT NULL,
  storage_id uuid NOT NULL REFERENCES public.storage_types(id) ON DELETE CASCADE,
  PRIMARY KEY (department_id, storage_id),
  FOREIGN KEY (department_id, organization_id) REFERENCES public.departments(id, organization_id) ON DELETE CASCADE
);
ALTER TABLE public.department_storages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.department_storages FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.department_storages TO authenticated;
GRANT ALL ON public.department_storages TO service_role;
CREATE POLICY "Members read department_storages" ON public.department_storages FOR SELECT TO authenticated
  USING (private.is_member(organization_id));
CREATE POLICY "Admins insert department_storages" ON public.department_storages FOR INSERT TO authenticated
  WITH CHECK (private.is_admin(organization_id) AND EXISTS (SELECT 1 FROM public.storage_types s
    WHERE s.id = storage_id AND s.organization_id = department_storages.organization_id));
CREATE POLICY "Admins delete department_storages" ON public.department_storages FOR DELETE TO authenticated
  USING (private.is_admin(organization_id));
ALTER PUBLICATION supabase_realtime ADD TABLE public.department_storages;

-- The stock the department counted, so its list shows it again (like the buyer's list).
ALTER TABLE public.department_requests ADD COLUMN current_stock numeric CHECK (current_stock >= 0);
