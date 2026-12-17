export type OrigemExtrato = "conta" | "cartao";

export interface LinhaExtrato {
  chave: string;
  data: string; // yyyy-mm-dd
  valor: number; // negativo = saída, positivo = entrada
  descricao: string;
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

/** Contas em aberto cujo saldo é igual ao valor da linha, da data mais próxima para a mais distante. */
export function contasCandidatas<T extends ContaAberta>(linha: LinhaExtrato, contas: T[]): T[] {
  const alvo = Math.abs(toCents(linha.valor));
  const ref = Date.parse(linha.data);
  const dist = (c: T) => Math.abs(Date.parse(c.data_vencimento || c.data) - ref) || 0;
  return contas
    .filter((c) => (c.status === "pendente" || c.status === "parcial")
      && toCents(Number(c.valor) - Number(c.valor_pago || 0)) === alvo)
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
