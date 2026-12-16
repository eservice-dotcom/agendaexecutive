// Página pública do motorista: consulta um serviço pelo código secreto do link
// e registra hora/km inicial e final. O código do link é a única credencial.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const hora = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .nullable();
const km = z.number().finite().min(0).max(9_999_999).nullable();

// As regras entre campos ficam no superRefine: discriminatedUnion só aceita objetos simples.
const bodySchema = z
  .discriminatedUnion("action", [
    z.object({ action: z.literal("consultar"), token: z.string().uuid() }),
    z.object({
      action: z.literal("salvar"),
      token: z.string().uuid(),
      hora_in: hora,
      hora_fim: hora,
      km_in: km,
      km_fim: km,
    }),
  ])
  .superRefine((v, ctx) => {
    if (v.action !== "salvar") return;
    if (v.km_in !== null && v.km_fim !== null && v.km_fim < v.km_in) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "O km final não pode ser menor que o km inicial.",
        path: ["km_fim"],
      });
    }
    if ([v.hora_in, v.hora_fim, v.km_in, v.km_fim].every((x) => x === null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Preencha pelo menos um dos campos.",
        path: ["hora_in"],
      });
    }
  });

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const CAMPOS =
  "data, hora, cliente, pax, passageiros, cot, sht, origem, destino, placa, veiculo, motorista, observacoes, hora_in, hora_fim, km_in, km_fim, status_faturamento, deleted_at";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Método não permitido" });

  try {
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return json(400, {
        code: "invalid",
        error: first?.message && first.code === "custom" ? first.message : "Dados inválidos.",
        fields: parsed.error.flatten().fieldErrors,
      });
    }
    const input = parsed.data;

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    if (input.action === "salvar") {
      const { data: result, error } = await admin.rpc("registrar_dados_motorista", {
        p_token: input.token,
        p_hora_in: input.hora_in,
        p_hora_fim: input.hora_fim,
        p_km_in: input.km_in,
        p_km_fim: input.km_fim,
      });
      if (error) throw error;
      if (result === "not_found") return json(404, { code: "not_found", error: "Link inválido ou serviço cancelado." });
      if (result === "closed") {
        return json(409, { code: "closed", error: "Este serviço já foi encerrado e não aceita mais alterações." });
      }
      if (result === "locked") {
        return json(409, {
          code: "locked",
          error: "O escritório está alterando este serviço agora. Tente salvar novamente em alguns minutos.",
        });
      }
    }

    const { data: row, error } = await admin
      .from("agenda_items")
      .select(CAMPOS)
      .eq("link_motorista_token", input.token)
      .maybeSingle();
    if (error) throw error;
    if (!row || row.deleted_at) return json(404, { code: "not_found", error: "Link inválido ou serviço cancelado." });

    const passageiros = Array.isArray(row.passageiros)
      ? row.passageiros.map((p: Record<string, unknown>) => ({
          nome: String(p?.nome ?? ""),
          voo: String(p?.voo ?? ""),
          telefone: String(p?.telefone ?? ""),
        }))
      : [];

    return json(200, {
      servico: {
        data: row.data,
        hora: String(row.hora ?? "").slice(0, 5),
        cliente: row.cliente,
        pax: row.pax,
        passageiros,
        os: row.cot,
        sht: row.sht ?? "",
        origem: row.origem,
        destino: row.destino,
        placa: row.placa,
        veiculo: row.veiculo,
        motorista: row.motorista,
        observacoes: row.observacoes ?? "",
        hora_in: row.hora_in ? String(row.hora_in).slice(0, 5) : "",
        hora_fim: row.hora_fim ? String(row.hora_fim).slice(0, 5) : "",
        km_in: Number(row.km_in) || 0,
        km_fim: Number(row.km_fim) || 0,
        encerrado: (row.status_faturamento ?? "") !== "",
      },
    });
  } catch (e) {
    console.error("driver-service failed:", e);
    return json(500, { code: "error", error: "Não foi possível concluir. Tente novamente." });
  }
});
