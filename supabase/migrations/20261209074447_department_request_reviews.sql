-- The buyer reviews what departments submitted, per article: how much of it to order. Zero means
-- "we have it in stock". Only approved quantities reach the buyer's order. New table only;
-- existing data and policies stay as they are.

CREATE TABLE public.department_request_reviews (
  request_id uuid NOT NULL REFERENCES public.department_requests(id) ON DELETE CASCADE,
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  -- What the department asked for when the buyer decided. If it asks for something else later,
  -- the item is waiting for review again.
  need_quantity numeric NOT NULL CHECK (need_quantity >= 0),
  approved_quantity numeric NOT NULL CHECK (approved_quantity >= 0),
  reviewed_by uuid DEFAULT auth.uid(),
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (request_id, article_id)
);
ALTER TABLE public.department_request_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.department_request_reviews FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.department_request_reviews TO authenticated;
GRANT ALL ON public.department_request_reviews TO service_role;

-- Visible to whoever sees the request (the department and the buyer).
CREATE POLICY "Read department_request_reviews" ON public.department_request_reviews FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.department_requests r WHERE r.id = request_id));
-- Written by whoever sends orders, for submitted requests.
CREATE POLICY "Buyer inserts department_request_reviews" ON public.department_request_reviews FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.department_requests r
    WHERE r.id = request_id AND r.status <> 'draft' AND private.can_do(r.organization_id, 'send')));
CREATE POLICY "Buyer updates department_request_reviews" ON public.department_request_reviews FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.department_requests r
    WHERE r.id = request_id AND r.status <> 'draft' AND private.can_do(r.organization_id, 'send')))
  WITH CHECK (EXISTS (SELECT 1 FROM public.department_requests r
    WHERE r.id = request_id AND r.status <> 'draft' AND private.can_do(r.organization_id, 'send')));
CREATE POLICY "Buyer deletes department_request_reviews" ON public.department_request_reviews FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.department_requests r
    WHERE r.id = request_id AND r.status <> 'draft' AND private.can_do(r.organization_id, 'send')));

-- When the department submits another quantity, the earlier decision no longer applies.
CREATE FUNCTION private.reset_department_request_reviews() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.department_request_reviews WHERE request_id = NEW.id;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.reset_department_request_reviews() FROM PUBLIC;
CREATE TRIGGER department_requests_reset_reviews AFTER UPDATE OF submitted_quantity ON public.department_requests
  FOR EACH ROW WHEN (NEW.submitted_quantity IS DISTINCT FROM OLD.submitted_quantity)
  EXECUTE FUNCTION private.reset_department_request_reviews();

ALTER PUBLICATION supabase_realtime ADD TABLE public.department_request_reviews;
