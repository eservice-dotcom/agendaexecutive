export type OrigemExtrato = "conta" | "cartao";

export interface LinhaExtrato {
  chave: string;
  data: string; // yyyy-mm-dd
  valor: number; // negativo = saída, positivo = entrada
  descricao: string;
  pagador?: string; // quem pagou o boleto, quando o relatório de boletos identifica o crédito
  chaveOrigem?: string; // chave do crédito do extrato de que esta linha é uma parte
  favorecido?: string; // nome de quem recebeu ou enviou o PIX, quando o extrato em PDF do banco informa
}

export interface ExtratoLido {
  origem: OrigemExtrato;
  banco: string | null;
  vencimento?: string; // vencimento da fatura, quando o arquivo informa
  linhas: LinhaExtrato[];
}

export interface ContaAberta {
  id: string;
  valor: number;
  valor_pago: number | null;
  status: string;
  data: string;
  data_vencimento: string | null;
  data_pagamento?: string | null;
}

export interface HistoricoExtrato {
  descricao: string;
  valor: number;
  contraparte: string | null;
  centro: string | null;
  subgrupo: string | null;
}

export const BANCOS_EXTRATO = [
  "C6 Bank", "Bradesco", "Santander", "BTG Pactual", "Banco Cora", "Carrefour", "Atacadão",
];

export const toCents = (v: number) => Math.round((Number(v) || 0) * 100);

export function decodeExtrato(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

const tag = (bloco: string, nome: string) =>
  (bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, "i"))?.[1] ?? "").trim();

