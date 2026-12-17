import { describe, expect, it } from "vitest";
import { contasCandidatas, parseOfx, sugerirClassificacao } from "./extrato";
import { chaveDoCredito, dividirCreditosBoleto, mesmoPagador, parseRelatorioBoletos } from "./extrato";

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

describe("relatório de boletos pagos", () => {
  // Linhas reais do relatório do C6 Bank, como o leitor de PDF as entrega.
  const linhas = ["Nosso Data de Data de Data de Data de pagamento/ Valor da Acréscimo/ Valor de", "Quem pagará o boleto", "Status Carteira Seu número", "número crédito emissão vencimento cancelamento emissão Decréscimo liquidação", "Pago", "BONDI TECNOLOGIA S.A.", "10 01KWTEH7EP 320047000 03/08/2026 05/07/2026 03/08/2026 03/08/2026 R$ 946,00 + R$ 0,00 R$ 946,00", "BOLETO", "Pago", "BONDI TECNOLOGIA S.A.", "10 01KXBXM7TY 321757879 10/08/2026 12/07/2026 07/08/2026", "07/08/2026 R$ 4.860,00 + R$ 0,00 R$ 4.860,00", "BOLETO", "Pago", "BONDI TECNOLOGIA S.A.", "10 01KXBXJ4MZ 321757871 10/08/2026 12/07/2026 10/08/2026", "10/08/2026 R$ 20.000,00 + R$ 0,00 R$ 20.000,00", "BOLETO", "Pago", "LIBRA TRANSPORTES LTDA", "10 01KYJK6T5F 324724077 11/08/2026 27/07/2026 10/08/2026", "10/08/2026 R$ 1.442,67 + R$ 0,00 R$ 1.442,67", "BOLETO", "SHIFT MOBILIDADE CORPORATIVA Pago", "10 01KXEDSM0Y 321814154 13/08/2026 13/07/2026 12/08/2026", "12/08/2026 R$ 426,00 + R$ 0,00 R$ 426,00", "E AGENCIAME", "BOLETO"];

  it("lê nosso número, pagador, data de crédito e valor de cada boleto", () => {
    const boletos = parseRelatorioBoletos(linhas);
    expect(boletos).toHaveLength(5);
    expect(boletos[0]).toEqual({ nossoNumero: "320047000", pagador: "BONDI TECNOLOGIA S.A.", credito: "2026-08-03", valor: 946 });
    expect(boletos[3]).toEqual({ nossoNumero: "324724077", pagador: "LIBRA TRANSPORTES LTDA", credito: "2026-08-11", valor: 1442.67 });
    expect(boletos[4].pagador).toBe("SHIFT MOBILIDADE CORPORATIVA E AGENCIAME");
  });

  const boleto = (nossoNumero: string, pagador: string, valor: number, credito = "2026-08-27") => ({ nossoNumero, pagador, valor, credito });
  const credito = (chave: string, valor: number, data = "2026-08-27") => ({ chave, data, valor, descricao: "Ref. Liq. Boleto Comp Externo" });

  it("divide um crédito que junta vários boletos do dia em uma linha por boleto", () => {
    const partes = dividirCreditosBoleto(
      [credito("a", 1850), { chave: "p", data: "2026-08-27", valor: -50, descricao: "TARIFA" }],
      [boleto("1", "SHIFT", 1470), boleto("2", "BONDI", 380)],
    );
    expect(partes.map((l) => [l.chave, l.valor, l.pagador])).toEqual([
      ["a|boleto:1", 1470, "SHIFT"], ["a|boleto:2", 380, "BONDI"], ["p", -50, undefined],
    ]);
    expect(partes[0].chaveOrigem).toBe("a");
    expect(chaveDoCredito(partes[0].chave)).toBe("a");
  });

  it("casa primeiro o crédito de valor igual a um boleto e soma os demais", () => {
    const partes = dividirCreditosBoleto(
      [credito("a", 600), credito("b", 500)],
      [boleto("1", "X", 100), boleto("2", "Y", 500), boleto("3", "Z", 500)],
    );
    expect(partes.map((l) => l.chave)).toEqual(["a|boleto:1", "a|boleto:3", "b|boleto:2"]);
  });

  it("deixa como veio o crédito que não fecha com os boletos do dia", () => {
    const linhasExtrato = [credito("a", 999), credito("b", 380, "2026-08-28")];
    expect(dividirCreditosBoleto(linhasExtrato, [boleto("1", "X", 1470), boleto("2", "Y", 380)])).toEqual(linhasExtrato);
  });

  it("reconhece o mesmo pagador pela primeira palavra do nome", () => {
    expect(mesmoPagador("BONDI TECNOLOGIA S.A.", "Bondi Tecnologia em Trasporte Ltda")).toBe(true);
    expect(mesmoPagador("SHIFT MOBILIDADE", "LIBRA TRANSPORTES")).toBe(false);
    expect(mesmoPagador("", "")).toBe(false);
  });
});

