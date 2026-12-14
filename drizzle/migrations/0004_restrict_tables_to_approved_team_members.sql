-- Every existing account keeps its access: give each one a membership row.
INSERT INTO public.user_permissions (user_id, can_view_financials)
SELECT u.id, false FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.user_permissions p WHERE p.user_id = u.id);

-- A team member is an account an administrator has registered in user_permissions.
CREATE OR REPLACE FUNCTION public.is_team_member()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_permissions WHERE user_id = auth.uid())
$$;

REVOKE EXECUTE ON FUNCTION public.is_team_member() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_team_member() TO authenticated, service_role;

-- Replace every "let everyone through" rule on the shared tables with the membership check,
-- and require membership on inserts as well.
DO $$
DECLARE
  p record;
  member constant text := '(select public.is_team_member())';
  stmt text;
BEGIN
  FOR p IN
    SELECT tablename, policyname, cmd, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'agenda_items','centros_custo','centros_receita','clientes','contas_pagar','contas_receber',
        'contratos','cotacao_items','cotacoes','editing_locks','fatura_vendas','faturas',
        'fechamento_items','fechamento_notificacoes_dispensadas','fechamentos','fornecedores',
        'motoristas','subgrupos_custo','subgrupos_receita','tipos_fornecedor','tipos_servico',
        'veiculos','venda_extras','venda_items','vendas')
      AND (qual = 'true' OR with_check IS NOT NULL)
  LOOP
    stmt := format('ALTER POLICY %I ON public.%I TO authenticated', p.policyname, p.tablename);
    IF p.qual = 'true' THEN
      stmt := stmt || ' USING (' || member || ')';
    END IF;
    IF p.with_check = 'true' THEN
      stmt := stmt || ' WITH CHECK (' || member || ')';
    ELSIF p.with_check IS NOT NULL THEN
      stmt := stmt || ' WITH CHECK ((' || p.with_check || ') AND ' || member || ')';
    END IF;
    EXECUTE stmt;
  END LOOP;
END $$;