function parseValor(texto: string): number {
  let t = texto.replace(/\s/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

function identificarBanco(texto: string): string | null {
  const bankId = tag(texto, "BANKID").replace(/^0+/, "");
  const org = `${tag(texto, "ORG")} ${tag(texto, "FID")}`.toLowerCase();
  if (bankId === "336" || /c6/.test(org)) return "C6 Bank";
  if (bankId === "237" || /bradesco/.test(org)) return "Bradesco";
  if (bankId === "33" || /santander/.test(org)) return "Santander";
  if (bankId === "208" || /btg/.test(org)) return "BTG Pactual";
  if (bankId === "403" || /cora/.test(org)) return "Banco Cora";
  if (/carrefour/.test(org)) return "Carrefour";
  if (/atacad/.test(org)) return "Atacadão";
  return null;
}

/** Lê um extrato OFX de conta corrente ou de cartão de crédito. */
export function parseOfx(texto: string): ExtratoLido {
  if (!/<OFX>/i.test(texto)) throw new Error("O arquivo não é um extrato OFX.");
  const origem: OrigemExtrato = /<CREDITCARDMSGSRSV1>|<CCSTMTRS>/i.test(texto) ? "cartao" : "conta";
  const acct = tag(texto, "ACCTID");
  const vistos = new Map<string, number>();
  const linhas: LinhaExtrato[] = [];

  for (const parte of texto.split(/<STMTTRN>/i).slice(1)) {
    const bloco = parte.split(/<\/STMTTRN>/i)[0];
    const dt = tag(bloco, "DTPOSTED");
    const valor = parseValor(tag(bloco, "TRNAMT"));
    if (!/^\d{8}/.test(dt) || !Number.isFinite(valor) || valor === 0) continue;
    const data = `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`;
    const nome = tag(bloco, "NAME");
    const memo = tag(bloco, "MEMO");
    const descricao = (nome && memo && nome !== memo ? `${nome} - ${memo}` : memo || nome).replace(/\s+/g, " ").trim();
    const fitid = tag(bloco, "FITID");
    const base = `${acct}:${fitid || `${data}|${toCents(valor)}|${descricao}`}`;
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    linhas.push({ chave: n > 1 ? `${base}#${n}` : base, data, valor, descricao });
  }

  // Alguns cartões exportam as compras como valores positivos: tratar a maioria como despesa.
  if (origem === "cartao" && linhas.filter((l) => l.valor > 0).length > linhas.length / 2) {
    linhas.forEach((l) => { l.valor = -l.valor; });
  }

  return { origem, banco: identificarBanco(texto), linhas };
}

const LANCAMENTO_FATURA = /^(\d{2})\/(\d{2})\s+(.+?)\s+(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2})\s*(-?)$/;

const SO_VALOR = /^(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}\s*-?$/;

/**
 * Lê as linhas de texto de uma fatura de cartão em PDF: "DD/MM descrição valor", com "-" após o valor
 * para pagamentos e créditos. O vencimento é a data completa mais repetida no documento.
 */
export function parseFaturaPdf(linhasTexto: string[]): ExtratoLido {
  const contagem = new Map<string, number>();
  for (const t of linhasTexto) {
    for (const m of t.matchAll(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g)) {
      const d = `${m[3]}-${m[2]}-${m[1]}`;
      contagem.set(d, (contagem.get(d) ?? 0) + 1);
    }
  }
  const vencimento = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!vencimento) throw new Error("Não encontrei a data de vencimento da fatura no PDF.");
  const ano = Number(vencimento.slice(0, 4));
  const mesVenc = Number(vencimento.slice(5, 7));
  const vistos = new Map<string, number>();
  const linhas: LinhaExtrato[] = [];

  // O valor pode vir como um trecho separado (outra coluna) logo após a descrição.
  const unidas: string[] = [];
  for (let i = 0; i < linhasTexto.length; i++) {
    const t = linhasTexto[i].trim();
    const prox = linhasTexto[i + 1]?.trim() ?? "";
    if (/^\d{2}\/\d{2}\s/.test(t) && SO_VALOR.test(prox)) { unidas.push(`${t} ${prox}`); i++; }
    else unidas.push(t);
  }

  for (const t of unidas) {
    const m = t.match(LANCAMENTO_FATURA);
    if (!m) continue;
    const mes = Number(m[2]);
    if (mes < 1 || mes > 12 || Number(m[1]) < 1 || Number(m[1]) > 31) continue;
    const valor = parseValor(m[4]);
    if (!Number.isFinite(valor) || valor === 0) continue;
    const data = `${mes > mesVenc ? ano - 1 : ano}-${m[2]}-${m[1]}`;
    const descricao = m[3].replace(/\s+/g, " ").trim();
    const base = `fatura:${vencimento}|${m[1]}/${m[2]}|${toCents(valor)}|${descricao}`;
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    linhas.push({ chave: n > 1 ? `${base}#${n}` : base, data, valor: m[5] ? valor : -valor, descricao });
  }

  const tudo = linhasTexto.join(" ").toLowerCase();
  const banco = /atacad/.test(tudo) ? "Atacadão" : /carrefour/.test(tudo) ? "Carrefour"
    : /c6\s*bank/.test(tudo) ? "C6 Bank" : /bradesco/.test(tudo) ? "Bradesco" : /santander/.test(tudo) ? "Santander"
    : /btg/.test(tudo) ? "BTG Pactual" : /\bcora\b/.test(tudo) ? "Banco Cora" : null;
  return { origem: "cartao", banco, vencimento, linhas };
}

/**
 * Contas em aberto cujo saldo é igual ao valor da linha, da data mais próxima para a mais distante.
 * Com `dias`, só as de vencimento até essa distância da linha (usado na sugestão automática).
 */
export function contasCandidatas<T extends ContaAberta>(linha: LinhaExtrato, contas: T[], dias?: number): T[] {
  const alvo = Math.abs(toCents(linha.valor));
  const ref = Date.parse(linha.data);
  const dist = (c: T) => Math.abs(Date.parse(c.data_vencimento || c.data) - ref) || 0;
  return contas
    .filter((c) => (c.status === "pendente" || c.status === "parcial")
      && toCents(Number(c.valor) - Number(c.valor_pago || 0)) === alvo
      && (dias === undefined || dist(c) <= dias * 86400000))
    .sort((a, b) => dist(a) - dist(b));
}

/**
 * Contas já lançadas e pagas com o mesmo valor e pagamento a até `dias` dias da linha: o extrato só confirma
 * o que já existe, sem lançar de novo.
 */
