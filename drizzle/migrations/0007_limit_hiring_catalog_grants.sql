REVOKE ALL ON public.tipos_contratacao FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.tipos_contratacao TO authenticated;
GRANT ALL ON public.tipos_contratacao TO service_role;