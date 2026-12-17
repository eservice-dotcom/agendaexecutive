CREATE TABLE public.extrato_lancamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  conta text NOT NULL CHECK (char_length(conta) BETWEEN 1 AND 80),
  origem text NOT NULL CHECK (origem IN ('conta','cartao')),
  chave text NOT NULL CHECK (char_length(chave) BETWEEN 1 AND 400),
  data date NOT NULL,
  valor numeric NOT NULL,
  descricao text NOT NULL DEFAULT '',
  status text NOT NULL CHECK (status IN ('conciliado','ignorado')),
  conta_pagar_id uuid REFERENCES public.contas_pagar(id) ON DELETE SET NULL,
  conta_receber_id uuid REFERENCES public.contas_receber(id) ON DELETE SET NULL,
  contraparte text,
  centro text,
  subgrupo text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conta, origem, chave)
);
CREATE INDEX extrato_lancamentos_conta_pagar_id_idx ON public.extrato_lancamentos (conta_pagar_id);
CREATE INDEX extrato_lancamentos_conta_receber_id_idx ON public.extrato_lancamentos (conta_receber_id);

REVOKE ALL ON public.extrato_lancamentos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.extrato_lancamentos TO authenticated;
GRANT ALL ON public.extrato_lancamentos TO service_role;

ALTER TABLE public.extrato_lancamentos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Equipe pode consultar extrato" ON public.extrato_lancamentos
  FOR SELECT TO authenticated USING ((SELECT public.is_team_member()));
CREATE POLICY "Equipe pode registrar extrato" ON public.extrato_lancamentos
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.is_team_member()));
CREATE POLICY "Equipe pode alterar extrato" ON public.extrato_lancamentos
  FOR UPDATE TO authenticated USING ((SELECT public.is_team_member())) WITH CHECK ((SELECT public.is_team_member()));
CREATE POLICY "Equipe pode excluir extrato" ON public.extrato_lancamentos
  FOR DELETE TO authenticated USING ((SELECT public.is_team_member()));