export function contasJaPagas<T extends ContaAberta>(linha: LinhaExtrato, contas: T[], dias = 7): T[] {
  const alvo = Math.abs(toCents(linha.valor));
  const ref = Date.parse(linha.data);
  const dist = (c: T) => Math.abs(Date.parse(c.data_pagamento || c.data_vencimento || c.data) - ref);
  return contas
    .filter((c) => c.status === "pago" && toCents(Number(c.valor_pago) || Number(c.valor)) === alvo && dist(c) <= dias * 86400000)
    .sort((a, b) => dist(a) - dist(b));
}

export const normalizarDescricao = (d: string) =>
  d.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z ]+/g, " ").replace(/\s+/g, " ").trim();

/** Última classificação usada para uma descrição igual (ignorando números), no mesmo sentido. */
export function sugerirClassificacao(linha: LinhaExtrato, historico: HistoricoExtrato[]): HistoricoExtrato | null {
  const chave = normalizarDescricao(linha.descricao);
  if (!chave) return null;
  for (let i = historico.length - 1; i >= 0; i--) {
    const h = historico[i];
    if (h.centro && Math.sign(h.valor) === Math.sign(linha.valor) && normalizarDescricao(h.descricao) === chave) return h;
  }
  return null;
}

/** Prefixo das chaves dos lançamentos criados para o saldo de uma fatura não paga integralmente. */
export const CHAVE_SALDO_FATURA = "saldo-fatura:";

/** Saída da conta corrente cuja descrição indica pagamento de fatura de cartão. */
export const pareceFaturaCartao = (descricao: string) =>
  /\bFATURA\b|CARTAO DE CREDITO|\bPG(?:TO|AMENTO)? CARTAO\b/.test(normalizarDescricao(descricao));

/** Soma meses a uma data yyyy-mm-dd, mantendo o dia ou usando o último dia do mês. */
export function addMeses(data: string, meses: number): string {
  const [a, m, d] = data.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}

export interface PagamentoFatura {
  forma: "parcial" | "parcelada";
  total: number; // total da fatura
  pago: number; // valor pago no vencimento (entrada, no parcelamento)
  vencimento: string; // vencimento da fatura
  proximoVencimento: string; // vencimento do saldo ou da primeira parcela
  parcelas?: number;
  valorParcela?: number;
}

export interface LancamentoFatura {
  chave: string;
  descritivo: string;
  valor: number; // negativo = abatimento do que não foi pago
  vencimento: string;
  pago: boolean;
}

/**
 * Lançamentos de uma fatura paga só em parte. As compras continuam lançadas pelo valor cheio; um abatimento
 * negativo retira do vencimento o que não saiu da conta, e o saldo (ou as parcelas, com os juros embutidos)
 * fica em aberto nas datas em que será pago. Assim nada conta duas vezes.
 */
export function planejarFatura(p: PagamentoFatura): { saldo: number; juros: number; lancamentos: LancamentoFatura[] } {
  const total = toCents(p.total);
  const pago = toCents(p.pago);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.vencimento)) throw new Error("Informe o vencimento da fatura.");
  if (total <= 0) throw new Error("Informe o total da fatura.");
  if (pago < 0) throw new Error("O valor pago não pode ser negativo.");
  if (pago >= total) throw new Error("O valor pago precisa ser menor que o total da fatura.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.proximoVencimento) || p.proximoVencimento <= p.vencimento) {
    throw new Error("O próximo vencimento precisa ser depois do vencimento da fatura.");
  }
  const saldo = total - pago;
  const venc = p.vencimento.split("-").reverse().join("/");
  const base = `${CHAVE_SALDO_FATURA}${p.vencimento}`;
  const lancamentos: LancamentoFatura[] = [{
    chave: base,
    descritivo: `Fatura venc. ${venc}: parte não paga, ${p.forma === "parcelada" ? "parcelada" : "levada para a próxima fatura"}`,
    valor: -saldo / 100, vencimento: p.vencimento, pago: true,
  }];

  if (p.forma === "parcial") {
    lancamentos.push({
      chave: `${base}:saldo`, descritivo: `Saldo da fatura venc. ${venc}`,
      valor: saldo / 100, vencimento: p.proximoVencimento, pago: false,
    });
    return { saldo: saldo / 100, juros: 0, lancamentos };
  }

  const n = Number(p.parcelas);
  const parcela = toCents(p.valorParcela ?? 0);
  if (!Number.isInteger(n) || n < 1 || n > 60) throw new Error("Informe o número de parcelas (de 1 a 60).");
  if (parcela <= 0) throw new Error("Informe o valor de cada parcela.");
  if (n * parcela < saldo) throw new Error("As parcelas somam menos que o saldo da fatura.");
  for (let k = 1; k <= n; k++) {
    lancamentos.push({
      chave: `${base}:p${k}`, descritivo: `Parcela ${k}/${n} da fatura venc. ${venc}`,
      valor: parcela / 100, vencimento: addMeses(p.proximoVencimento, k - 1), pago: false,
    });
  }
  return { saldo: saldo / 100, juros: (n * parcela - saldo) / 100, lancamentos };
}

