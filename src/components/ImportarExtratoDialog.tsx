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
  BANCOS_EXTRATO, CHAVE_SALDO_FATURA, addMeses, chaveDoCredito, completarDescricoes, contasCandidatas, contasJaPagas, decodeExtrato, dividirCreditosBoleto, mesmoPagador, parseExtratoDetalhadoPdf, parseRelatorioBoletos, parseRelatorioBoletosCsv, pareceFaturaCartao, pareceTransferenciaPropria, parseFaturaPdf,
  parseOfx, planejarFatura, sugerirClassificacao, toCents, TRANSFERENCIA_PROPRIA,
  type BoletoPago, type ContaAberta, type DetalheExtrato, type ExtratoLido, type HistoricoExtrato, type LinhaExtrato, type OrigemExtrato,
} from "@/lib/extrato";

type ContaPagar = ContaAberta & { fornecedor: string; descritivo: string };
type ContaReceber = ContaAberta & { cliente: string; descritivo: string };
type Centro = { id: string; nome: string };
type Subgrupo = { nome: string; centroId: string };
type Acao = "baixar" | "conferida" | "novo" | "ignorar" | "transferencia";

interface Linha extends LinhaExtrato {
  acao: Acao;
  contaId: string;
  contraparte: string;
  centro: string;
  subgrupo: string;
  confirmado: boolean;
  aviso?: string;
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

type Registro = HistoricoExtrato & { conta: string; origem: string; chave: string; conta_pagar_id: string | null; conta_receber_id: string | null };
type FormaFatura = "integral" | "parcial" | "parcelada";

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBr = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
const campo = "h-8 w-full rounded-md border border-input bg-background px-2 text-xs";

export const extratoQueryKey = (userId: string | null) => ["extrato-lancamentos", userId];

async function listarRegistros(): Promise<Registro[]> {
  const todos: Registro[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await supabase.from("extrato_lancamentos")
      .select("conta,origem,chave,descricao,valor,contraparte,centro,subgrupo,conta_pagar_id,conta_receber_id")
      .order("created_at").order("id").range(offset, offset + 999);
    if (error) throw error;
    if (!data?.length) return todos;
    todos.push(...(data as Registro[]));
    offset += data.length;
  }
}

const pronta = (l: Linha) =>
  l.acao === "ignorar" || l.acao === "transferencia" || (l.acao === "baixar" || l.acao === "conferida" ? !!l.contaId : !!l.centro && !!l.contraparte.trim());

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
  const [extratoLido, setExtratoLido] = useState<ExtratoLido | null>(null);
  const [boletos, setBoletos] = useState<BoletoPago[]>([]);
  const [arquivoBoletos, setArquivoBoletos] = useState("");
  const [detalhes, setDetalhes] = useState<DetalheExtrato[]>([]);
  const [arquivoDetalhes, setArquivoDetalhes] = useState("");
  const [forma, setForma] = useState<FormaFatura>("integral");
  const [totalFatura, setTotalFatura] = useState("");
  const [pagoFatura, setPagoFatura] = useState("");
  const [proxVenc, setProxVenc] = useState("");
  const [numParcelas, setNumParcelas] = useState("");
  const [valorParcela, setValorParcela] = useState("");
  const [centroFatura, setCentroFatura] = useState("");
  const [subgrupoFatura, setSubgrupoFatura] = useState("");
  const [baixasSaldo, setBaixasSaldo] = useState<string[]>([]);
  const [salvandoFatura, setSalvandoFatura] = useState(false);

  const registros = useQuery({
    queryKey: extratoQueryKey(userId),
    queryFn: listarRegistros,
    enabled: open && !!userId,
  });

  const importadas = useMemo(
    () => new Set((registros.data ?? []).map((r) => `${r.conta}|${r.origem}|${r.chave}`)),
    [registros.data],
  );
  // Crédito de boleto já conferido boleto a boleto não volta inteiro, e vice-versa.
  const divididas = useMemo(
    () => new Set((registros.data ?? []).filter((r) => chaveDoCredito(r.chave) !== r.chave).map((r) => `${r.conta}|${r.origem}|${chaveDoCredito(r.chave)}`)),
    [registros.data],
  );
  const visiveis = linhas.filter((l) => !importadas.has(`${conta}|${origem}|${l.chave}`)
    && !(l.chaveOrigem ? importadas.has(`${conta}|${origem}|${l.chaveOrigem}`) : divididas.has(`${conta}|${origem}|${l.chave}`)));
  const ocultas = linhas.length - visiveis.length;
  const confirmadas = visiveis.filter((l) => l.confirmado && pronta(l));

