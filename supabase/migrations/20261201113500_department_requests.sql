-- Departments and their requests, step 2a. Touches only tables added by 20261201111231_organizations.sql
-- (empty so far); existing data and its policies stay as they are.

-- What the buyer sees is the quantity as of the last "Oddaj"; `quantity` is what the department is typing.
ALTER TABLE public.department_requests ADD COLUMN submitted_quantity numeric CHECK (submitted_quantity >= 0);

-- How much of a request's raw materials was already ordered. `cleared_quantity` is the part that
-- belongs to an earlier order round ("Nova nabava") and is no longer asked for.
CREATE TABLE public.department_request_lines (
  request_id uuid NOT NULL REFERENCES public.department_requests(id) ON DELETE CASCADE,
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  quantity numeric NOT NULL CHECK (quantity >= 0),
  cleared_quantity numeric NOT NULL DEFAULT 0 CHECK (cleared_quantity >= 0),
  PRIMARY KEY (request_id, article_id)
);
ALTER TABLE public.department_request_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.department_request_lines FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.department_request_lines TO authenticated;
GRANT ALL ON public.department_request_lines TO service_role;

GRANT INSERT, UPDATE, DELETE ON public.departments, public.department_requests TO authenticated;

-- Departments: admins manage them.
CREATE POLICY "Admins insert departments" ON public.departments FOR INSERT TO authenticated
  WITH CHECK (private.is_admin(organization_id));
CREATE POLICY "Admins update departments" ON public.departments FOR UPDATE TO authenticated
  USING (private.is_admin(organization_id)) WITH CHECK (private.is_admin(organization_id));
CREATE POLICY "Admins delete departments" ON public.departments FOR DELETE TO authenticated
  USING (private.is_admin(organization_id));

-- Requests: the department (or an admin) writes them until they are ordered.
CREATE POLICY "Admins read department_requests" ON public.department_requests FOR SELECT TO authenticated
  USING (private.is_admin(organization_id));
CREATE POLICY "Department inserts department_requests" ON public.department_requests FOR INSERT TO authenticated
  WITH CHECK (status <> 'ordered'
    AND (private.in_department(department_id) OR private.is_admin(organization_id))
    AND EXISTS (SELECT 1 FROM public.articles a
      WHERE a.id = article_id AND a.organization_id = department_requests.organization_id));
CREATE POLICY "Department updates department_requests" ON public.department_requests FOR UPDATE TO authenticated
  USING (status <> 'ordered' AND (private.in_department(department_id) OR private.is_admin(organization_id)))
  WITH CHECK (status <> 'ordered' AND (private.in_department(department_id) OR private.is_admin(organization_id)));
CREATE POLICY "Department deletes department_requests" ON public.department_requests FOR DELETE TO authenticated
  USING (status <> 'ordered' AND (private.in_department(department_id) OR private.is_admin(organization_id)));

-- The buyer marks submitted requests as ordered, and "Nova nabava" removes ordered ones.
CREATE POLICY "Buyer orders department_requests" ON public.department_requests FOR UPDATE TO authenticated
  USING (status <> 'draft' AND private.can_do(organization_id, 'send'))
  WITH CHECK (status = 'ordered' AND private.can_do(organization_id, 'send'));
CREATE POLICY "Nova nabava deletes ordered department_requests" ON public.department_requests FOR DELETE TO authenticated
  USING (status = 'ordered' AND private.can_do(organization_id, 'new_order'));

-- Policies cannot compare old and new values: a request never moves to another department or
-- article, and marking it as ordered cannot change how much the department asked for.
CREATE FUNCTION private.guard_department_request() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.department_id IS DISTINCT FROM OLD.department_id OR NEW.article_id IS DISTINCT FROM OLD.article_id THEN
    RAISE EXCEPTION 'A request cannot be moved' USING ERRCODE = '42501';
  END IF;
  IF (NEW.status = 'ordered' OR OLD.status = 'ordered')
     AND (NEW.quantity IS DISTINCT FROM OLD.quantity
       OR NEW.submitted_quantity IS DISTINCT FROM OLD.submitted_quantity) THEN
    RAISE EXCEPTION 'An ordered request cannot be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_department_request() FROM PUBLIC;
CREATE TRIGGER department_requests_guard BEFORE UPDATE ON public.department_requests
  FOR EACH ROW EXECUTE FUNCTION private.guard_department_request();

-- Lines follow their request: visible to whoever sees it (its policies apply inside the subquery).
CREATE POLICY "Read department_request_lines" ON public.department_request_lines FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.department_requests r WHERE r.id = request_id));
CREATE POLICY "Buyer inserts department_request_lines" ON public.department_request_lines FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.department_requests r
    WHERE r.id = request_id AND r.status <> 'draft' AND private.can_do(r.organization_id, 'send')));
CREATE POLICY "Buyer updates department_request_lines" ON public.department_request_lines FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.department_requests r
    WHERE r.id = request_id AND r.status <> 'draft'
      AND (private.can_do(r.organization_id, 'send') OR private.can_do(r.organization_id, 'new_order'))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.department_requests r
    WHERE r.id = request_id AND r.status <> 'draft'
      AND (private.can_do(r.organization_id, 'send') OR private.can_do(r.organization_id, 'new_order'))));

ALTER PUBLICATION supabase_realtime ADD TABLE public.departments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.department_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.department_request_lines;