/** Marca gravada em contraparte nas linhas conferidas como transferência entre contas da própria empresa. */
export const TRANSFERENCIA_PROPRIA = "TRANSFERÊNCIA ENTRE CONTAS";

/**
 * Transferência entre contas da empresa: não é despesa nem receita. Reconhece pelo texto do banco ou por uma
 * linha de mesma descrição que o usuário já marcou assim.
 */
export function pareceTransferenciaPropria(linha: LinhaExtrato, historico: HistoricoExtrato[]): boolean {
  const chave = normalizarDescricao(linha.descricao);
  if (/MESMA TITULARIDADE|ENTRE CONTAS|CONTA PROPRIA|EXECUTIVE SERVICE/.test(chave)) return true;
  return !!chave && historico.some((h) => h.contraparte === TRANSFERENCIA_PROPRIA && normalizarDescricao(h.descricao) === chave);
}

/** Boleto pago listado no relatório de boletos do banco (francesinha). */
export interface BoletoPago {
  nossoNumero: string;
  pagador: string;
  credito: string; // yyyy-mm-dd em que o dinheiro caiu na conta
  valor: number; // valor de liquidação
}

const SEPARADOR_BOLETO = "|boleto:";
const limparPagador = (t: string) => t
  .replace(/\b\d+ ?\/ ?\d+\b/g, " ") // número da página
  .split(" ")
  .filter((p) => p && !/^(pago|boleto|pix)$/i.test(p) && !/^\d+$/.test(p) && !(p.length >= 8 && /^[0-9A-Z]+$/.test(p) && /\d/.test(p)))
  .join(" ").trim();

/**
 * Lê o relatório de boletos pagos (francesinha) do banco: uma entrada por boleto com nosso número, pagador,
 * data de crédito e valor de liquidação. O nome do pagador pode vir quebrado antes e depois da linha dos valores.
 */
export function parseRelatorioBoletos(linhasTexto: string[]): BoletoPago[] {
  const texto = linhasTexto.join(" ").replace(/\s+/g, " ");
  const rx = /(\d{8,12}) (\d{2})\/(\d{2})\/(\d{4})(?: \d{2}\/\d{2}\/\d{4}){3} R\$ ?[\d.]+,\d{2} [+-] ?R\$ ?[\d.]+,\d{2} R\$ ?([\d.]+,\d{2})/g;
  const boletos: BoletoPago[] = [];
  let fim = 0;
  for (const m of texto.matchAll(rx)) {
    let trecho = texto.slice(fim, m.index);
    fim = m.index + m[0].length;
    const cabecalho = trecho.toLowerCase().lastIndexOf("liquidação");
    let resto = "";
    if (cabecalho >= 0) {
      resto = trecho.slice(0, cabecalho).split(/Quem pagará/i)[0];
      trecho = trecho.slice(cabecalho + "liquidação".length);
    }
    // O que vem antes de "BOLETO" ainda é a continuação do nome do boleto anterior.
    const corte = (resto || trecho).search(/\bBOLETO\b/);
    const origemCauda = resto || trecho;
    if (corte >= 0 && boletos.length) {
      const cauda = limparPagador(origemCauda.slice(0, corte));
      if (cauda) boletos[boletos.length - 1].pagador += ` ${cauda}`;
    }
    const inicio = resto ? trecho : corte >= 0 ? trecho.slice(corte + 6).replace(/^ [0-9A-Z](?= )/, "") : trecho;
    boletos.push({
      nossoNumero: m[1],
      pagador: limparPagador(inicio),
      credito: `${m[4]}-${m[3]}-${m[2]}`,
      valor: Number(m[5].replace(/\./g, "").replace(",", ".")),
    });
  }
  const sobra = texto.slice(fim);
  const corte = sobra.search(/\bBOLETO\b/);
  if (corte >= 0 && boletos.length) {
    const cauda = limparPagador(sobra.slice(0, corte));
    if (cauda) boletos[boletos.length - 1].pagador += ` ${cauda}`;
  }
  return boletos.map((b) => ({ ...b, pagador: b.pagador.trim() }));
}

