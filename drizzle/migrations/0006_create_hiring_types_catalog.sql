CREATE TABLE public.tipos_contratacao (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL DEFAULT auth.uid(),
 nome text NOT NULL CHECK (nome = btrim(nome) AND char_length(nome) BETWEEN 1 AND 120),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX tipos_contratacao_nome_unique ON public.tipos_contratacao (lower(nome));
CREATE INDEX tipos_contratacao_user_id_idx ON public.tipos_contratacao(user_id);
CREATE INDEX tipos_contratacao_nome_id_idx ON public.tipos_contratacao(nome,id);
GRANT SELECT, INSERT ON public.tipos_contratacao TO authenticated;
GRANT ALL ON public.tipos_contratacao TO service_role;
ALTER TABLE public.tipos_contratacao ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Equipe pode consultar tipos de contratação" ON public.tipos_contratacao FOR SELECT TO authenticated USING ((select public.is_team_member()));
CREATE POLICY "Equipe pode cadastrar tipos de contratação" ON public.tipos_contratacao FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND (select public.is_team_member()));