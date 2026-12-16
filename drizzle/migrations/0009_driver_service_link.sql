ALTER TABLE public.agenda_items
  ADD COLUMN link_motorista_token uuid NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX agenda_items_link_motorista_token_key
  ON public.agenda_items (link_motorista_token);

CREATE TABLE public.agenda_motorista_avisos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  agenda_item_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agenda_motorista_avisos_created_at_idx ON public.agenda_motorista_avisos (created_at);

REVOKE ALL ON public.agenda_motorista_avisos FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.agenda_motorista_avisos TO authenticated;
GRANT ALL ON public.agenda_motorista_avisos TO service_role;
ALTER TABLE public.agenda_motorista_avisos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Equipe pode ver avisos de motoristas"
  ON public.agenda_motorista_avisos
  FOR SELECT
  TO authenticated
  USING ((select public.is_team_member()));

ALTER PUBLICATION supabase_realtime ADD TABLE public.agenda_motorista_avisos;

CREATE FUNCTION public.registrar_dados_motorista(
  p_token uuid,
  p_hora_in time,
  p_hora_fim time,
  p_km_in numeric,
  p_km_fim numeric
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
  v_status text;
  v_deleted timestamptz;
BEGIN
  SELECT id, coalesce(status_faturamento, ''), deleted_at
    INTO v_id, v_status, v_deleted
    FROM public.agenda_items
   WHERE link_motorista_token = p_token
   FOR UPDATE;

  IF v_id IS NULL OR v_deleted IS NOT NULL THEN
    RETURN 'not_found';
  END IF;
  IF v_status <> '' THEN
    RETURN 'closed';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.editing_locks
     WHERE item_id = v_id AND locked_at > now() - interval '5 minutes'
  ) THEN
    RETURN 'locked';
  END IF;

  UPDATE public.agenda_items
     SET hora_in = p_hora_in,
         hora_fim = p_hora_fim,
         km_in = coalesce(p_km_in, 0),
         km_fim = coalesce(p_km_fim, 0)
   WHERE id = v_id;

  DELETE FROM public.agenda_motorista_avisos WHERE created_at < now() - interval '1 day';
  INSERT INTO public.agenda_motorista_avisos (agenda_item_id) VALUES (v_id);
  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_dados_motorista(uuid, time, time, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_dados_motorista(uuid, time, time, numeric, numeric) TO service_role;