export const pareceCreditoBoleto = (l: LinhaExtrato) => l.valor > 0 && /boleto/i.test(l.descricao);

/** Chave do crédito do extrato a que uma linha de boleto pertence (a própria chave, quando não é uma parte). */
export const chaveDoCredito = (chave: string) => chave.split(SEPARADOR_BOLETO)[0];

/** Mesmo pagador quando a primeira palavra do nome coincide (o banco abrevia e corta a razão social). */
export function mesmoPagador(a: string | null | undefined, b: string | null | undefined): boolean {
  const primeira = (t: string | null | undefined) => normalizarDescricao(t || "").split(" ")[0];
  const pa = primeira(a);
  return pa.length >= 3 && pa === primeira(b);
}

function subconjunto(boletos: BoletoPago[], alvo: number): BoletoPago[] | null {
  if (boletos.reduce((s, b) => s + toCents(b.valor), 0) === alvo) return [...boletos];
  if (boletos.length > 18) return null;
  const busca = (i: number, falta: number, escolhidos: BoletoPago[]): BoletoPago[] | null => {
    if (falta === 0 && escolhidos.length) return escolhidos;
    if (falta < 0 || i >= boletos.length) return null;
    return busca(i + 1, falta - toCents(boletos[i].valor), [...escolhidos, boletos[i]]) ?? busca(i + 1, falta, escolhidos);
  };
  return busca(0, alvo, []);
}

/**
 * Troca cada crédito de boleto do extrato pelos boletos que o compõem (mesmo dia de crédito e soma igual),
 * uma linha por boleto com o nome do pagador. Crédito que não fecha com o relatório fica como veio.
 */
export function dividirCreditosBoleto(linhas: LinhaExtrato[], boletos: BoletoPago[]): LinhaExtrato[] {
  const livres = new Map<string, BoletoPago[]>();
  for (const b of boletos) livres.set(b.credito, [...(livres.get(b.credito) ?? []), b]);
  const partes = new Map<string, BoletoPago[]>();
  const creditos = linhas.filter(pareceCreditoBoleto);
  const tirar = (dia: string, usados: BoletoPago[]) => livres.set(dia, (livres.get(dia) ?? []).filter((b) => !usados.includes(b)));
  for (const l of creditos) {
    const igual = (livres.get(l.data) ?? []).find((b) => toCents(b.valor) === toCents(l.valor));
    if (igual) { partes.set(l.chave, [igual]); tirar(l.data, [igual]); }
  }
  for (const l of creditos) {
    if (partes.has(l.chave)) continue;
    const achados = subconjunto(livres.get(l.data) ?? [], toCents(l.valor));
    if (achados) { partes.set(l.chave, achados); tirar(l.data, achados); }
  }
  return linhas.flatMap((l) => (partes.get(l.chave) ?? []).length
    ? partes.get(l.chave)!.map((b) => ({
      chave: `${l.chave}${SEPARADOR_BOLETO}${b.nossoNumero}`, chaveOrigem: l.chave, data: l.data, valor: b.valor,
      descricao: `${l.descricao} - ${b.pagador}`, pagador: b.pagador,
    }))
    : [l]);
}

