ALTER TABLE public.faturas
  ADD COLUMN desconto numeric NOT NULL DEFAULT 0,
  ADD COLUMN descritivo_desconto text NOT NULL DEFAULT '';

ALTER TABLE public.faturas
  ADD CONSTRAINT faturas_desconto_nao_negativo CHECK (desconto >= 0);