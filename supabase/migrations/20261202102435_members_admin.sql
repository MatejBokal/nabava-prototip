-- Organizations step 2b: admins manage members, what they see and do, and the shared areas.
-- Touches only tables added since 20261201111231_organizations.sql. Existing data and the policies
-- on it are unchanged (replacing those is step 4).

-- ── Areas are shared by the organization; admins edit them ───────────────────────────────────
ALTER TABLE public.categories ADD COLUMN archived boolean NOT NULL DEFAULT false;
GRANT INSERT, UPDATE, DELETE ON public.categories TO authenticated;
CREATE POLICY "Admins insert categories" ON public.categories FOR INSERT TO authenticated
  WITH CHECK (private.is_admin(organization_id));
CREATE POLICY "Admins update categories" ON public.categories FOR UPDATE TO authenticated
  USING (private.is_admin(organization_id)) WITH CHECK (private.is_admin(organization_id));
CREATE POLICY "Admins delete categories" ON public.categories FOR DELETE TO authenticated
  USING (private.is_admin(organization_id));

-- ── Members: admins change role, department and allowed actions, and remove members ──────────
GRANT UPDATE, DELETE ON public.organization_members TO authenticated;
GRANT INSERT, DELETE ON public.member_categories, public.member_storages TO authenticated;
CREATE POLICY "Admins update organization_members" ON public.organization_members FOR UPDATE TO authenticated
  USING (private.is_admin(organization_id)) WITH CHECK (private.is_admin(organization_id));
CREATE POLICY "Admins delete organization_members" ON public.organization_members FOR DELETE TO authenticated
  USING (private.is_admin(organization_id));
CREATE POLICY "Admins insert member_categories" ON public.member_categories FOR INSERT TO authenticated
  WITH CHECK (private.is_admin(organization_id) AND EXISTS (SELECT 1 FROM public.categories c
    WHERE c.id = category_id AND c.organization_id = member_categories.organization_id));
CREATE POLICY "Admins delete member_categories" ON public.member_categories FOR DELETE TO authenticated
  USING (private.is_admin(organization_id));
CREATE POLICY "Admins insert member_storages" ON public.member_storages FOR INSERT TO authenticated
  WITH CHECK (private.is_admin(organization_id) AND EXISTS (SELECT 1 FROM public.storage_types s
    WHERE s.id = storage_id AND s.organization_id = member_storages.organization_id));
CREATE POLICY "Admins delete member_storages" ON public.member_storages FOR DELETE TO authenticated
  USING (private.is_admin(organization_id));

-- A member's department must be of the same organization (the foreign key covers it), and an
-- organization always keeps at least one admin when changed through the app. Removals done by
-- the database itself (an account or organization deleted in the dashboard) are not blocked.
CREATE FUNCTION private.keep_an_admin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR OLD.role <> 'admin' OR (TG_OP = 'UPDATE' AND NEW.role = 'admin') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = OLD.organization_id AND m.role = 'admin' AND m.user_id <> OLD.user_id) THEN
    RAISE EXCEPTION 'Podjetje mora imeti vsaj enega admina.' USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER organization_members_keep_admin BEFORE UPDATE OR DELETE ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION private.keep_an_admin();
REVOKE ALL ON FUNCTION private.keep_an_admin() FROM PUBLIC;

-- ── Admins see members' e-mail addresses and add an existing account by e-mail ────────────────
-- (accounts are still created in the Supabase dashboard until invitations exist)
CREATE FUNCTION public.member_directory(org uuid)
RETURNS TABLE (user_id uuid, email text, last_sign_in_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.user_id, u.email::text, u.last_sign_in_at
  FROM public.organization_members m JOIN auth.users u ON u.id = m.user_id
  WHERE m.organization_id = org AND private.is_admin(org);
$$;

CREATE FUNCTION public.add_member_by_email(org uuid, member_email text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid;
BEGIN
  IF NOT private.is_admin(org) THEN
    RAISE EXCEPTION 'Samo admin lahko dodaja člane.' USING ERRCODE = '42501';
  END IF;
  SELECT u.id INTO uid FROM auth.users u
    WHERE lower(u.email) = lower(trim(member_email)) AND u.deleted_at IS NULL;
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Račun s tem e-naslovom ne obstaja.' USING ERRCODE = 'P0002';
  END IF;
  -- A new member sees nothing until an admin gives them areas or a department.
  INSERT INTO public.organization_members (organization_id, user_id, role) VALUES (org, uid, 'member')
    ON CONFLICT (organization_id, user_id) DO NOTHING;
  RETURN uid;
END $$;

REVOKE ALL ON FUNCTION public.member_directory(uuid), public.add_member_by_email(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_directory(uuid), public.add_member_by_email(uuid, text) TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.categories;
ALTER PUBLICATION supabase_realtime ADD TABLE public.organization_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.member_categories;
ALTER PUBLICATION supabase_realtime ADD TABLE public.member_storages;
