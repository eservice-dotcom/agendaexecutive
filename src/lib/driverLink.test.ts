import { describe, expect, it } from "vitest";
import { buildDriverLink, buildDriverLinkMessage, PUBLISHED_APP_URL, validateDriverReport } from "./driverLink";

describe("validateDriverReport", () => {
  it("aceita hora e km iniciais e finais", () => {
    expect(validateDriverReport({ horaIn: "08:00", horaFim: "18:30", kmIn: "45.320", kmFim: "45480,5" })).toEqual({
      ok: true,
      payload: { hora_in: "08:00", hora_fim: "18:30", km_in: 45320, km_fim: 45480.5 },
    });
  });

  it("permite informar só o início e completar depois", () => {
    expect(validateDriverReport({ horaIn: "08:00", horaFim: "", kmIn: "100", kmFim: "" })).toEqual({
      ok: true,
      payload: { hora_in: "08:00", hora_fim: null, km_in: 100, km_fim: null },
    });
  });

  it("aceita hora final menor que a inicial (serviço que vira a noite)", () => {
    expect(validateDriverReport({ horaIn: "22:00", horaFim: "02:00", kmIn: "", kmFim: "" }).ok).toBe(true);
  });

  it("recusa km final menor que o inicial", () => {
    expect(validateDriverReport({ horaIn: "", horaFim: "", kmIn: "500", kmFim: "499" })).toEqual({
      ok: false,
      error: "O km final não pode ser menor que o km inicial.",
    });
  });

  it("recusa formulário vazio, hora e km inválidos", () => {
    expect(validateDriverReport({ horaIn: "", horaFim: " ", kmIn: "", kmFim: "" }).ok).toBe(false);
    expect(validateDriverReport({ horaIn: "25:00", horaFim: "", kmIn: "", kmFim: "" }).ok).toBe(false);
    expect(validateDriverReport({ horaIn: "", horaFim: "", kmIn: "-5", kmFim: "" }).ok).toBe(false);
    expect(validateDriverReport({ horaIn: "", horaFim: "", kmIn: "abc", kmFim: "" }).ok).toBe(false);
  });
});

describe("link do motorista", () => {
  it("usa o site publicado quando gerado na prévia", () => {
    expect(buildDriverLink("abc", { origin: "http://localhost:8080", hostname: "localhost" })).toBe(
      `${PUBLISHED_APP_URL}/motorista/abc`,
    );
    expect(buildDriverLink("abc", { origin: "https://meudominio.com.br", hostname: "meudominio.com.br" })).toBe(
      "https://meudominio.com.br/motorista/abc",
    );
  });

  it("monta um link por serviço na mensagem", () => {
    const msg = buildDriverLinkMessage(
      [
        { data: "2026-12-28", hora: "08:00:00", origem: "Aeroporto", destino: "Hotel", motorista: "João", linkMotoristaToken: "t1" },
        { data: "2026-12-28", hora: "14:00", origem: "Hotel", destino: "Centro", motorista: "João", linkMotoristaToken: "t2" },
        { data: "2026-12-28", hora: "20:00", origem: "X", destino: "Y", motorista: "João" },
      ],
      (t) => `https://app/motorista/${t}`,
    );
    expect(msg).toContain("Olá João!");
    expect(msg).toContain("*28/12/2026 às 08:00* — Aeroporto → Hotel\nhttps://app/motorista/t1");
    expect(msg).toContain("https://app/motorista/t2");
    expect(msg).not.toContain("X → Y");
  });
});