describe("extrato em PDF com os nomes dos PIX", () => {
  // Linhas reais do extrato em PDF do C6 Bank, como o leitor de PDF as entrega.
  const pdf = [
    "Setembro 2026 ( 01/09/2026 - 30/09/2026 )",
    "Entradas: R$ 81.824,00 • Saídas: R$ 72.801,13",
    "Data Data", "da transação de processamento Tipo", "Descrição", "Valor",
    "24/09 24/09 Saída PIX Pix enviado para JONATHAN OLIVEIRA LIMA", "-R$ 70,00",
    "24/09 24/09 Débito de Cartão SUPERMERCADO COISA NOS BRASILIA BRA", "-R$ 65,06",
    "24/09 24/09 Saída PIX Pix enviado para LUCAS CARVALHO DA CUNHA", "-R$ 70,00",
    "Saldo contábil do dia 24/09/26", "R$ 13.370,23",
    "25/09 25/09 Saída PIX Pix enviado para COMPANHIA DE SANEAMENTO AMBIENTAL DO DISTRITO FEDERAL -R$ 592,77",
    "05/09 08/09 Entrada PIX Pix recebido de Whellerson Monserrath Ananias", "R$ 8.000,00",
    "3/9 C6 Bank • Av. Nove de Julho, 3186 - Jardim Paulista, São Paulo/SP",
    "Outubro 2026 ( 01/10/2026 - 31/10/2026 )",
    "Pix enviado para JUSTICA DO DISTRITO FEDERAL E DOS TERRITORIOS - TRIB.DE JUSTICA",
    "06/10 06/10 Saída PIX", "-R$ 336,75", "DO DF-CORREGEDORIA DA JUSTICA",
    "06/10 06/10 Saída PIX Pix enviado para SUZANE HELENA SILVA RAMOS", "-R$ 239,63",
  ];
  const linha = (chave: string, data: string, valor: number, descricao: string) => ({ chave, data, valor, descricao });

  it("lê data da transação, valor e nome, inclusive com a descrição quebrada em linhas", async () => {
    const { parseExtratoDetalhadoPdf } = await import("./extrato");
    const lidos = parseExtratoDetalhadoPdf(pdf);
    expect(lidos).toHaveLength(7);
    expect(lidos[0]).toEqual({ data: "2026-09-24", valor: -70, descricao: "Pix enviado para JONATHAN OLIVEIRA LIMA", favorecido: "JONATHAN OLIVEIRA LIMA" });
    expect(lidos[1].favorecido).toBeUndefined();
    expect(lidos[3]).toMatchObject({ data: "2026-09-25", valor: -592.77, favorecido: "COMPANHIA DE SANEAMENTO AMBIENTAL DO DISTRITO FEDERAL" });
    expect(lidos[4]).toMatchObject({ data: "2026-09-05", valor: 8000, favorecido: "Whellerson Monserrath Ananias" });
    expect(lidos[5]).toMatchObject({
      data: "2026-10-06", valor: -336.75,
      favorecido: "JUSTICA DO DISTRITO FEDERAL E DOS TERRITORIOS - TRIB.DE JUSTICA DO DF-CORREGEDORIA DA JUSTICA",
    });
    expect(lidos[6].descricao).toBe("Pix enviado para SUZANE HELENA SILVA RAMOS");
  });

  it("põe o nome nos PIX do extrato sem mudar a chave nem as linhas que já têm descrição própria", async () => {
    const { parseExtratoDetalhadoPdf, completarDescricoes } = await import("./extrato");
    const ofx = [
      linha("a", "2026-09-24", -70, "TRANSF ENVIADA PIX"),
      linha("b", "2026-09-24", -70, "TRANSF ENVIADA PIX"),
      linha("c", "2026-09-24", -65.06, "SUPERMERCADO COISA NOS BRASILIA BRA"),
      linha("d", "2026-09-05", 8000, "Pix recebido de Whellerson Monserrath Ananias"),
      linha("e", "2026-07-01", -70, "TRANSF ENVIADA PIX"),
    ];
    const novo = completarDescricoes(ofx, parseExtratoDetalhadoPdf(pdf));
    expect(novo.map((l) => l.chave)).toEqual(["a", "b", "c", "d", "e"]);
    expect(novo[0]).toMatchObject({ descricao: "Pix enviado para JONATHAN OLIVEIRA LIMA", favorecido: "JONATHAN OLIVEIRA LIMA" });
    expect(novo[1].descricao).toBe("Pix enviado para LUCAS CARVALHO DA CUNHA");
    expect(novo[2]).toEqual(ofx[2]);
    expect(novo[3].descricao).toBe(ofx[3].descricao);
    expect(novo[4]).toEqual(ofx[4]); // fora do período do PDF: fica como veio
  });

  it("entre lançamentos de mesmo dia e valor, casa primeiro o de texto parecido", async () => {
    const { completarDescricoes } = await import("./extrato");
    const novo = completarDescricoes(
      [linha("pix", "2026-10-28", -60, "TRANSF ENVIADA PIX"), linha("cartao", "2026-10-28", -60, "MONICA ANGOLA DE AMOR BRASILIA BRA")],
      [
        { data: "2026-10-28", valor: -60, descricao: "MONICA ANGOLA DE AMOR BRASILIA BRA" },
        { data: "2026-10-28", valor: -60, descricao: "Pix enviado para FRANCISCA ANGELA PARENTE DOS REIS", favorecido: "FRANCISCA ANGELA PARENTE DOS REIS" },
      ],
    );
    expect(novo[0].favorecido).toBe("FRANCISCA ANGELA PARENTE DOS REIS");
    expect(novo[1].descricao).toBe("MONICA ANGOLA DE AMOR BRASILIA BRA");
  });
});

