import { supabase } from "@/integrations/supabase/client";

export const tiposContratacaoQueryKey = (userId: string | null) => ["tipos-contratacao", userId];

export function validarNomeContratacao(value: string): string {
  const nome = value.trim();
  if (!nome) throw new Error("Informe o nome do tipo de contratação.");
  if (nome.length > 120) throw new Error("Use até 120 caracteres no nome do tipo.");
  if (["transfer", "diária", "diaria"].includes(nome.toLocaleLowerCase("pt-BR"))) {
    throw new Error("Esse tipo já está disponível na lista.");
  }
  return nome;
}

export async function listarTiposContratacao(): Promise<string[]> {
  const nomes: string[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await supabase.from("tipos_contratacao")
      .select("nome,id").order("nome").order("id").range(offset, offset + 999);
    if (error) throw error;
    if (!data?.length) return nomes;
    nomes.push(...data.map((row) => row.nome));
    offset += data.length;
  }
}

export async function cadastrarTipoContratacao(value: string): Promise<string> {
  const nome = validarNomeContratacao(value);
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("Entre novamente para cadastrar o tipo.");
  const { error } = await supabase.from("tipos_contratacao").insert({ nome, user_id: user.id });
  if (error?.code === "23505") throw new Error("Esse tipo já está cadastrado. Selecione-o na lista.");
  if (error) throw new Error("Não foi possível cadastrar o tipo. Tente novamente.");
  return nome;
}