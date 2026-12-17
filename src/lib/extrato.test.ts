import { describe, expect, it } from "vitest";
import { contasCandidatas, parseOfx, sugerirClassificacao } from "./extrato";

const ofxConta = `OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKACCTFROM><BANKID>0336<ACCTID>12345</BANKACCTFROM>
<BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261203120000[-3:BRT]<TRNAMT>-1.234,56<FITID>A1<MEMO>PIX ENVIADO POSTO SHELL</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261204<TRNAMT>900.00<FITID>A2<NAME>TED RECEBIDA<MEMO>LIFE SHIELD</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261204<TRNAMT>-10.00<FITID>A2<MEMO>TARIFA</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

describe("parseOfx", () => {
  it("lê data, valor com vírgula, descrição e banco do extrato de conta", () => {
    const r = parseOfx(ofxConta);
    expect(r.origem).toBe("conta");
    expect(r.banco).toBe("C6 Bank");
    expect(r.linhas[0]).toEqual({ chave: "12345:A1", data: "2026-12-03", valor: -1234.56, descricao: "PIX ENVIADO POSTO SHELL" });
    expect(r.linhas[1]).toMatchObject({ valor: 900, descricao: "TED RECEBIDA - LIFE SHIELD" });
  });

  it("mantém identificações distintas quando o banco repete o código da linha", () => {
    const chaves = parseOfx(ofxConta).linhas.map((l) => l.chave);
    expect(new Set(chaves).size).toBe(3);
  });

  it("trata compras de cartão exportadas como positivas como despesas", () => {
    const r = parseOfx(`<OFX><CREDITCARDMSGSRSV1><CCSTMTRS><ORG>Bradesco