  // Saldos e parcelas de faturas anteriores deste cartão que continuam em aberto.
  const saldosAbertos = useMemo(() => {
    const ids = new Set((registros.data ?? [])
      .filter((r) => r.conta === conta && r.origem === "cartao" && r.conta_pagar_id
        && r.chave.startsWith(CHAVE_SALDO_FATURA) && !r.chave.startsWith(`${CHAVE_SALDO_FATURA}${vencFatura}`))
      .map((r) => r.conta_pagar_id));
    return contasPagar
      .filter((c) => ids.has(c.id) && (c.status === "pendente" || c.status === "parcial"))
      .sort((a, b) => (a.data_vencimento || a.data).localeCompare(b.data_vencimento || b.data));
  }, [registros.data, contasPagar, conta, vencFatura]);
  const faturaRegistrada = importadas.has(`${conta}|cartao|${CHAVE_SALDO_FATURA}${vencFatura}`);
  const proximoVencimento = proxVenc || (vencFatura ? addMeses(vencFatura, 1) : "");
  const subgruposFatura = subgruposCusto.filter((s) => s.centroId === centrosCusto.find((c) => c.nome === centroFatura)?.id);

  const plano = useMemo(() => {
    if (forma === "integral") return null;
    try {
      return {
        ...planejarFatura({
          forma, total: Number(totalFatura), pago: Number(pagoFatura), vencimento: vencFatura, proximoVencimento,
          parcelas: Number(numParcelas), valorParcela: Number(valorParcela),
        }),
        erro: "",
      };
    } catch (e) {
      return { saldo: 0, juros: 0, lancamentos: [], erro: e instanceof Error ? e.message : "Dados inválidos." };
    }
  }, [forma, totalFatura, pagoFatura, vencFatura, proximoVencimento, numParcelas, valorParcela]);

  // Contas que alguma linha de extrato já conferiu ou baixou não entram de novo como candidatas.
  const vinculadas = useMemo(() => new Set((registros.data ?? []).flatMap((r) => [r.conta_pagar_id, r.conta_receber_id]).filter(Boolean)), [registros.data]);
  const pagarLivres = useMemo(() => contasPagar.filter((c) => !vinculadas.has(c.id)), [contasPagar, vinculadas]);
  const receberLivres = useMemo(() => contasReceber.filter((c) => !vinculadas.has(c.id)), [contasReceber, vinculadas]);
  const contasDe = (saida: boolean): (ContaPagar | ContaReceber)[] => (saida ? pagarLivres : receberLivres);

  const alterar = (chave: string, patch: Partial<Linha>) =>
    setLinhas((prev) => prev.map((l) => {
      if (l.chave !== chave) return l;
      const nova = { ...l, ...patch };
      return { ...nova, confirmado: nova.confirmado && pronta(nova) };
    }));

  // Com o pagador do boleto identificado, só sugere sozinho uma conta do mesmo cliente.
  const doPagador = (l: LinhaExtrato) => (c: ContaPagar | ContaReceber) =>
    !l.pagador || mesmoPagador("cliente" in c ? c.cliente : "", l.pagador);

  const montarLinhas = (lido: ExtratoLido, lista: BoletoPago[], nomes: DetalheExtrato[]) => {
      const usadas = new Set<string>();
      const historico = registros.data ?? [];
      const base = lido.origem === "conta" ? dividirCreditosBoleto(completarDescricoes(lido.linhas, nomes), lista) : lido.linhas;
      setLinhas(base.map((l) => {
        const entradaCartao = lido.origem === "cartao" && l.valor > 0;
        const candidata = entradaCartao ? undefined
          : contasCandidatas(l, contasDe(l.valor < 0), 30).filter(doPagador(l)).find((c) => !usadas.has(c.id));
        if (candidata) usadas.add(candidata.id);
        const paga = entradaCartao || candidata ? undefined
          : contasJaPagas(l, contasDe(l.valor < 0), l.pagador ? 15 : 7).filter(doPagador(l)).find((c) => !usadas.has(c.id));
        if (paga) usadas.add(paga.id);
        const sugestao = sugerirClassificacao(l, historico);
        const transferencia = lido.origem === "conta" && pareceTransferenciaPropria(l, historico);
        const pagaFatura = !transferencia && lido.origem === "conta" && l.valor < 0 && pareceFaturaCartao(l.descricao);
        return {
          ...l,
          aviso: pagaFatura ? "Parece pagamento de fatura de cartão. As compras entram pela fatura, por isso a sugestão é ignorar." : undefined,
          acao: transferencia ? "transferencia" : entradaCartao || pagaFatura ? "ignorar" : candidata ? "baixar" : paga ? "conferida" : "novo",
          contaId: pagaFatura || transferencia ? "" : candidata?.id ?? paga?.id ?? "",
          contraparte: l.pagador || sugestao?.contraparte || l.favorecido || l.descricao.slice(0, 80),
          centro: sugestao?.centro ?? "",
          subgrupo: sugestao?.subgrupo ?? "",
          confirmado: false,
        };
      }));
  };