/** Lançamento do extrato em PDF do banco, que traz o nome de quem recebeu ou enviou cada PIX. */
export interface DetalheExtrato {
  data: string; // yyyy-mm-dd da transação
  valor: number;
  descricao: string;
  favorecido?: string;
}

const LINHA_DETALHE = /^(\d{2})\/(\d{2}) \d{2}\/\d{2}\s+(.+)$/;
const VALOR_DETALHE = /^(-?)\s?R\$\s?(\d{1,3}(?:\.\d{3})*,\d{2})$/;
const VALOR_NO_FIM = /^(.+?)\s(-?)\s?R\$\s?(\d{1,3}(?:\.\d{3})*,\d{2})$/;
const MES_DETALHE = /\(\s?\d{2}\/(\d{2})\/(\d{4}) - \d{2}\/\d{2}\/\d{4}\s?\)/;
const RUIDO_DETALHE = /^(Saldo cont|Data\b|da transação|de processamento|Tipo$|Descrição$|Valor$|Entradas: |\d+ ?\/ ?\d+ C6|Extrato da conta|Agência|Exportado|Período|Cheque Especial|Saldo no dia|\d{2}\/\d{2}\/\d{4} a )/i;
const TIPO_DETALHE = /^(Entradas|Entrada PIX|Saída PIX|Devolução PIX|Débito de Cartão|Pagamento|Outros gastos)\b\s*/i;
const NOME_PIX = /\bpix\b.*?\b(?:para|de)\s+(.+)$/i;

/**
 * Lê o extrato em PDF do C6 Bank (data da transação, data de processamento, tipo, descrição e valor).
 * O valor vem em linha própria e a descrição longa quebra em linhas acima e abaixo da linha das datas.
 */
export function parseExtratoDetalhadoPdf(linhasTexto: string[]): DetalheExtrato[] {
  const detalhes: DetalheExtrato[] = [];
  let ano = 0;
  let mesSecao = 0;
  let antes: string[] = [];
  let atual: { dia: string; mes: string; texto: string; prefixo: string } | null = null;
  let ultimo: { item: DetalheExtrato; quebrado: boolean } | null = null;
  const montar = (texto: string) => {
    const descricao = texto.replace(/\s+/g, " ").trim().replace(TIPO_DETALHE, "").trim() || texto.trim();
    return { descricao, favorecido: descricao.match(NOME_PIX)?.[1]?.trim() };
  };
  for (const bruta of linhasTexto) {
    const linha = bruta.replace(/\s+/g, " ").trim();
    const mes = linha.match(MES_DETALHE);
    if (mes) { ano = Number(mes[2]); mesSecao = Number(mes[1]); antes = []; ultimo = null; continue; }
    const fechar = (valor: RegExpMatchArray) => {
      if (!atual) return;
      const tipo = atual.texto.match(TIPO_DETALHE)?.[0] ?? "";
      const anoLinha = Number(atual.mes) > mesSecao ? ano - 1 : ano;
      const item: DetalheExtrato = {
        data: `${anoLinha}-${atual.mes}-${atual.dia}`,
        valor: Number(valor[2].replace(/\./g, "").replace(",", ".")) * (valor[1] ? -1 : 1),
        ...montar(`${tipo} ${atual.prefixo} ${atual.texto.slice(tipo.length)}`),
      };
      detalhes.push(item);
      ultimo = { item, quebrado: !!atual.prefixo };
      atual = null;
    };
    const inicio = linha.match(LINHA_DETALHE);
    if (inicio && ano) {
      // Em descrição comprida o valor vem na mesma linha.
      const junto = inicio[3].match(VALOR_NO_FIM);
      atual = { dia: inicio[1], mes: inicio[2], texto: junto ? junto[1] : inicio[3], prefixo: antes.join(" ") };
      antes = [];
      ultimo = null;
      if (junto) fechar(junto.slice(1) as unknown as RegExpMatchArray);
      continue;
    }
    const valor = linha.match(VALOR_DETALHE);
    if (valor) { fechar(valor); continue; }
    if (!linha || RUIDO_DETALHE.test(linha)) { antes = []; ultimo = null; continue; }
    // Texto solto: continuação da descrição quebrada acima, ou começo da descrição do próximo lançamento.
    if (ultimo?.quebrado) {
      Object.assign(ultimo.item, montar(`${ultimo.item.descricao} ${linha}`));
      ultimo = null;
    } else antes.push(linha);
  }
  return detalhes;
}

