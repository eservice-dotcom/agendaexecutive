// Link enviado ao motorista para informar hora e km do atendimento.
export const PUBLISHED_APP_URL = "https://agendaexecutive.lovable.app";

const isPreviewHost = (hostname: string) =>
  hostname === "localhost" ||
  hostname === "127.0.0.1" ||
  hostname.includes("id-preview--") ||
  hostname.endsWith("lovableproject.com");

/** O link sempre aponta para o site publicado, pois a prévia exige login na plataforma. */
export const buildDriverLink = (
  token: string,
  location: { origin: string; hostname: string } = window.location,
) => {
  const base = isPreviewHost(location.hostname) ? PUBLISHED_APP_URL : location.origin;
  return `${base}/motorista/${token}`;
};

export interface DriverReportInput {
  horaIn: string;
  horaFim: string;
  kmIn: string;
  kmFim: string;
}

export interface DriverReportPayload {
  hora_in: string | null;
  hora_fim: string | null;
  km_in: number | null;
  km_fim: number | null;
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export const MAX_KM = 9_999_999;

const parseHora = (value: string, label: string): string | null => {
  const v = value.trim().slice(0, 5);
  if (!v) return null;
  if (!HORA.test(v)) throw new Error(`${label} inválida. Use o formato 08:30.`);
  return v;
};

// "45.320" é milhar no padrão brasileiro; a vírgula separa decimais.
const parseKm = (value: string, label: string): number | null => {
  const v = value.replace(/[.\s]/g, "").replace(",", ".");
  if (!v) return null;
  if (!/^\d+(\.\d+)?$/.test(v)) throw new Error(`${label} inválido. Digite apenas números.`);
  const n = Number(v);
  if (n > MAX_KM) throw new Error(`${label} inválido. Confira o valor digitado.`);
  return n;
};

export const validateDriverReport = (
  input: DriverReportInput,
): { ok: true; payload: DriverReportPayload } | { ok: false; error: string } => {
  try {
    const payload: DriverReportPayload = {
      hora_in: parseHora(input.horaIn, "Hora inicial"),
      hora_fim: parseHora(input.horaFim, "Hora final"),
      km_in: parseKm(input.kmIn, "Km inicial"),
      km_fim: parseKm(input.kmFim, "Km final"),
    };
    if (Object.values(payload).every((v) => v === null)) {
      return { ok: false, error: "Preencha pelo menos um dos campos." };
    }
    if (payload.km_in !== null && payload.km_fim !== null && payload.km_fim < payload.km_in) {
      return { ok: false, error: "O km final não pode ser menor que o km inicial." };
    }
    return { ok: true, payload };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
};

interface LinkMessageItem {
  data?: string;
  hora?: string;
  origem?: string;
  destino?: string;
  motorista?: string;
  linkMotoristaToken?: string;
}

const formatDia = (data?: string) => {
  const [y, m, d] = (data || "").split("-");
  return y && m && d ? `${d}/${m}/${y}` : "—";
};

export const buildDriverLinkMessage = (
  items: LinkMessageItem[],
  linkFor: (token: string) => string = buildDriverLink,
) => {
  const withLink = items.filter((i) => i.linkMotoristaToken);
  if (withLink.length === 0) return "";
  const nome = withLink[0].motorista ? ` ${withLink[0].motorista}` : "";
  const plural = withLink.length > 1;
  let msg = `Olá${nome}! ${plural ? "Seguem os links dos seus atendimentos" : "Segue o link do seu atendimento"}. `;
  msg += `Abra para ver os dados do serviço e informar a hora e o km, no início e no final:\n`;
  withLink.forEach((i) => {
    msg += `\n*${formatDia(i.data)} às ${(i.hora || "").slice(0, 5) || "—"}* — ${i.origem || "—"} → ${i.destino || "—"}\n`;
    msg += `${linkFor(i.linkMotoristaToken!)}\n`;
  });
  return msg.trimEnd();
};
