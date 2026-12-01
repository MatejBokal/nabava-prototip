-- Organizations, step 1 (docs/plans/organizacija-in-pravice-2026-12-01.md): tables and columns only.
-- Policies on the existing tables are unchanged, so every account keeps seeing everything.
-- The new tables are read-only for the app for now; write policies come with the screens (step 2).

-- Both existing accounts (Matej and Jaka) become admins. If there are not exactly two accounts,
-- stop: the whole migration is rolled back and nobody gets admin rights by mistake.
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM auth.users WHERE deleted_at IS NULL;
  IF n <> 2 THEN
    RAISE EXCEPTION 'Expected exactly 2 accounts, found %. Nothing was changed.', n;
  END IF;
END $$;

-- ── New tables ────────────────────────────────────────────────────────────────────────────────
CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id)
);

-- `actions`: stock = enter stock and quantities, send = send orders, edit = edit articles and
-- suppliers, templates = message templates, new_order = "Nova nabava". Admins may do everything.
CREATE TABLE public.organization_members (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  department_id uuid,
  actions text[] NOT NULL DEFAULT '{}'
    CHECK (actions <@ ARRAY['stock', 'send', 'edit', 'templates', 'new_order']::text[]),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id),
  FOREIGN KEY (department_id, organization_id) REFERENCES public.departments(id, organization_id)
    ON DELETE SET NULL (department_id)
);
CREATE INDEX organization_members_user_idx ON public.organization_members (user_id);

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  value text NOT NULL,
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, value)
);

CREATE TABLE public.member_categories (
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  PRIMARY KEY (organization_id, user_id, category_id),
  FOREIGN KEY (organization_id, user_id) REFERENCES public.organization_members ON DELETE CASCADE
);

CREATE TABLE public.member_storages (
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL,
  storage_id uuid NOT NULL REFERENCES public.storage_types(id) ON DELETE CASCADE,
  PRIMARY KEY (organization_id, user_id, storage_id),
  FOREIGN KEY (organization_id, user_id) REFERENCES public.organization_members ON DELETE CASCADE
);

-- What a department needs. The buyer gets it once it is submitted ("Oddaj"); the department may
-- change it until it is ordered; "Nova nabava" clears only ordered rows.
CREATE TABLE public.department_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  department_id uuid NOT NULL,
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  quantity numeric NOT NULL CHECK (quantity >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'ordered')),
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  submitted_at timestamptz,
  ordered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (department_id, organization_id) REFERENCES public.departments(id, organization_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX department_requests_open_idx ON public.department_requests (department_id, article_id)
  WHERE status <> 'ordered';
CREATE INDEX department_requests_article_idx ON public.department_requests (article_id);

-- ── Who is who. SECURITY DEFINER, so policies can read the member list without recursion; kept
-- out of the public schema, so it is not callable through the API. ──────────────────────────────
CREATE SCHEMA private;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE FUNCTION private.is_member(org uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = org AND m.user_id = auth.uid());
$$;
CREATE FUNCTION private.is_admin(org uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = org AND m.user_id = auth.uid() AND m.role = 'admin');
$$;
CREATE FUNCTION private.can_do(org uuid, action text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = org AND m.user_id = auth.uid() AND (m.role = 'admin' OR action = ANY (m.actions)));
$$;
CREATE FUNCTION private.in_department(dep uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members m
    WHERE m.department_id = dep AND m.user_id = auth.uid());
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO authenticated;

-- ── Access to the new tables: logged-in members, read only ────────────────────────────────────
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_storages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.organizations, public.departments, public.organization_members, public.categories,
  public.member_categories, public.member_storages, public.department_requests FROM anon, authenticated;
GRANT SELECT ON public.organizations, public.departments, public.organization_members, public.categories,
  public.member_categories, public.member_storages, public.department_requests TO authenticated;
GRANT ALL ON public.organizations, public.departments, public.organization_members, public.categories,
  public.member_categories, public.member_storages, public.department_requests TO service_role;

CREATE POLICY "Members read organizations" ON public.organizations FOR SELECT TO authenticated
  USING (private.is_member(id));
CREATE POLICY "Members read departments" ON public.departments FOR SELECT TO authenticated
  USING (private.is_member(organization_id));
CREATE POLICY "Members read categories" ON public.categories FOR SELECT TO authenticated
  USING (private.is_member(organization_id));
CREATE POLICY "Own or admin read organization_members" ON public.organization_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.is_admin(organization_id));
CREATE POLICY "Own or admin read member_categories" ON public.member_categories FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.is_admin(organization_id));
CREATE POLICY "Own or admin read member_storages" ON public.member_storages FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.is_admin(organization_id));
-- The department sees its own requests; whoever sends orders sees them once submitted.
CREATE POLICY "Read department_requests" ON public.department_requests FOR SELECT TO authenticated
  USING (private.in_department(department_id)
    OR (status <> 'draft' AND private.can_do(organization_id, 'send')));