describe("relatório de boletos em CSV", () => {
  // Cabeçalho e linhas reais do CSV do C6 Bank (colunas do meio resumidas).
  const cab = "Quem pagara o boleto;Codigo de barras;Status;CPF/CNPJ;Valor da Emissao;Valor da cobranca atualizado;Valor de Liquidacao;Data de credito;Data de emissao;Nosso numero;Numero do documento;";
  const csv = [
    cab,
    "BONDI TECNOLOGIA S.A.;33690.00033   91479.760323;Pago;29790738000181;8.000,00;0,00;8.000,00;29/07/2026;08/07/2026;320528101;01KX1YQF94;",
    "SHIFT MOBILIDADE CORPORATIVA E AGENCIAME;33690.00033   91479.760315;Pago;13921195000154;1.900,00;0,00;1.900,00;29/07/2026;29/06/2026;317616797;01KWA2JSME;",
    "LIBRA TRANSPORTES LTDA;33690.00033;Cancelado;1;675,00;0,00;0,00;;29/06/2026;317000000;X;",
  ].join("\r\n");

  it("lê só os boletos pagos, com cliente, data de crédito e valor de liquidação", async () => {
    const { parseRelatorioBoletosCsv } = await import("./extrato");
    expect(parseRelatorioBoletosCsv(csv)).toEqual([
      { nossoNumero: "320528101", pagador: "BONDI TECNOLOGIA S.A.", credito: "2026-07-29", valor: 8000 },
      { nossoNumero: "317616797", pagador: "SHIFT MOBILIDADE CORPORATIVA E AGENCIAME", credito: "2026-07-29", valor: 1900 },
    ]);
  });

  it("divide o crédito do extrato que junta os dois boletos do dia", async () => {
    const { parseRelatorioBoletosCsv } = await import("./extrato");
    const partes = dividirCreditosBoleto(
      [{ chave: "c1", data: "2026-07-29", valor: 9900, descricao: "Ref. Liq. Boleto Comp Externo" }], parseRelatorioBoletosCsv(csv));
    expect(partes.map((p) => [p.valor, p.pagador])).toEqual([[8000, "BONDI TECNOLOGIA S.A."], [1900, "SHIFT MOBILIDADE CORPORATIVA E AGENCIAME"]]);
  });

  it("recusa um CSV que não é o relatório de boletos", async () => {
    const { parseRelatorioBoletosCsv } = await import("./extrato");
    expect(() => parseRelatorioBoletosCsv("Data;Valor\n01/01/2026;10,00")).toThrow();
  });
});