<STMTTRN><DTPOSTED>20261201<TRNAMT>50.00<FITID>1<MEMO>MERCADO</STMTTRN>
<STMTTRN><DTPOSTED>20261202<TRNAMT>70.00<FITID>2<MEMO>POSTO</STMTTRN>
<STMTTRN><DTPOSTED>20261205<TRNAMT>-120.00<FITID>3<MEMO>PAGAMENTO</STMTTRN>
</CCSTMTRS></CREDITCARDMSGSRSV1></OFX>`);
    expect(r.origem).toBe("cartao");
    expect(r.banco).toBe("Bradesco");
    expect(r.linhas.map((l) => l.valor)).toEqual([-50, -70, 120]);
  });

  it("recusa arquivo que não é OFX", () => {
    expect(() => parseOfx("data;valor\n01/12;10")).toThrow("OFX");
  });
});

describe("contasCandidatas", () => {
  const conta = (id: string, valor: number, valor_pago: number, status: string, venc: string) =>
    ({ id, valor, valor_pago, status, data: venc, data_vencimento: venc });
  const linha = { chave: "x", data: "2026-12-10", valor: -300.1, descricao: "PIX" };

  it("localiza pelo saldo em aberto, da data mais próxima para a mais distante", () => {
    const r = contasCandidatas(linha, [
      conta("longe", 300.1, 0, "pendente", "2026-11-01"),
      conta("perto", 300.1, 0, "pendente", "2026-12-09"),
      conta("parcial", 500.1, 200, "parcial", "2026-12-30"),
      conta("paga", 300.1, 300.1, "pago", "2026-12-10"),
      conta("outro-valor", 300.11, 0, "pendente", "2026-12-10"),
    ]);
    expect(r.map((c) => c.id)).toEqual(["perto", "parcial", "longe"]);
  });
});

describe("sugerirClassificacao", () => {
  const hist = [
    { descricao: "POSTO SHELL 0012", valor: -80, contraparte: "Posto Shell", centro: "VEÍCULOS", subgrupo: "ANTIGO" },
    { descricao: "Posto Shell 9987", valor: -95, contraparte: "Posto Shell", centro: "VEÍCULOS", subgrupo: "COMBUSTÍVEL" },
    { descricao: "POSTO SHELL", valor: 40, contraparte: "Estorno", centro: "OUTRAS", subgrupo: null },
  ];

  it("repete a última classificação da mesma descrição, ignorando números", () => {
    const s = sugerirClassificacao({ chave: "1", data: "2026-12-01", valor: -60, descricao: "POSTO SHELL 5521" }, hist);
    expect(s?.subgrupo).toBe("COMBUSTÍVEL");
  });

  it("não sugere para descrição nunca classificada", () => {
    expect(sugerirClassificacao({ chave: "1", data: "2026-12-01", valor: -60, descricao: "PADARIA" }, hist)).toBeNull();
  });
});

describe("parseFaturaPdf", () => {
  const fatura = [
    "TOTAL DA SUA FATURA VENCIMENTO LIMITE DE CRÉDITO", "R$ 925,42 21/12/2026 R$4.860,00",
    "16/12/2026 530033******0085 OU N 16/12/2026", "Data de Vencimento 21/12/2026", "pague até 21/12/2026",
    "SALDO FATURA ANTERIOR 859,21",
    "22/09 Parc. Automático 3/8 R$2.639,56 329,95",
    "19/11 Pagamento de Fatura via PIX 859,21-",
    "16/12 ANUIDADE Diferenciada - 6/12 16,99",
    "26/05 MERCADO*ROYALMAQUINAS,BIRIGUI-7/10", "49,01",
    "27/10 Parcele Fácil 2/6 R$2.574,78", "429,13",
    "TOTAL DA FATURA R$ 925,42", "FATURA MENSAL CARTÃO CARREFOUR GOLD",
  ];
  const lido = async () => (await import("./extrato")).parseFaturaPdf(fatura);

  it("lê compras como saída, pagamento com '-' como entrada e o vencimento da fatura", async () => {
    const r = await lido();
    expect(r).toMatchObject({ origem: "cartao", banco: "Carrefour", vencimento: "2026-12-21" });
    expect(r.linhas.map((l) => [l.data, l.valor, l.descricao])).toEqual([
      ["2026-09-22", -329.95, "Parc. Automático 3/8 R$2.639,56"],
      ["2026-11-19", 859.21, "Pagamento de Fatura via PIX"],
      ["2026-12-16", -16.99, "ANUIDADE Diferenciada - 6/12"],
      ["2026-05-26", -49.01, "MERCADO*ROYALMAQUINAS,BIRIGUI-7/10"],
      ["2026-10-27", -429.13, "Parcele Fácil 2/6 R$2.574,78"],
    ]);
  });
});

describe("fatura paga em parte", () => {
  it("pagamento parcial: abate o que não foi pago e deixa o saldo em aberto no próximo vencimento", async () => {
    const { planejarFatura } = await import("./extrato");
    const r = planejarFatura({ forma: "parcial", total: 925.42, pago: 300, vencimento: "2026-12-21", proximoVencimento: "2027-01-21" });
    expect(r.saldo).toBe(625.42);
    expect(r.lancamentos).toEqual([
      expect.objectContaining({ valor: -625.42, vencimento: "2026-12-21", pago: true }),
      expect.objectContaining({ valor: 625.42, vencimento: "2027-01-21", pago: false }),
    ]);
    // nada conta duas vezes: abatimento e saldo se anulam
    expect(r.lancamentos.reduce((s, l) => s + Math.round(l.valor * 100), 0)).toBe(0);
  });

  it("parcelamento: uma conta em aberto por parcela, mês a mês, e a diferença são os juros", async () => {
    const { planejarFatura } = await import("./extrato");
    const r = planejarFatura({
      forma: "parcelada", total: 1000, pago: 100, vencimento: "2026-12-31", proximoVencimento: "2027-01-31",
      parcelas: 3, valorParcela: 330,
    });
    expect(r.saldo).toBe(900);
    expect(r.juros).toBe(90);
    expect(r.lancamentos.slice(1).map((l) => [l.valor, l.vencimento, l.pago])).toEqual([
      [330, "2027-01-31", false], [330, "2027-02-28", false], [330, "2027-03-31", false],
    ]);
    expect(new Set(r.lancamentos.map((l) => l.chave)).size).toBe(4);
  });

  it("recusa pagamento igual ao total e parcelas que somam menos que o saldo", async () => {
    const { planejarFatura } = await import("./extrato");
    const base = { total: 1000, vencimento: "2026-12-21", proximoVencimento: "2027-01-21" };
    expect(() => planejarFatura({ ...base, forma: "parcial", pago: 1000 })).toThrow(/menor que o total/);
    expect(() => planejarFatura({ ...base, forma: "parcelada", pago: 0, parcelas: 3, valorParcela: 300 })).toThrow(/somam menos/);
  });

  it("reconhece o pagamento da fatura do cartão no extrato da conta", async () => {
    const { pareceFaturaCartao } = await import("./extrato");
    expect(pareceFaturaCartao("PAGAMENTO FATURA CARREFOUR")).toBe(true);
    expect(pareceFaturaCartao("PGTO CARTÃO DE CRÉDITO")).toBe(true);
    expect(pareceFaturaCartao("PIX ENVIADO POSTO SHELL")).toBe(false);
  });
});

describe("transferência entre contas da empresa", () => {
  it("reconhece pelo texto do banco ou por uma linha igual já marcada como transferência", async () => {
    const { pareceTransferenciaPropria, TRANSFERENCIA_PROPRIA } = await import("./extrato");
    const linha = (descricao: string) => ({ chave: "x", data: "2026-12-01", valor: -500, descricao });
    expect(pareceTransferenciaPropria(linha("TED MESMA TITULARIDADE"), [])).toBe(true);
    expect(pareceTransferenciaPropria(linha("PIX RECEBIDO DE EXECUTIVE SERVICE TRANSPORTE"), [])).toBe(true);
    expect(pareceTransferenciaPropria(linha("PIX ENVIADO JOAO SILVA 123"), [])).toBe(false);
    const historico = [{ descricao: "PIX ENVIADO JOAO SILVA 987", valor: 900, contraparte: TRANSFERENCIA_PROPRIA, centro: null, subgrupo: null }];
    expect(pareceTransferenciaPropria(linha("PIX ENVIADO JOAO SILVA 123"), historico)).toBe(true);
  });
});

describe("conta já lançada e paga", () => {
  it("encontra a conta paga de mesmo valor com pagamento a até 7 dias, a mais próxima primeiro", async () => {
    const { contasJaPagas } = await import("./extrato");
    const linha = { chave: "x", data: "2026-12-10", valor: -150, descricao: "TRANSF ENVIADA PIX" };
    const conta = (id: string, status: string, pg: string | null, valor = 150) =>
      ({ id, valor, valor_pago: status === "pago" ? valor : 0, status, data: "2026-12-01", data_vencimento: "2026-12-05", data_pagamento: pg });
    const r = contasJaPagas(linha, [
      conta("longe", "pago", "2026-12-16"), conta("perto", "pago", "2026-12-11"), conta("fora", "pago", "2026-12-20"),
      conta("aberta", "pendente", null), conta("outro-valor", "pago", "2026-12-10", 151),
    ]);
    expect(r.map((c) => c.id)).toEqual(["perto", "longe"]);
  });
});

describe("sugestão automática de baixa", () => {
  it("só sugere conta em aberto com vencimento a até 30 dias da linha", () => {
    const linha = { chave: "x", data: "2026-06-25", valor: -120, descricao: "TRANSF ENVIADA PIX" };
    const conta = (id: string, venc: string) => ({ id, valor: 120, valor_pago: 0, status: "pendente", data: venc, data_vencimento: venc });
    const contas = [conta("dezembro", "2026-12-27"), conta("julho", "2026-07-10")];
    expect(contasCandidatas(linha, contas, 30).map((c) => c.id)).toEqual(["julho"]);
    expect(contasCandidatas(linha, contas).map((c) => c.id)).toEqual(["julho", "dezembro"]);
  });
});
