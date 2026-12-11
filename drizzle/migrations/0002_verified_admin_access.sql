CREATE TABLE public.authorized_admins(email text PRIMARY KEY);
GRANT ALL ON public.authorized_admins TO service_role;
ALTER TABLE public.authorized_admins ENABLE ROW LEVEL SECURITY;
INSERT INTO public.authorized_admins(email) VALUES ('khaled0552654555@gmail.com');
CREATE FUNCTION public.assign_verified_admin() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NEW.email_confirmed_at IS NOT NULL AND EXISTS(SELECT 1 FROM public.authorized_admins WHERE email=lower(NEW.email)) THEN INSERT INTO public.user_roles(user_id,role) VALUES(NEW.id,'admin') ON CONFLICT(user_id,role) DO NOTHING; END IF; RETURN NEW; END $$;
REVOKE EXECUTE ON FUNCTION public.assign_verified_admin() FROM public,anon,authenticated;
CREATE TRIGGER verified_admin_signup AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW EXECUTE FUNCTION public.assign_verified_admin();
INSERT INTO public.user_roles(user_id,role) SELECT id,'admin'::public.app_role FROM auth.users WHERE email_confirmed_at IS NOT NULL AND lower(email) IN (SELECT email FROM public.authorized_admins) ON CONFLICT(user_id,role) DO NOTHING;