  const lerBoletos = async (files: File[]) => {
    if (!files.length) return;
    try {
      const porNumero = new Map<string, BoletoPago>();
      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const lidos = /\.csv$/i.test(file.name)
          ? parseRelatorioBoletosCsv(decodeExtrato(buffer))
          : parseRelatorioBoletos(await (await import("@/lib/pdfLinhas")).lerLinhasPdf(buffer));
        lidos.forEach((b) => porNumero.set(b.nossoNumero, b));
      }
      const lista = [...porNumero.values()];
      if (!lista.length) throw new Error("Nenhum boleto pago encontrado no arquivo.");
      setBoletos(lista);
      setArquivoBoletos(files.map((f) => f.name).join(", "));
      if (extratoLido) montarLinhas(extratoLido, lista, detalhes);
    } catch (e) {
      toast({
        title: "Não foi possível ler o relatório de boletos",
        description: e instanceof Error ? e.message : "Arquivo inválido.",
        variant: "destructive",
      });
    }
  };

  const lerDetalhes = async (files: File[]) => {
    if (!files.length) return;
    try {
      const { lerLinhasPdf } = await import("@/lib/pdfLinhas");
      const lista: DetalheExtrato[] = [];
      for (const file of files) lista.push(...parseExtratoDetalhadoPdf(await lerLinhasPdf(await file.arrayBuffer())));
      if (!lista.length) throw new Error("Nenhum lançamento encontrado no arquivo.");
      setDetalhes(lista);
      setArquivoDetalhes(files.map((f) => f.name).join(", "));
      if (extratoLido) montarLinhas(extratoLido, boletos, lista);
    } catch (e) {
      toast({
        title: "Não foi possível ler o extrato em PDF",
        description: e instanceof Error ? e.message : "Arquivo inválido.",
        variant: "destructive",
      });
    }
  };

  const lerArquivo = async (file: File | undefined) => {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const ehPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
      const lido = ehPdf
        ? parseFaturaPdf(await (await import("@/lib/pdfLinhas")).lerLinhasPdf(buffer))
        : parseOfx(decodeExtrato(buffer));
      if (!lido.linhas.length) throw new Error("Nenhum lançamento encontrado no arquivo.");
      setExtratoLido(lido);
      montarLinhas(lido, boletos, detalhes);
      setOrigem(lido.origem);
      setForma("integral");
      setBaixasSaldo([]);
      setProxVenc("");
      setPagoFatura("");
      setTotalFatura(lido.origem === "cartao"
        ? (lido.linhas.reduce((s, l) => s + (l.valor < 0 ? -toCents(l.valor) : 0), 0) / 100).toFixed(2) : "");
      if (lido.vencimento) setVencFatura(lido.vencimento);
      if (lido.banco) setConta(lido.banco);
      setArquivo(file.name);
    } catch (e) {
      setLinhas([]);
      setArquivo("");
      setExtratoLido(null);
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
      status: l.acao === "ignorar" || l.acao === "transferencia" ? "ignorado" : "conciliado",
      contraparte: l.acao === "novo" ? l.contraparte.trim() : l.acao === "transferencia" ? TRANSFERENCIA_PROPRIA : null,
      centro: l.acao === "novo" ? l.centro : null,
      subgrupo: l.acao === "novo" ? l.subgrupo || null : null,
      ...(l.acao === "conferida" ? (saida ? { conta_pagar_id: l.contaId } : { conta_receber_id: l.contaId }) : {}),
    }).select("id").single();
    if (regErro || !reg) throw new Error(regErro?.code === "23505" ? "linha já importada" : regErro?.message || "falha ao registrar");
    if (l.acao === "ignorar" || l.acao === "transferencia" || l.acao === "conferida") return;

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
    const baixas = confirmadas.filter((l) => l.acao === "baixar" || l.acao === "conferida").map((l) => `${l.valor < 0}:${l.contaId}`);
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

  const gravarFatura = async () => {
    if (!userId) return;
    if (!conta || !vencFatura) {
      toast({ title: "Escolha o cartão e informe o vencimento da fatura", variant: "destructive" });
      return;
    }
    if (plano?.erro) {
      toast({ title: plano.erro, variant: "destructive" });
      return;
    }
    if (plano && !centroFatura) {
      toast({ title: "Escolha o centro de custo do saldo e dos juros", variant: "destructive" });
      return;
    }
    setSalvandoFatura(true);
    try {
      for (const id of baixasSaldo) {
        const alvo = contasPagar.find((c) => c.id === id);
        if (!alvo) continue;
        const { data, error } = await supabase.from("contas_pagar")
          .update({ valor_pago: Number(alvo.valor), status: "pago", data_pagamento: vencFatura })
          .eq("id", id).in("status", ["pendente", "parcial"]).select("id");
        if (error) throw error;
        if (!data?.length) throw new Error("um dos saldos já foi baixado");
      }
      if (plano) {
        const fornecedor = `${conta} (cartão)`;
        const { data: regs, error: regErro } = await supabase.from("extrato_lancamentos").insert(
          plano.lancamentos.map((l) => ({
            user_id: userId, conta, origem: "cartao", chave: l.chave, data: vencFatura, valor: -l.valor,
            descricao: l.descritivo, status: "conciliado", contraparte: fornecedor,
          })),
        ).select("id,chave");
        if (regErro || !regs?.length) {
          throw new Error(regErro?.code === "23505" ? "o pagamento desta fatura já foi registrado" : regErro?.message || "falha ao registrar");
        }
        const regIds = regs.map((r) => r.id);
        let contaIds: string[] = [];
        try {
          const { data: contas, error } = await supabase.from("contas_pagar").insert(
            plano.lancamentos.map((l) => ({
              user_id: userId, fornecedor, descritivo: l.descritivo, valor: l.valor, valor_pago: l.pago ? l.valor : 0,
              data: vencFatura, data_vencimento: l.vencimento, data_pagamento: l.pago ? l.vencimento : null,
              status: l.pago ? "pago" : "pendente", centro_custo: centroFatura, subgrupo_custo: subgrupoFatura || null, placa: "",
            })),
          ).select("id,descritivo");
          if (error || contas?.length !== plano.lancamentos.length) throw error ?? new Error("falha ao lançar");
          contaIds = contas.map((c) => c.id);
          for (const l of plano.lancamentos) {
            const { error: vinculo } = await supabase.from("extrato_lancamentos")
              .update({ conta_pagar_id: contas.find((c) => c.descritivo === l.descritivo)!.id })
              .eq("id", regs.find((r) => r.chave === l.chave)!.id);
            if (vinculo) throw vinculo;
          }
        } catch (e) {
          if (contaIds.length) await supabase.from("contas_pagar").delete().in("id", contaIds);
          await supabase.from("extrato_lancamentos").delete().in("id", regIds);
          throw e;
        }
      }
      toast({ title: "Pagamento da fatura gravado" });
      setBaixasSaldo([]);
      setForma("integral");
    } catch (e) {
      toast({
        title: "Não foi possível gravar o pagamento da fatura",
        description: e instanceof Error ? e.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSalvandoFatura(false);
      await queryClient.invalidateQueries({ queryKey: extratoQueryKey(userId) });
      onDone();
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
          {origem === "conta" && (
            <div className="sm:col-span-2">
              <Label htmlFor="extrato-boletos">Relatório de boletos pagos (opcional)</Label>
              <Input id="extrato-boletos" type="file" accept=".pdf,.PDF,.csv,.CSV" multiple disabled={!contasProntas || !registros.isSuccess} onChange={(e) => { lerBoletos(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
              <p className="mt-1 text-xs text-muted-foreground">
                {arquivoBoletos
                  ? `${arquivoBoletos}: ${boletos.length} boleto(s) lido(s)${extratoLido ? `, ${linhas.filter((l) => l.pagador).length} identificado(s) neste extrato` : ""}.`
                  : "PDF ou CSV do banco com os boletos pagos. Cada crédito de boleto do extrato passa a mostrar o cliente, um boleto por linha. Pode escolher mais de um arquivo."}
              </p>
            </div>
          )}
          {origem === "conta" && (
            <div className="sm:col-span-2">
              <Label htmlFor="extrato-nomes">Extrato em PDF com os nomes (opcional)</Label>
              <Input id="extrato-nomes" type="file" accept=".pdf,.PDF" multiple disabled={!contasProntas || !registros.isSuccess} onChange={(e) => { lerDetalhes(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
              <p className="mt-1 text-xs text-muted-foreground">
                {arquivoDetalhes
                  ? `${arquivoDetalhes}: ${detalhes.length} lançamento(s) lido(s)${extratoLido ? `, ${linhas.filter((l) => l.favorecido).length} com nome neste extrato` : ""}.`
                  : "PDF do extrato do banco. Cada PIX do extrato passa a mostrar o nome de quem recebeu ou enviou. Pode escolher mais de um arquivo."}
              </p>
            </div>
          )}
          {origem === "cartao" && (
            <div>
              <Label htmlFor="extrato-vencimento">Vencimento da fatura</Label>
              <Input id="extrato-vencimento" type="date" value={vencFatura} onChange={(e) => setVencFatura(e.target.value)} />
            </div>
          )}
        </div>

        {origem === "cartao" && !!conta && !!vencFatura && registros.isSuccess && (
          <section aria-label="Pagamento desta fatura" className="space-y-3 rounded-md border p-3 text-sm">
            <h3 className="font-semibold">Pagamento desta fatura</h3>

            {saldosAbertos.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Saldos e parcelas de faturas anteriores deste cartão em aberto. Marque os que foram cobrados nesta fatura para dar baixa.</p>
                {saldosAbertos.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-xs">
                    <Checkbox
                      aria-label={`Dar baixa: ${c.descritivo}`} checked={baixasSaldo.includes(c.id)}
                      onCheckedChange={(v) => setBaixasSaldo((prev) => (v === true ? [...prev, c.id] : prev.filter((id) => id !== c.id)))}
                    />
                    <span>{c.descritivo} · venc. {dataBr(c.data_vencimento || c.data)} · <span className="font-mono">{moeda(Number(c.valor) - Number(c.valor_pago || 0))}</span></span>
                  </label>
                ))}
              </div>
            )}

            {faturaRegistrada ? (
              <p className="text-xs text-muted-foreground">O saldo desta fatura já foi registrado antes.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <Label htmlFor="fatura-forma">Como a fatura foi paga</Label>
                  <select id="fatura-forma" className={campo + " h-10 text-sm"} value={forma} onChange={(e) => setForma(e.target.value as FormaFatura)}>
                    <option value="integral">Paga por inteiro</option>
                    <option value="parcial">Paga em parte (saldo na próxima fatura)</option>
                    <option value="parcelada">Parcelada</option>
                  </select>
                </div>
                {forma !== "integral" && (
                  <>
                    <div>
                      <Label htmlFor="fatura-total">Total da fatura (R$)</Label>
                      <Input id="fatura-total" type="number" step="0.01" min="0" value={totalFatura} onChange={(e) => setTotalFatura(e.target.value)} />
                    </div>
                    <div>
                      <Label htmlFor="fatura-pago">{forma === "parcelada" ? "Entrada paga no vencimento (R$)" : "Valor pago (R$)"}</Label>
                      <Input id="fatura-pago" type="number" step="0.01" min="0" placeholder="0,00" value={pagoFatura} onChange={(e) => setPagoFatura(e.target.value)} />
                    </div>
                    <div>
                      <Label htmlFor="fatura-proximo">{forma === "parcelada" ? "Vencimento da 1ª parcela" : "Vencimento do saldo"}</Label>
                      <Input id="fatura-proximo" type="date" value={proximoVencimento} onChange={(e) => setProxVenc(e.target.value)} />
                    </div>
                    {forma === "parcelada" && (
                      <>
                        <div>
                          <Label htmlFor="fatura-parcelas">Número de parcelas</Label>
                          <Input id="fatura-parcelas" type="number" step="1" min="1" max="60" value={numParcelas} onChange={(e) => setNumParcelas(e.target.value)} />
                        </div>
                        <div>
                          <Label htmlFor="fatura-valor-parcela">Valor de cada parcela (R$)</Label>
                          <Input id="fatura-valor-parcela" type="number" step="0.01" min="0" value={valorParcela} onChange={(e) => setValorParcela(e.target.value)} />
                        </div>
                      </>
                    )}
                    <div>
                      <Label htmlFor="fatura-centro">Centro de custo do saldo e dos juros</Label>
                      <select id="fatura-centro" className={campo + " h-10 text-sm"} value={centroFatura} onChange={(e) => { setCentroFatura(e.target.value); setSubgrupoFatura(""); }}>
                        <option value="">-- Centro de custo --</option>
                        {centrosCusto.map((c) => <option key={c.id} value={c.nome}>{c.nome}</option>)}
                      </select>
                    </div>
                    <div>
                      <Label htmlFor="fatura-subgrupo">Subgrupo</Label>
                      <select id="fatura-subgrupo" className={campo + " h-10 text-sm"} value={subgrupoFatura} onChange={(e) => setSubgrupoFatura(e.target.value)}>
                        <option value="">-- Subgrupo --</option>
                        {subgruposFatura.map((s) => <option key={s.nome} value={s.nome}>{s.nome}</option>)}
                      </select>
                    </div>
                  </>
                )}
              </div>
            )}

            {plano && !faturaRegistrada && (plano.erro ? (
              <p className="text-xs text-destructive">{plano.erro}</p>
            ) : (
              <div data-testid="resumo-fatura" className="space-y-1 rounded-md bg-muted p-2 text-xs">
                <p>
                  Saldo não pago: <span className="font-mono font-bold">{moeda(plano.saldo)}</span>
                  {forma === "parcelada" && <> · Juros e encargos do parcelamento: <span className="font-mono font-bold">{moeda(plano.juros)}</span></>}
                </p>
                <p className="text-muted-foreground">As compras continuam lançadas pelo valor cheio. O que será gravado no contas a pagar:</p>
                <ul className="list-disc pl-4">
                  {plano.lancamentos.map((l) => (
                    <li key={l.chave}>{l.descritivo} · {dataBr(l.vencimento)} · <span className="font-mono">{moeda(l.valor)}</span> · {l.pago ? "abatimento" : "em aberto"}</li>
                  ))}
                </ul>
              </div>
            ))}

            <Button
              variant="secondary" size="sm" onClick={gravarFatura}
              disabled={salvandoFatura || (faturaRegistrada || !plano ? baixasSaldo.length === 0 : !!plano.erro || !centroFatura)}
            >
              {salvandoFatura ? "Gravando..." : "Gravar pagamento da fatura"}
            </Button>
          </section>
        )}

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
                const pagas = contasJaPagas(l, contasDe(saida), l.pagador ? 15 : 7);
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
                      onChange={(e) => {
                        const acao = e.target.value as Acao;
                        const lista = acao === "baixar" ? candidatas : acao === "conferida" ? pagas : [];
                        alterar(l.chave, { acao, contaId: lista.some((c) => c.id === l.contaId) ? l.contaId : lista[0]?.id ?? "" });
                      }}
                    >
                      <option value="baixar">{saida ? "Baixar conta a pagar" : "Baixar conta a receber"}</option>
                      <option value="conferida">Já lançada e paga (só conferir)</option>
                      <option value="novo">{saida ? "Lançar nova despesa" : "Lançar nova receita"}</option>
                      {origem === "conta" && <option value="transferencia">Transferência entre contas da empresa</option>}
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
                      {l.acao === "conferida" && (pagas.length ? (
                        <>
                          <select
                            aria-label={`Conta paga da linha ${n}`} className={campo} value={l.contaId}
                            onChange={(e) => alterar(l.chave, { contaId: e.target.value })}
                          >
                            <option value="">-- Escolha a conta já paga de {moeda(Math.abs(l.valor))} --</option>
                            {pagas.map((c) => <option key={c.id} value={c.id}>{detalheConta(c)}</option>)}
                          </select>
                          <p className="text-muted-foreground">A conta já está lançada e paga. Nada é lançado de novo; a linha só fica conferida.</p>
                        </>
                      ) : (
                        <p className="text-muted-foreground">Nenhuma conta paga com este valor em datas próximas.</p>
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
                      {l.acao === "transferencia" && <p className="text-muted-foreground">Dinheiro que só mudou de conta: não entra como despesa nem como receita. Linhas iguais virão assim nas próximas importações.</p>}
                      {l.acao === "ignorar" && <p className="text-muted-foreground">{l.aviso || "Não gera lançamento e não aparece de novo."}</p>}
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
