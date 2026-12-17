import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  BANCOS_EXTRATO, contasCandidatas, decodeExtrato, parseFaturaPdf, parseOfx, sugerirClassificacao,
  type ContaAberta, type HistoricoExtrato, type LinhaExtrato, type OrigemExtrato,
} from "@/lib/extrato";

type ContaPagar = ContaAberta & { fornecedor: string; descritivo: string };
type ContaReceber = ContaAberta & { cliente: string; descritivo: string };
type Centro = { id: string; nome: string };
type Subgrupo = { nome: string; centroId: string };
type Acao = "baixar" | "novo" | "ignorar";

interface Linha extends LinhaExtrato {
  acao: Acao;
  contaId: string;
  contraparte: string;
  centro: string;
  subgrupo: string;
  confirmado: boolean;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string | null;
  contasProntas: boolean;
  contasPagar: ContaPagar[];
  contasReceber: ContaReceber[];
  centrosCusto: Centro[];
  subgruposCusto: Subgrupo[];
  centrosReceita: Centro[];
  subgruposReceita: Subgrupo[];
  onDone: () => void;
}

type Registro = HistoricoExtrato & { conta: string; origem: string; chave: string };

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBr = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
const campo = "h-8 w-full rounded-md border border-input bg-background px-2 text-xs";

export const extratoQueryKey = (userId: string | null) => ["extrato-lancamentos", userId];

async function listarRegistros(): Promise<Registro[]> {
  const todos: Registro[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await supabase.from("extrato_lancamentos")
      .select("conta,origem,chave,descricao,valor,contraparte,centro,subgrupo")
      .order("created_at").order("id").range(offset, offset + 999);
    if (error) throw error;
    if (!data?.length) return todos;
    todos.push(...(data as Registro[]));
    offset += data.length;
  }
}

const pronta = (l: Linha) =>
  l.acao === "ignorar" || (l.acao === "baixar" ? !!l.contaId : !!l.centro && !!l.contraparte.trim());

