-- Recipes for the weekly sales import, kept in the app instead of a Google Sheet.
-- Replaces the "Recepture" and "Pakiranja" tabs that the read-recipes function used to read.

-- One row per (sales name -> article) link: selling 1 x sales_name uses `factor` `unit` of the article.
CREATE TABLE public.sales_recipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sales_name text NOT NULL,
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  factor numeric NOT NULL DEFAULT 1,
  unit text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sales_recipes_sales_name_idx ON public.sales_recipes (sales_name);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales_recipes TO authenticated;
GRANT ALL ON public.sales_recipes TO service_role;
ALTER TABLE public.sales_recipes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth all sales_recipes" ON public.sales_recipes FOR ALL TO authenticated USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- How the article is ordered: consumption is rounded up to whole packages of package_size.
CREATE TABLE public.article_packagings (
  article_id uuid PRIMARY KEY REFERENCES public.articles(id) ON DELETE CASCADE,
  package_size numeric NOT NULL DEFAULT 1,
  unit text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.article_packagings TO authenticated;
GRANT ALL ON public.article_packagings TO service_role;
ALTER TABLE public.article_packagings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth all article_packagings" ON public.article_packagings FOR ALL TO authenticated USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

ALTER PUBLICATION supabase_realtime ADD TABLE public.sales_recipes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.article_packagings;