const palavras = (t: string) => normalizarDescricao(t).split(" ").filter((p) => p.length >= 3 && p !== "PIX");

/**
 * Acrescenta ao extrato o nome que só o PDF do banco traz (o OFX do C6 diz apenas "TRANSF ENVIADA PIX").
 * Casa por data e valor; entre linhas iguais, primeiro as de texto parecido e as demais na ordem do arquivo.
 * A chave da linha não muda, então o que já foi conferido continua reconhecido.
 */
export function completarDescricoes(linhas: LinhaExtrato[], detalhes: DetalheExtrato[]): LinhaExtrato[] {
  if (!detalhes.length) return linhas;
  const grupo = (data: string, valor: number) => `${data}|${toCents(valor)}`;
  const livres = new Map<string, DetalheExtrato[]>();
  for (const d of detalhes) livres.set(grupo(d.data, d.valor), [...(livres.get(grupo(d.data, d.valor)) ?? []), d]);
  const doGrupo = new Map<string, LinhaExtrato[]>();
  for (const l of linhas) doGrupo.set(grupo(l.data, l.valor), [...(doGrupo.get(grupo(l.data, l.valor)) ?? []), l]);
  const achado = new Map<string, DetalheExtrato>();
  for (const [g, ls] of doGrupo) {
    const ds = [...(livres.get(g) ?? [])];
    if (!ds.length) continue;
    const pares = ls.flatMap((l) => ds.map((d) => {
      const pd = new Set(palavras(d.descricao));
      return { l, d, nota: palavras(l.descricao).filter((p) => pd.has(p)).length };
    })).filter((p) => p.nota > 0).sort((a, b) => b.nota - a.nota);
    for (const p of pares) {
      if (achado.has(p.l.chave) || !ds.includes(p.d)) continue;
      achado.set(p.l.chave, p.d);
      ds.splice(ds.indexOf(p.d), 1);
    }
    for (const l of ls) if (!achado.has(l.chave) && ds.length) achado.set(l.chave, ds.shift()!);
  }
  return linhas.map((l) => {
    const d = achado.get(l.chave);
    if (!d?.favorecido) return l;
    const jaTemNome = normalizarDescricao(l.descricao).includes(normalizarDescricao(d.favorecido));
    return { ...l, favorecido: d.favorecido, descricao: jaTemNome ? l.descricao : d.descricao };
  });
}

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Lê o relatório de boletos em CSV do banco (separado por ponto e vírgula); só entram os boletos com status Pago. */
export function parseRelatorioBoletosCsv(texto: string): BoletoPago[] {
  const linhas = texto.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(";").map((c) => c.trim()));
  const cabecalho = (linhas[0] ?? []).map(semAcento);
  const col = (nome: string) => cabecalho.indexOf(nome);
  const [pagador, status, valor, credito, nosso] = [col("quem pagara o boleto"), col("status"), col("valor de liquidacao"), col("data de credito"), col("nosso numero")];
  if ([pagador, status, valor, credito, nosso].some((i) => i < 0)) throw new Error("O arquivo não é o relatório de boletos do banco.");
  return linhas.slice(1).flatMap((c) => {
    const data = (c[credito] ?? "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const liquido = parseValor(c[valor] ?? "");
    if (semAcento(c[status] ?? "") !== "pago" || !data || !c[nosso] || !(liquido > 0)) return [];
    return [{ nossoNumero: c[nosso], pagador: c[pagador], credito: `${data[3]}-${data[2]}-${data[1]}`, valor: liquido }];
  });
}