-- ── First organization and its admins ─────────────────────────────────────────────────────────
INSERT INTO public.organizations (id, name) VALUES ('00000000-0000-4000-8000-000000000001', 'Taprav');
INSERT INTO public.organization_members (organization_id, user_id, role)
  SELECT '00000000-0000-4000-8000-000000000001', u.id, 'admin' FROM auth.users u WHERE u.deleted_at IS NULL;

-- ── Existing rows belong to the first organization. The default keeps the current app (which does
-- not send organization_id) working; it goes away once the app sends it. ────────────────────────
ALTER TABLE public.articles ADD COLUMN organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id);
ALTER TABLE public.suppliers ADD COLUMN organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id);
ALTER TABLE public.orders ADD COLUMN organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id);
ALTER TABLE public.storage_types ADD COLUMN organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id);
ALTER TABLE public.email_templates ADD COLUMN organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id);
ALTER TABLE public.article_recipes ADD COLUMN organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id);
ALTER TABLE public.recipe_exclusions ADD COLUMN organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id);
ALTER TABLE public.sales_recipes ADD COLUMN organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id);
ALTER TABLE public.article_packagings ADD COLUMN organization_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES public.organizations(id);

-- ── Categories: the app's three, plus any other already used by the data ──────────────────────
INSERT INTO public.categories (organization_id, value, label, sort_order) VALUES
  ('00000000-0000-4000-8000-000000000001', 'hrana', 'Hrana', 0),
  ('00000000-0000-4000-8000-000000000001', 'pijaca', 'Pijača', 1),
  ('00000000-0000-4000-8000-000000000001', 'embalaza', 'Embalaža', 2);
INSERT INTO public.categories (organization_id, value, label, sort_order)
  SELECT '00000000-0000-4000-8000-000000000001', c.value, initcap(replace(c.value, '-', ' ')),
         2 + row_number() OVER (ORDER BY c.value)
  FROM (SELECT category AS value FROM public.articles
        UNION SELECT category FROM public.suppliers
        UNION SELECT category FROM public.storage_types) c
  WHERE c.value <> ''
  ON CONFLICT (organization_id, value) DO NOTHING;

-- ── articles.storage_id: the storage an article's storage_type name means (as the app matches it) ──
ALTER TABLE public.articles ADD COLUMN storage_id uuid REFERENCES public.storage_types(id) ON DELETE SET NULL;
CREATE INDEX articles_storage_idx ON public.articles (storage_id);

CREATE FUNCTION private.find_storage(org uuid, cat text, storage_name text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT s.id FROM public.storage_types s
  WHERE s.organization_id = org AND s.category = cat AND lower(s.name) = lower(storage_name)
  ORDER BY s.sort_order, s.created_at LIMIT 1;
$$;

UPDATE public.articles a SET storage_id = private.find_storage(a.organization_id, a.category, a.storage_type);

-- Kept up to date by the database, so the current app does not need to know about it. Saving an
-- article without changing its storage keeps the link, also when the storage was renamed meanwhile.
CREATE FUNCTION private.set_article_storage() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT'
     OR NEW.storage_type IS DISTINCT FROM OLD.storage_type
     OR NEW.category IS DISTINCT FROM OLD.category
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    NEW.storage_id := private.find_storage(NEW.organization_id, NEW.category, NEW.storage_type);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER articles_set_storage BEFORE INSERT OR UPDATE ON public.articles
  FOR EACH ROW EXECUTE FUNCTION private.set_article_storage();

-- A storage added (or renamed) later picks up the articles that already carry its name.
CREATE FUNCTION private.adopt_articles() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.articles a SET storage_id = NEW.id
  WHERE a.storage_id IS NULL AND a.organization_id = NEW.organization_id
    AND a.category = NEW.category AND lower(a.storage_type) = lower(NEW.name);
  RETURN NULL;
END $$;
CREATE TRIGGER storage_types_adopt_articles AFTER INSERT OR UPDATE OF name ON public.storage_types
  FOR EACH ROW EXECUTE FUNCTION private.adopt_articles();
REVOKE ALL ON FUNCTION private.find_storage(uuid, text, text), private.set_article_storage(), private.adopt_articles() FROM PUBLIC;
