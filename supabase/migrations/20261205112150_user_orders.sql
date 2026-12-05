-- Each user has their own stock entries and order quantities: they see, send and clear only theirs.
-- `orders` keeps one shared row per article, so this is a new table with one row per user and article.
-- `orders` and its rows stay untouched (the version live before this change still uses them);
-- it can be dropped once nobody runs that version any more.
CREATE TABLE public.user_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  current_stock numeric NOT NULL DEFAULT 0,
  manual_order_qty numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, article_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_orders TO authenticated;
GRANT ALL ON public.user_orders TO service_role;
ALTER TABLE public.user_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own user_orders" ON public.user_orders FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

ALTER PUBLICATION supabase_realtime ADD TABLE public.user_orders;