export default function ImportarExtratoDialog({
  open, onOpenChange, userId, contasProntas, contasPagar, contasReceber,
  centrosCusto, subgruposCusto, centrosReceita, subgruposReceita, onDone,
}: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [conta, setConta] = useState("");
  const [origem, setOrigem] = useState<OrigemExtrato>("conta");
  const [vencFatura, setVencFatura] = useState("");
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [arquivo, setArquivo] = useState("");
  const [salvando, setSalvando] = useState(false);

  const registros = useQuery({
    queryKey: extratoQueryKey(userId),
    queryFn: listarRegistros,
    enabled: open && !!userId,
  });

  const importadas = useMemo(
    () => new Set((registros.data ?? []).map((r) => `${r.conta}|${r.origem}|${r.chave}`)),
    [registros.data],
  );
  const visiveis = linhas.filter((l) => !importadas.has(`${conta}|${origem}|${l.chave}`));
  const ocultas = linhas.length - visiveis.length;
  const confirmadas = visiveis.filter((l) => l.confirmado && pronta(l));

  const contasDe = (saida: boolean): (ContaPagar | ContaReceber)[] => (saida ? contasPagar : contasReceber);

  const alterar = (chave: string, patch: Partial<Linha>) =>
    setLinhas((prev) => prev.map((l) => {
      if (l.chave !== chave) return l;
      const nova = { ...l, ...patch };
      return { ...nova, confirmado: nova.confirmado && pronta(nova) };
    }));

  const lerArquivo = async (file: File | undefined) => {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const ehPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
      const lido = ehPdf
        ? parseFaturaPdf(await (await import("@/lib/pdfLinhas")).lerLinhasPdf(buffer))
        : parseOfx(decodeExtrato(buffer));
      if (!lido.linhas.length) throw new Error("Nenhum lançamento encontrado no arquivo.");
      const usadas = new Set<string>();
      const historico = registros.data ?? [];
      setLinhas(lido.linhas.map((l) => {
        const entradaCartao = lido.origem === "cartao" && l.valor > 0;
        const candidata = entradaCartao ? undefined
          : contasCandidatas(l, contasDe(l.valor < 0)).find((c) => !usadas.has(c.id));
        if (candidata) usadas.add(candidata.id);
        const sugestao = sugerirClassificacao(l, historico);
        return {
          ...l,
          acao: entradaCartao ? "ignorar" : candidata ? "baixar" : "novo",
          contaId: candidata?.id ?? "",
          contraparte: sugestao?.contraparte || l.descricao.slice(0, 80),
          centro: sugestao?.centro ?? "",
          subgrupo: sugestao?.subgrupo ?? "",
          confirmado: false,
        };
      }));
      setOrigem(lido.origem);
      if (lido.vencimento) setVencFatura(lido.vencimento);
      if (lido.banco) setConta(lido.banco);
      setArquivo(file.name);
    } catch (e) {
      setLinhas([]);
      setArquivo("");
      toast({
        title: "Não foi possível ler o extrato",
        description: e instanceof Error ? e.message : "Arquivo inválido.",
        variant: "destructive",
      });
    }
  };

  const gravarLinha = async (l: Linha) => {
    const saida = l.valor < 0;
    const valor = Math.abs(l.valor);
    const pagamento = origem === "cartao" && vencFatura ? vencFatura : l.data;
    const { data: reg, error: regErro } = await supabase.from("extrato_lancamentos").insert({
      user_id: userId!, conta, origem, chave: l.chave, data: l.data, valor: l.valor, descricao: l.descricao,
      status: l.acao === "ignorar" ? "ignorado" : "conciliado",
      contraparte: l.acao === "novo" ? l.contraparte.trim() : null,
      centro: l.acao === "novo" ? l.centro : null,
      subgrupo: l.acao === "novo" ? l.subgrupo || null : null,
    }).select("id").single();
    if (regErro || !reg) throw new Error(regErro?.code === "23505" ? "linha já importada" : regErro?.message || "falha ao registrar");
    if (l.acao === "ignorar") return;

    try {
      let contaId = l.contaId;
      if (l.acao === "baixar") {
        const alvo = contasDe(saida).find((c) => c.id === l.contaId);
        if (!alvo) throw new Error("conta não encontrada");
        const { data, error } = await supabase.from(saida ? "contas_pagar" : "contas_receber")
          .update({ valor_pago: Number(alvo.valor), status: "pago", data_pagamento: pagamento })
          .eq("id", l.contaId).in("status", ["pendente", "parcial"]).select("id");
        if (error) throw error;
        if (!data?.length) throw new Error("a conta já foi baixada ou cancelada");
      } else if (saida) {
        const { data, error } = await supabase.from("contas_pagar").insert({
          user_id: userId!, fornecedor: l.contraparte.trim(), descritivo: l.descricao, valor, valor_pago: valor,
          data: l.data, data_vencimento: pagamento, data_pagamento: pagamento, status: "pago",
          centro_custo: l.centro, subgrupo_custo: l.subgrupo || null, placa: "",
        }).select("id").single();
        if (error || !data) throw error ?? new Error("falha ao lançar");
        contaId = data.id;
      } else {
        const { data, error } = await supabase.from("contas_receber").insert({
          user_id: userId!, cliente: l.contraparte.trim(), descritivo: l.descricao, valor, valor_pago: valor,
          data: l.data, data_vencimento: l.data, data_pagamento: l.data, status: "pago",
          centro_receita: l.centro, subgrupo_receita: l.subgrupo || null,
        }).select("id").single();
        if (error || !data) throw error ?? new Error("falha ao lançar");
        contaId = data.id;
      }
      const { error } = await supabase.from("extrato_lancamentos")
        .update(saida ? { conta_pagar_id: contaId } : { conta_receber_id: contaId }).eq("id", reg.id);
      if (error) console.error("Erro ao vincular linha do extrato:", error);
    } catch (e) {
      await supabase.from("extrato_lancamentos").delete().eq("id", reg.id);
      throw e;
    }
  };

  const gravar = async () => {
    if (!userId) return;
    if (!conta) {
      toast({ title: "Escolha o banco ou cartão do extrato", variant: "destructive" });
      return;
    }
    if (origem === "cartao" && !vencFatura && confirmadas.some((l) => l.acao !== "ignorar")) {
      toast({ title: "Informe o vencimento da fatura do cartão", variant: "destructive" });
      return;
    }
    const baixas = confirmadas.filter((l) => l.acao === "baixar").map((l) => `${l.valor < 0}:${l.contaId}`);
    if (new Set(baixas).size !== baixas.length) {
      toast({ title: "A mesma conta foi escolhida em mais de uma linha", variant: "destructive" });
      return;
    }
    setSalvando(true);
    const gravadas: string[] = [];
    const falhas: string[] = [];
    for (const l of confirmadas) {
      try {
        await gravarLinha(l);
        gravadas.push(l.chave);
      } catch (e) {
        falhas.push(`${dataBr(l.data)} ${moeda(l.valor)}: ${e instanceof Error ? e.message : "erro"}`);
      }
    }
    setSalvando(false);
    setLinhas((prev) => prev.filter((l) => !gravadas.includes(l.chave)));
    await queryClient.invalidateQueries({ queryKey: extratoQueryKey(userId) });
    onDone();
    if (falhas.length) {
      toast({
        title: `${gravadas.length} gravada(s), ${falhas.length} com erro`,
        description: falhas.slice(0, 3).join(" · "),
        variant: "destructive",
      });
    } else {
      toast({ title: `${gravadas.length} linha(s) do extrato gravada(s)` });
    }
  };

  const detalheConta = (c: ContaPagar | ContaReceber) =>
    `${"fornecedor" in c ? c.fornecedor : c.cliente} · venc. ${dataBr(c.data_vencimento || c.data)}${c.descritivo ? ` · ${c.descritivo.slice(0, 40)}` : ""}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importar extrato</DialogTitle>
          <DialogDescription>
            Envie o extrato da conta ou do cartão em arquivo OFX, ou a fatura do cartão em PDF. Nada é gravado sem a sua confirmação em cada linha.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <Label htmlFor="extrato-arquivo">Arquivo do extrato</Label>
            <Input id="extrato-arquivo" type="file" accept=".ofx,.OFX,.qfx,.pdf,.PDF" disabled={!contasProntas || !registros.isSuccess} onChange={(e) => { lerArquivo(e.target.files?.[0]); e.target.value = ""; }} />
            {!contasProntas && (
              <p className="mt-1 text-xs text-muted-foreground">Aguardando as contas a pagar e a receber carregarem. Se demorar, recarregue a página.</p>
            )}
            {arquivo && <p className="mt-1 text-xs text-muted-foreground">{arquivo}</p>}
          </div>
          <div>
            <Label htmlFor="extrato-conta">Banco / cartão</Label>
            <select id="extrato-conta" className={campo + " h-10 text-sm"} value={conta} onChange={(e) => setConta(e.target.value)}>
              <option value="">-- Selecione --</option>
              {BANCOS_EXTRATO.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div>
            <Label htmlFor="extrato-origem">Tipo de extrato</Label>
            <select id="extrato-origem" className={campo + " h-10 text-sm"} value={origem} onChange={(e) => setOrigem(e.target.value as OrigemExtrato)}>
              <option value="conta">Conta corrente</option>
              <option value="cartao">Cartão de crédito</option>
            </select>
          </div>
          {origem === "cartao" && (
            <div>
              <Label htmlFor="extrato-vencimento">Vencimento da fatura</Label>
              <Input id="extrato-vencimento" type="date" value={vencFatura} onChange={(e) => setVencFatura(e.target.value)} />
            </div>
          )}
        </div>

        {registros.isError && (
          <p className="text-sm text-destructive">Não foi possível consultar os extratos já importados. Feche e abra novamente antes de gravar.</p>
        )}

        {linhas.length > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                {visiveis.length} linha(s) para conferir
                {ocultas > 0 && <span className="text-muted-foreground"> · {ocultas} já importada(s) antes e ocultada(s)</span>}
              </span>
              <Button
                variant="outline" size="sm"
                onClick={() => setLinhas((prev) => prev.map((l) => ({ ...l, confirmado: pronta(l) })))}
              >
                Confirmar todas as prontas
              </Button>
            </div>

            <div className="space-y-2">
              {visiveis.map((l, i) => {
                const saida = l.valor < 0;
                const candidatas = contasCandidatas(l, contasDe(saida));
                const centros = saida ? centrosCusto : centrosReceita;
                const centroId = centros.find((c) => c.nome === l.centro)?.id;
                const subgrupos = (saida ? subgruposCusto : subgruposReceita).filter((s) => s.centroId === centroId);
                const n = i + 1;
                return (
                  <div key={l.chave} data-testid="linha-extrato" className="grid items-start gap-2 rounded-md border p-2 text-xs md:grid-cols-[150px_1fr_170px_2fr_90px]">
                    <div>
                      <div className="font-mono">{dataBr(l.data)}</div>
                      <div className={`font-mono font-bold ${saida ? "text-destructive" : "text-primary"}`}>{moeda(l.valor)}</div>
                      <Badge variant="secondary" className="mt-1 text-[10px]">{saida ? "Saída" : "Entrada"}</Badge>
                    </div>
                    <div className="break-words">{l.descricao || "—"}</div>
                    <select
                      aria-label={`Ação da linha ${n}`} className={campo} value={l.acao}
                      onChange={(e) => alterar(l.chave, { acao: e.target.value as Acao })}
                    >
                      <option value="baixar">{saida ? "Baixar conta a pagar" : "Baixar conta a receber"}</option>
                      <option value="novo">{saida ? "Lançar nova despesa" : "Lançar nova receita"}</option>
                      <option value="ignorar">Ignorar</option>
                    </select>
                    <div className="space-y-1">
                      {l.acao === "baixar" && (candidatas.length ? (
                        <select
                          aria-label={`Conta da linha ${n}`} className={campo} value={l.contaId}
                          onChange={(e) => alterar(l.chave, { contaId: e.target.value })}
                        >
                          <option value="">-- Escolha a conta de {moeda(Math.abs(l.valor))} --</option>
                          {candidatas.map((c) => <option key={c.id} value={c.id}>{detalheConta(c)}</option>)}
                        </select>
                      ) : (
                        <p className="text-muted-foreground">Nenhuma conta em aberto com este valor.</p>
                      ))}
                      {l.acao === "novo" && (
                        <div className="grid gap-1 sm:grid-cols-3">
                          <Input
                            aria-label={`${saida ? "Fornecedor" : "Cliente"} da linha ${n}`} className="h-8 text-xs"
                            placeholder={saida ? "Fornecedor" : "Cliente"} maxLength={120} value={l.contraparte}
                            onChange={(e) => alterar(l.chave, { contraparte: e.target.value })}
                          />
                          <select
                            aria-label={`Centro da linha ${n}`} className={campo} value={l.centro}
                            onChange={(e) => alterar(l.chave, { centro: e.target.value, subgrupo: "" })}
                          >
                            <option value="">{saida ? "-- Centro de custo --" : "-- Centro de receita --"}</option>
                            {centros.map((c) => <option key={c.id} value={c.nome}>{c.nome}</option>)}
                          </select>
                          <select
                            aria-label={`Subgrupo da linha ${n}`} className={campo} value={l.subgrupo}
                            onChange={(e) => alterar(l.chave, { subgrupo: e.target.value })}
                          >
                            <option value="">-- Subgrupo --</option>
                            {subgrupos.map((s) => <option key={s.nome} value={s.nome}>{s.nome}</option>)}
                          </select>
                        </div>
                      )}
                      {l.acao === "ignorar" && <p className="text-muted-foreground">Não gera lançamento e não aparece de novo.</p>}
                    </div>
                    <label className="flex items-center gap-2 font-medium">
                      <Checkbox
                        aria-label={`Confirmar linha ${n}`} checked={l.confirmado} disabled={!pronta(l)}
                        onCheckedChange={(v) => alterar(l.chave, { confirmado: v === true })}
                      />
                      Correto
                    </label>
                  </div>
                );
              })}
              {visiveis.length === 0 && (
                <p className="text-sm text-muted-foreground">Todas as linhas deste extrato já foram conferidas.</p>
              )}
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar</Button>
          <Button onClick={gravar} disabled={salvando || registros.isLoading || registros.isError || confirmadas.length === 0} className="gap-2">
            <Upload className="h-4 w-4" />
            {salvando ? "Gravando..." : `Gravar ${confirmadas.length} linha(s) confirmada(s)`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
