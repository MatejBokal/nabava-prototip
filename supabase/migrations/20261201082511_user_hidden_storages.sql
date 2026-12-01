-- Storages each user has chosen to hide from their own list (one row per hidden storage).
CREATE TABLE public.user_hidden_storages (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  storage_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, storage_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_hidden_storages TO authenticated;
GRANT ALL ON public.user_hidden_storages TO service_role;
ALTER TABLE public.user_hidden_storages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own user_hidden_storages" ON public.user_hidden_storages FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
